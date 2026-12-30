// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Close pictures of every different vehicle of a train: from the side at the height of the wheels, and from a corner.
// node tools/validate.mjs measures whether each one holds together. These show whether it looks as if it does.
//
//   node tests/vehicles.mjs <route> <consist> [--light day] [--out test-results/vehicles]

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { openBrowser, startDrive } from './browser.mjs';
import { root } from '../tools/lib/engine.mjs';

const [route, consist] = process.argv.slice(2);
const option = (name, fallback) =>
  process.argv.includes(`--${name}`)
    ? process.argv[process.argv.indexOf(`--${name}`) + 1]
    : fallback;
const light = option('light', 'day');
const out = join(root, option('out', 'test-results/vehicles'));
mkdirSync(out, { recursive: true });
const browser = await openBrowser({ width: 1200, height: 675 });
try {
  if (!browser.real) {
    console.error(`Not a real graphics card: ${browser.card}`);
    process.exitCode = 1;
  }
  const { page, errors } = await startDrive(browser, { route, consist, light, level: 'high' });
  const shots = [];
  await page.addStyleTag({ content: '#drive{display:none!important}' });
  const views = await page.evaluate(() => {
    const { world } = trackbed;
    const seen = new Set();
    const views = [];
    world.trains.vehicles.forEach((v, i) => {
      if (seen.has(v.name)) {
        return;
      }
      seen.add(v.name);
      const w = v.width;
      const l = v.length;
      const end = l / 2;
      // Side views keep the near bogie and the couplers large. The last one is a whole side.
      for (const [eye, at, fov] of [
        [[w * 1.7, w * 0.3, -end * 0.62], [0, w * 0.3, -end * 0.62], 62],
        [[-w * 1.5, w * 0.34, end + w * 1.1], [0, w * 0.32, end * 0.72], 50],
        [[l * 0.95, w * 0.75, 0], [0, w * 0.55, 0], 62],
      ]) {
        views.push({ i, eye, at, fov });
      }
    });
    world.moveCamera = function () {
      const f = this.fixed ?? views[0];
      const g = this.trains.vehicles[f.i].group;
      g.updateMatrixWorld(true);
      const V = this.camera.position.constructor;
      const eye = new V(...f.eye).applyMatrix4(g.matrixWorld);
      eye.y = Math.max(eye.y, this.land.height(eye.x, eye.z) + f.eye[1] * 0.4);
      this.camera.fov = f.fov;
      this.camera.updateProjectionMatrix();
      this.camera.position.copy(eye);
      this.camera.lookAt(new V(...f.at).applyMatrix4(g.matrixWorld));
    };
    return views;
  });
  for (const view of views) {
    await page.evaluate(
      view =>
        new Promise(done => {
          const { world } = trackbed;
          world.fixed = view;
          world.shown = false;
          requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done)));
        }),
      view,
    );
    shots.push((await page.screenshot({ type: 'jpeg', quality: 88 })).toString('base64'));
  }
  const sheet = await browser.context.newPage();
  await sheet.setViewportSize({ width: 1950, height: (views.length / 3) * 366 });
  await sheet.setContent(
    `<body style="margin:0;display:grid;grid-template-columns:repeat(3,1fr)">${shots.map(s => `<img style="width:100%;display:block" src="data:image/jpeg;base64,${s}">`).join('')}`,
  );
  await sheet.screenshot({
    path: join(out, `${route}-${consist}-${light}.jpg`),
    type: 'jpeg',
    quality: 88,
  });
  console.log(
    `${route} ${consist}: ${views.length / 3} vehicles`,
    errors.length ? [...new Set(errors)].slice(0, 5).join('\n') : 'no page errors',
  );
  if (errors.length) {
    process.exitCode = 1;
  }
} finally {
  await browser.close();
}
