// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Uses the first screen as a player does: options, keys, a drive that is saved, continued, carried as a file and replayed, a timetable, and a folder of one's
// own. The default railways serve as that folder.
//
//   node tests/first-screen.mjs [--out <dir>]   with --out it also takes pictures of the screen

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { openBrowser } from './browser.mjs';
import { openOwn, ownFiles } from './chosen-files.mjs';

const STEP = 1 / 60;
const out = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : null;
if (out) {
  mkdirSync(out, { recursive: true });
}
let failed = false;
const check = (good, text) => {
  console.log(`${good ? 'ok  ' : 'FAIL'} ${text}`);
  failed ||= !good;
};

const browser = await openBrowser({ width: 1440, height: 1000 });
const page = await browser.context.newPage();
page.on('pageerror', error => check(false, `the page reported: ${error}`));
const picture = async name => {
  if (out) {
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(out, `${name}.jpg`), type: 'jpeg', quality: 85 });
  }
};
const text = id => page.locator(`#${id}`).textContent();
const values = id => page.locator(`#${id} option`).evaluateAll(all => all.map(one => one.value));
const welcome = async () => {
  await page.goto(browser.url);
  await page.waitForSelector('#choose[data-from=site]');
};
const opened = async () => {
  await page.waitForFunction(
    () => trackbed.open || !document.getElementById('again').hidden,
    null,
    { timeout: 60000 },
  );
  const open = await page.evaluate(() => trackbed.open);
  if (!open) {
    throw new Error(await text('loadingText'));
  }
};
const drive = async () => {
  await page.click('#choose .go');
  await opened();
};
const choose = (field, value) =>
  page.locator(`#${field} label:has(input[value="${value}"])`).click();
const saved = () => page.evaluate(() => trackbed.engine.ask('save'));
const same = (a, b) => a.length === b.length && a.every((value, i) => value === b[i]);

try {
  await welcome();
  await picture('welcome');
  await choose('levels', 'low');

  // Options and keys stay after a visit.
  await page.click('[data-opens=options]');
  await choose('units', 'miles');
  await page.check('#settings [name=BreakCouplers]');
  await picture('options');
  await page.click('#options [data-close]');
  await page.click('.extras [data-opens=keys]');
  await page.locator('#keyList tr', { hasText: 'More power' }).locator('button').click();
  await page.keyboard.press('u');
  await picture('keys');
  await page.click('#keys [data-close]');

  // Every railway offers a run in each kind.
  for (const railway of await page
    .locator('#railways input')
    .evaluateAll(all => all.map(o => o.value))) {
    await choose('railways', railway);
    await page.waitForFunction(route => document.getElementById('route').value === route, railway);
    const [runs, trains, paths] = [
      await values('activity'),
      await values('train'),
      await values('path'),
    ];
    check(
      runs.includes('meeting') && trains.length > 1 && paths.length > 0,
      `${railway}: ${runs.length} runs, ${trains.length} trains, ${paths.length} ways from there`,
    );
  }

  // A drive with a train, a place, a time and weather of one's own.
  await choose('railways', 'WattleCreek');
  await page.selectOption('#activity', '');
  await page.selectOption('#train', 'branch-steam');
  await page.selectOption('#start', 'Lyrebird Falls');
  await page.fill('#time', '18:05');
  check(await page.isChecked('#times [value=evening]'), 'five past six is an evening');
  await choose('weathers', 'rain');
  await drive();
  const session = await page.evaluate(() => trackbed.now.session);
  check(
    session.consist === 'branch-steam' &&
      session.path.startsWith('return') &&
      session.weather === 2 &&
      session.settings.BreakCouplers === 'true',
    `the drive has the choices: ${JSON.stringify(session)}`,
  );
  check((await text('speedUnit')) === 'mph', 'the speed is in miles');
  await page.evaluate(() => trackbed.set('trainBrake', 0));
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('u');
  }
  check((await text('throttleText')) === '40%', 'the new key opens the throttle');
  await page.evaluate(() => trackbed.engine.ask('advance', { seconds: 90 }));
  await page.waitForTimeout(2000);
  await page.keyboard.press('h'); // no key at all
  await page.click('#pause');
  await page.waitForTimeout(300);
  await picture('drive');
  const before = await page.evaluate(() => trackbed.engine.sample());
  const original = await saved();
  await page.click('#save');
  await page.waitForFunction(() =>
    document.getElementById('toast').textContent.startsWith('Saved'),
  );

  // As a file, to another device and back.
  await welcome();
  await page.click('#openSaved');
  await page.waitForSelector('#savedList li');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#savedList button', { hasText: 'To a file' }).click(),
  ]);
  const file = await download.path();
  await page.locator('#savedList button', { hasText: 'Delete' }).click();
  await page.waitForSelector('#savedNone:not([hidden])');
  await page.setInputFiles('#savedFile', file);
  await page.waitForSelector('#savedList li');
  check(true, `a saved drive comes back from the file ${download.suggestedFilename()}`);
  await picture('saved');
  await page.setInputFiles('#savedFile', {
    name: 'other.json',
    mimeType: 'text/plain',
    buffer: Buffer.from('{"form":1}'),
  });
  await page.waitForSelector('#savedNote:not([hidden])');
  check(true, `another file is refused: ${await text('savedNote')}`);

  // Continued.
  await page.locator('#savedList button', { hasText: 'Continue' }).click();
  await opened();
  const after = await page.evaluate(() => trackbed.engine.sample());
  check(
    Math.abs(after.time - before.time) < 3 && Math.abs(after.distance - before.distance) < 20,
    `the drive goes on: ${before.distance.toFixed(1)} m at ${before.time.toFixed(1)} s, then ${after.distance.toFixed(1)} m at ${after.time.toFixed(1)} s`,
  );
  check((await text('throttleText')) === '40%', 'the lever stands where it stood');

  // Replayed. With the clock held, the simulation is moved to the very step at which it was saved.
  await welcome();
  await page.click('#openSaved');
  await page.locator('#savedList button', { hasText: 'Replay' }).click();
  await opened();
  await page.click('#pause');
  await page.evaluate(() => trackbed.set('throttle', 90));
  const { steps } = await saved();
  await page.evaluate(
    seconds => trackbed.engine.ask('advance', { seconds }),
    (original.steps - steps - 0.5) * STEP,
  );
  const repeated = await saved();
  check(
    repeated.steps === original.steps &&
      same([...Object.values(repeated.drive)], [...Object.values(original.drive)]),
    `after ${original.steps} steps the replay is the same in all ${Object.keys(original.drive).length} bytes`,
  );
  check((await text('throttleText')) === '40%', 'the lever follows the replay');

  // A timetable.
  await welcome();
  const [service] = (await values('activity')).filter(value => value.includes('|'));
  await page.selectOption('#activity', service);
  await picture('timetable');
  await drive();
  check(
    (await text('station')).length > 0,
    `a timetabled train runs: next ${await text('station')}`,
  );

  // A railway that somebody made with our tools, from their own folder, is drawn like ours.
  await welcome();
  await page.evaluate(openOwn, ownFiles({ generated: true }));
  await page.waitForSelector('#choose[data-from=folder]');
  await page.selectOption('#route', { label: 'Banksia Point Railway' });
  await page.waitForTimeout(500);
  check(!(await page.isVisible('#season')), 'a generated railway does not ask for a season');
  check((await values('train')).length === 2, 'it offers its own trains and no others');
  await drive();
  check(
    await page.evaluate(() => !trackbed.world.content && trackbed.world.trains.vehicles.length > 1),
    'a generated railway from a folder is drawn by the generator',
  );
  await page.waitForTimeout(1000);
  await picture('generated');

  // A folder that was made for Open Rails, in winter.
  await welcome();
  await page.evaluate(openOwn, ownFiles());
  await page.waitForSelector('#choose[data-from=folder]');
  await page.selectOption('#route', { label: 'Wattle Creek Line' });
  await page.waitForTimeout(500);
  await page.selectOption('#activity', '');
  await page.fill('#time', '09:30');
  await page.selectOption('#season', '3');
  await choose('weathers', 'snow');
  await picture('folder');
  await drive();
  const winter = await page.evaluate(() => trackbed.now.session);
  check(winter.season === 3 && winter.weather === 1, 'a drive through snow');
  await page.waitForTimeout(1500);
  await picture('snow');
  await page.setViewportSize({ width: 390, height: 844 });
  await picture('phone-drive');
  await welcome();
  await picture('phone');
  await page.evaluate(() => document.getElementById('activity').scrollIntoView());
  await picture('phone-choices');
} catch (error) {
  check(false, String(error.message).slice(0, 600));
  await picture('stopped');
} finally {
  await browser.close();
}
process.exitCode = failed ? 1 : 0;
