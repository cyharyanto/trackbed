// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Opens a folder of routes as a person does, through the page's own folder chooser, drives, and takes pictures.
//
//   node tests/own-folder.mjs <folder> <route> <path> <consist> --out <dir> [--at 5] [--season 1] [--weather snow] [--views chase,cab,lineside,rider]
//                             [--time 10:00] [--level high] [--size 1600x900] [--orbit around,up,away;...] [--throttle 60]
//
// An activity takes the place of a path and train: <folder> <route> - <activity>.
// Pictures of content you may not publish belong outside this repository, so --out has no default.

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { advance, openBrowser } from './browser.mjs';

const [folder, route, path, consist] = process.argv.slice(2);
const option = (name, fallback) =>
  process.argv.includes(`--${name}`)
    ? process.argv[process.argv.indexOf(`--${name}`) + 1]
    : fallback;
const out = option('out');
if (!consist || !out) {
  console.error('Usage: node tests/own-folder.mjs <folder> <route> <path> <consist> --out <dir>');
  process.exit(2);
}
mkdirSync(out, { recursive: true });
const [width, height] = option('size', '1600x900').split('x').map(Number);
const browser = await openBrowser({ width, height });
try {
  console.log(`Graphics: ${browser.card}`);
  const page = await browser.context.newPage();
  const errors = [];
  page.on('console', message => {
    if (['error', 'warning'].includes(message.type())) {
      errors.push(message.text().slice(0, 500));
    }
  });
  page.on('pageerror', error => errors.push(String(error.stack ?? error).slice(0, 700)));
  await page.goto(browser.url);
  await page.waitForFunction(() => document.querySelector('#railways input'));
  let began = Date.now();
  const spent = () => {
    const s = ((Date.now() - began) / 1000).toFixed(1);
    began = Date.now();
    return `${s} s`;
  };
  await page.setInputFiles('#folder', folder);
  await page.waitForSelector('#choose[data-from=folder]', { timeout: 60000 });
  console.log(`folder read in ${spent()}`);
  await page.waitForFunction(() => document.querySelector('#route option'), null, {
    timeout: 60000,
  });
  await page.selectOption('#route', route.toLowerCase());
  await page.waitForFunction(() => document.querySelector('#path option'));
  if (option('season')) {
    await page.selectOption('#season', option('season'));
  }
  if (option('weather')) {
    await page.locator(`#weathers label:has([value=${option('weather')}])`).click();
  }
  if (path === '-') {
    await page.selectOption('#activity', consist);
  } else {
    const start = await page.evaluate(
      async ([route, path]) =>
        (await trackbed.ownFolder.runs(route)).paths.find(one => one.file === path)?.start,
      [route, path],
    );
    if (start === undefined) {
      throw new Error(`There is no path ${path}`);
    }
    await page.selectOption('#start', start);
    await page.selectOption('#path', path);
    await page.selectOption('#train', consist);
    await page.fill('#time', option('time', '10:00'));
  }
  await page.screenshot({ path: join(out, 'menu.jpg'), type: 'jpeg', quality: 88, fullPage: true });
  await page.evaluate(
    level => localStorage.setItem('trackbed.picture', level),
    option('level', 'high'),
  );
  await page.click('#choose .go');
  await page
    .waitForFunction(() => trackbed.open || !document.getElementById('again').hidden, null, {
      timeout: 110000,
    })
    .catch(() => {});
  if (!(await page.evaluate(() => trackbed.open))) {
    throw new Error(`${await page.locator('#loadingText').textContent()}\n${errors.join('\n')}`);
  }
  console.log(`drive open in ${spent()}`);
  if (process.argv.includes('--bare')) {
    await page.addStyleTag({ content: '#drive{display:none!important}' });
  }
  await page.evaluate(
    throttle => {
      trackbed.set('trainBrake', 0);
      trackbed.set('throttle', throttle);
    },
    Number(option('throttle', '60')),
  );
  let now = 0;
  for (const stop of option('at', '5').split(',').map(Number)) {
    await advance(page, stop - now);
    now = stop;
    await page.waitForTimeout(2500);
    for (const view of option('views', 'chase,cab,lineside,rider').split(',')) {
      await page.evaluate(view => trackbed.setView(view), view);
      await page.waitForTimeout(1200);
      await page.screenshot({ path: join(out, `${stop}-${view}.jpg`), type: 'jpeg', quality: 88 });
    }
    for (const [i, orbit] of (option('orbit', '') || '').split(';').filter(Boolean).entries()) {
      await page.evaluate(([around, up, away]) => {
        trackbed.setView('chase');
        Object.assign(trackbed.world.cameras.orbit, { around, up, away });
      }, orbit.split(',').map(Number));
      await page.waitForTimeout(1200);
      await page.screenshot({
        path: join(out, `${stop}-orbit${i}.jpg`),
        type: 'jpeg',
        quality: 88,
      });
    }
    console.log(
      `${stop} s: ${JSON.stringify(
        await page.evaluate(() => {
          const s = trackbed.engine.sample();
          const w = trackbed.world;
          const i = w.renderer.info;
          return {
            kmh: Math.round(Math.abs(s.speed) * 36) / 10,
            metres: Math.round(s.distance),
            things: w.things?.shown,
            triangles: i.render.triangles,
            calls: i.render.calls,
            textures: i.memory.textures,
            rate: document.querySelector('#stats')?.textContent.match(/(\d+) pictures/)?.[1],
          };
        }),
      )}`,
    );
  }
  console.log(
    `missing: ${JSON.stringify(await page.evaluate(() => [...trackbed.world.content.missing]).then(list => [list.length, ...list.slice(0, 25)]))}`,
  );
  console.log(
    errors.length
      ? `page errors:\n${[...new Set(errors)].slice(0, 10).join('\n')}`
      : 'no page errors',
  );
  if (errors.length) {
    process.exitCode = 1;
  }
} finally {
  await browser.close();
}
