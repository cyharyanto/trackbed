// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Drives from a standing start in real time, as a player does, and names what was slow in each long frame.
//
//   node tests/hitches.mjs <route> <consist> [--seconds 45] [--level high] [--light day] [--size 2560x1440] [--limit 30] [--views chase,rider]

import { openBrowser, startDrive } from './browser.mjs';

const [route, consist] = process.argv.slice(2);
const option = (name, fallback) =>
  process.argv.includes(`--${name}`)
    ? process.argv[process.argv.indexOf(`--${name}`) + 1]
    : fallback;
const [width, height] = option('size', '2560x1440').split('x').map(Number);
const seconds = Number(option('seconds', 45));
const limit = Number(option('limit', 30));
const views = option('views', 'chase').split(',');
const browser = await openBrowser({ width, height });
try {
  const { page, errors, opened } = await startDrive(browser, {
    route,
    consist,
    light: option('light', 'day'),
    level: option('level', 'high'),
  });
  await page.evaluate(limit => {
    const { world } = trackbed;
    const log = (globalThis.hitches = { frames: 0, slow: [], total: 0 });
    const parts = {};
    const began = performance.now();
    let last = 0;
    let programs = world.renderer.info.programs.length;
    const time = (owner, method, name) => {
      const was = owner[method].bind(owner);
      owner[method] = (...given) => {
        const start = performance.now();
        const result = was(...given);
        parts[name] = (parts[name] ?? 0) + performance.now() - start;
        return result;
      };
    };
    time(world.land, 'follow', 'ground');
    time(world.land.nearPlants, 'fill', 'plants');
    time(world.land.closeGrass, 'follow', 'grass');
    time(world.line, 'follow', 'line');
    time(world.trains, 'place', 'trains');
    time(world, 'moveCamera', 'camera');
    time(world.smoke, 'update', 'smoke');
    if (world.composer) {
      time(world.composer, 'render', 'drawing');
    }
    const draw = world.render.bind(world);
    world.render = (...given) => {
      const start = performance.now();
      for (const name in parts) {
        parts[name] = 0;
      }
      draw(...given);
      const now = performance.now();
      const gap = last ? start - last : 0;
      last = start;
      log.frames++;
      log.total += gap;
      const made = world.renderer.info.programs.length - programs;
      programs += made;
      if (now - start > limit || gap > limit) {
        log.slow.push(
          `${((now - began) / 1000).toFixed(1)} s: gap ${gap.toFixed(0)}, script ${(now - start).toFixed(0)} ms${made ? `, ${made} new shaders` : ''}, ${Object.entries(
            parts,
          )
            .filter(([, ms]) => ms > 2)
            .map(([name, ms]) => `${name} ${ms.toFixed(0)}`)
            .join(', ')}`,
        );
      }
    };
    trackbed.set('trainBrake', 0);
    trackbed.set('throttle', 60);
  }, limit);
  for (const view of views) {
    await page.evaluate(view => trackbed.setView(view), view);
    await page.waitForTimeout((seconds * 1000) / views.length);
  }
  const log = await page.evaluate(() => hitches);
  console.log(
    `${route} ${consist}: opened in ${opened.toFixed(1)} s, ${log.frames} frames, ${((log.frames / log.total) * 1000).toFixed(1)} fps, ${log.slow.length} over ${limit} ms\n  ${log.slow.slice(0, 25).join('\n  ')}`,
  );
  if (errors.length) {
    console.error([...new Set(errors)].slice(0, 5).join('\n'));
    process.exitCode = 1;
  }
} finally {
  await browser.close();
}
