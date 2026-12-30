// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Damaged and missing files must cost only themselves. Each case spoils some files, and then the drive must open, the train must move, the picture must go on, and
// the player must be able to read what was left out.
//
//   node tests/broken-content.mjs            all cases
//   node tests/broken-content.mjs sounds     cases with that word in their name

import { openBrowser } from './browser.mjs';
import { nameSound, openOwn, ownFiles } from './chosen-files.mjs';

const LEAST_COLOURS = 20; // an empty picture has one, and a bare landscape many
const wanted = process.argv[2] ?? '';
const own = ownFiles();

const GARBAGE = Buffer.from(
  `SIMISA@@@@@@@@@@JINX0t1t______
((( this is not a file )${' ? '.repeat(400)}`,
).toString('base64');
const spoil = pattern => files =>
  files.map(([name, data]) => [name, pattern.test(name) ? GARBAGE : data]);
const without = pattern => files => files.filter(([name]) => !pattern.test(name));
const cut = pattern => files =>
  files.map(([name, data]) => [name, pattern.test(name) ? data.slice(0, 400) : data]);

// blocked: addresses that do not answer. change: what happens to the files of a person's own folder. noted: a word that the list of faults must hold.
const drive = { route: 'WattleCreek', path: 'outbound', consist: 'branch-train', level: 'low' };
const cases = [
  { name: 'built-in without sky and models', blocked: /\/(skies|models)\//, noted: 'sky' },
  { name: 'built-in without pictures of surfaces', blocked: /\/surfaces\//, noted: 'surfaces' },
  { name: 'built-in without sounds', blocked: /\/sounds\/.*\.wav/ },
  { name: 'own folder, untouched', change: files => files },
  { name: 'own folder with damaged world', change: spoil(/\/world\/.*\.w$/i), noted: 'world' },
  {
    name: 'own folder with damaged sounds',
    change: files => [...nameSound(files, 'broken.sms'), ['sound/broken.sms', GARBAGE]],
    noted: 'broken.sms',
  },
  { name: 'own folder with a damaged car', change: spoil(/coach\.wag$/i) },
  { name: 'own folder with half a car', change: cut(/coach\.wag$/i) },
  { name: 'own folder without a car', change: without(/coach\.wag$/i), noted: 'coach.wag' },
];

/** Draws one frame and counts its colours. An empty picture has one. Runs in the page. */
function coloursSeen() {
  const { world, engine } = trackbed;
  world.render(engine.sample(), 0);
  const small = document.createElement('canvas');
  small.width = 96;
  small.height = 54;
  const pen = small.getContext('2d');
  pen.drawImage(document.getElementById('view'), 0, 0, 96, 54);
  const { data } = pen.getImageData(0, 0, 96, 54);
  const colours = new Set();
  for (let i = 0; i < data.length; i += 4) {
    colours.add((data[i] >> 3) * 1024 + (data[i + 1] >> 3) * 32 + (data[i + 2] >> 3));
  }
  return colours.size;
}

const browser = await openBrowser({ width: 960, height: 540 });
let failed = false;
try {
  for (const { name, blocked, change, noted } of cases.filter(({ name }) =>
    name.includes(wanted),
  )) {
    const page = await browser.context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(String(error).slice(0, 200)));
    if (blocked) {
      await page.route(blocked, route => route.abort());
    }
    await page.goto(browser.url);
    await page.waitForFunction(() => document.querySelector('#railways input'));
    if (change) {
      await page.evaluate(openOwn, change(own));
      await page.waitForSelector('#choose[data-from=folder]', { timeout: 30000 });
    }
    await page.evaluate(session => void trackbed.drive(session), { ...drive, time: '10:00' });
    await page.waitForFunction(
      () => trackbed.open || !document.getElementById('again').hidden,
      null,
      { timeout: 60000 },
    );
    const opened = await page.evaluate(() => trackbed.open);
    let result = await page.locator('#loadingText').textContent();
    if (opened) {
      await page.evaluate(() => {
        trackbed.set('trainBrake', 0);
        trackbed.set('throttle', 100);
      });
      await page
        .waitForFunction(() => Math.abs(trackbed.engine.sample().speed) > 0.5, null, {
          timeout: 30000,
        })
        .catch(() => errors.push('the train does not move'));
      result = await page.evaluate(() => ({
        vehicles: trackbed.world.trains.vehicles.length,
        faults: [...trackbed.faults],
        shown: !document.getElementById('faults').hidden,
      }));
      result.colours = await page.evaluate(coloursSeen);
      if (result.colours < LEAST_COLOURS) {
        errors.push('the picture is empty');
      }
      if (noted && !(result.shown && result.faults.some(text => text.includes(noted)))) {
        errors.push(`nobody is told about "${noted}"`);
      }
    }
    const good = opened && !errors.length;
    failed ||= !good;
    console.log(
      `${good ? 'ok  ' : 'FAIL'} ${name}: ${JSON.stringify(result).slice(0, 420)} ${errors.join('; ')}`,
    );
    await page.close();
  }
} finally {
  await browser.close();
}
process.exitCode = failed ? 1 : 0;
