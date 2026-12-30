// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Takes pictures of a drive from every camera, for a person or an agent to look at. A clean console does not prove a picture.
//
//   node tests/look.mjs <route> <consist> [--light dawn,day,evening,night] [--views chase,cab,lineside,rider] [--at 30,90]
//                       [--level high] [--size 1280x720] [--path outbound] [--activity meeting] [--weather rain] [--burst 0] [--out test-results/look]
//
// --bare hides the controls. All single pictures are also joined in one sheet.
// --burst takes that many pictures in a row, 1/6 s apart, from each view, joined in one sheet, to show jumps and flicker.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { advance, landAround, openBrowser, startDrive } from './browser.mjs';
import { root } from '../tools/lib/engine.mjs';

const [route, consist] = process.argv.slice(2);
const option = (name, fallback) =>
  process.argv.includes(`--${name}`)
    ? process.argv[process.argv.indexOf(`--${name}`) + 1]
    : fallback;
const lights = option('light', 'day').split(',');
const views = option('views', 'chase,cab,lineside,rider').split(',');
const stops = option('at', '40').split(',').map(Number);
const level = option('level', 'high');
const [width, height] = option('size', '1280x720').split('x').map(Number);
const burst = Number(option('burst', 0));
const out = join(root, option('out', 'test-results/look'));
mkdirSync(out, { recursive: true });
const browser = await openBrowser({ width, height });
let faults = 0;
const all = [];
try {
  console.log(`Graphics: ${browser.card}`);
  if (!browser.real) {
    console.error('This is not a real graphics card, so the pictures prove little.');
    process.exitCode = 1;
  }
  for (const light of lights) {
    const { page, errors, opened } = await startDrive(browser, {
      route,
      consist,
      activity: option('activity'),
      path: option('path', 'outbound'),
      light,
      level,
      weather: option('weather', 'clear'),
    });
    if (process.argv.includes('--bare')) {
      await page.addStyleTag({ content: '#drive{display:none!important}' });
    }
    await page.evaluate(() => {
      trackbed.set('trainBrake', 0);
      trackbed.set('throttle', 55);
    });
    let now = 0;
    for (const stop of stops) {
      await advance(page, Math.max(0, stop - now));
      const pause = () => page.evaluate(() => document.getElementById('pause').click());
      await page.waitForTimeout(600); // the camera follows the train to its new place
      await pause();
      await landAround(page);
      await pause();
      now = stop;
      for (const view of views) {
        await page.evaluate(view => trackbed.setView(view), view);
        await page.waitForTimeout(900);
        const name = `${route}-${consist || option('activity')}-${level}-${light}-${stop}-${view}`;
        if (burst) {
          const shots = [];
          for (let i = 0; i < burst; i++) {
            shots.push((await page.screenshot({ type: 'jpeg', quality: 80 })).toString('base64'));
            await page.waitForTimeout(60);
          }
          const sheet = await browser.context.newPage();
          const across = Math.min(3, burst);
          await sheet.setViewportSize({
            width: 1500,
            height: Math.ceil(burst / across) * Math.round(((1500 / across) * height) / width),
          });
          await sheet.setContent(
            `<body style="margin:0;display:grid;grid-template-columns:repeat(${across},1fr)">${shots.map(s => `<img style="width:100%;display:block" src="data:image/jpeg;base64,${s}">`).join('')}`,
          );
          await sheet.screenshot({
            path: join(out, `${name}-burst.jpg`),
            type: 'jpeg',
            quality: 85,
          });
          await sheet.close();
        } else {
          const shot = await page.screenshot({
            path: join(out, `${name}.jpg`),
            type: 'jpeg',
            quality: 88,
          });
          all.push([name, shot.toString('base64')]);
        }
      }
    }
    const facts = await page.evaluate(() => {
      const s = trackbed.engine.sample();
      return {
        kmh: Math.round(Math.abs(s.speed) * 36) / 10,
        metres: Math.round(s.distance),
        kN: Math.round(s.force / 10) / 100,
        triangles: trackbed.world.triangles,
      };
    });
    console.log(
      `${light}: opened in ${opened.toFixed(1)} s, ${JSON.stringify(facts)}${errors.length ? `\n  page errors:\n  ${[...new Set(errors)].slice(0, 8).join('\n  ')}` : ', no page errors'}`,
    );
    faults += errors.length;
    await page.close();
  }
  if (all.length > 1) {
    const sheet = await browser.context.newPage();
    const across = Number(option('across', 2));
    const w = 1600;
    await sheet.setViewportSize({
      width: w,
      height: Math.ceil(all.length / across) * Math.round(((w / across) * height) / width),
    });
    await sheet.setContent(
      `<body style="margin:0;display:grid;grid-template-columns:repeat(${across},1fr)">${all.map(([name, s]) => `<div style="position:relative;line-height:0"><img style="width:100%" src="data:image/jpeg;base64,${s}"><b style="position:absolute;left:4px;bottom:10px;font:12px sans-serif;color:#fff;background:#000a;padding:2px 4px">${name.split('-').slice(-4).join(' ')}</b></div>`).join('')}`,
    );
    await sheet.screenshot({
      path: join(out, `${option('name', 'sheet')}.jpg`),
      type: 'jpeg',
      quality: 86,
    });
  }
} finally {
  await browser.close();
}
writeFileSync(join(out, 'last-run.txt'), new Date().toISOString());
if (faults) {
  process.exitCode = 1;
}
