// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Pictures of every place on a railway where something is built: tunnel mouths, bridges, switches, signals and stations.
// Drives pass these quickly, and faults hide there.
//
//   node tests/places.mjs <route> <consist> [--only mouth,bridge,crossing,switch,signal,station] [--light day] [--level high] [--out test-results/places]

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { openBrowser, startDrive } from './browser.mjs';
import { root } from '../tools/lib/engine.mjs';

const [route, consist] = process.argv.slice(2);
const option = (name, fallback) =>
  process.argv.includes(`--${name}`)
    ? process.argv[process.argv.indexOf(`--${name}`) + 1]
    : fallback;
const only = option('only', 'mouth,bridge,crossing,switch,signal,station').split(',');
const light = option('light', 'day');
const level = option('level', 'high');
const out = join(root, option('out', 'test-results/places'));
mkdirSync(out, { recursive: true });
const browser = await openBrowser({ width: 960, height: 600 });
try {
  if (!browser.real) {
    console.error(`Not a real graphics card: ${browser.card}`);
    process.exitCode = 1;
  }
  const { page, errors } = await startDrive(browser, { route, consist, light, level });
  await page.addStyleTag({ content: '#drive{display:none!important}' });
  const places = await page.evaluate(() => {
    const { world } = trackbed;
    const { land, railway, small } = world;
    const k = small ? 1 : 4.2;
    const list = [];
    const from = (kind, x, y, z, dx, dz, up, back, high) => {
      const cx = x + dx * back;
      const cz = z + dz * back;
      list.push({
        kind,
        eye: [cx, Math.max(land.height(cx, cz) + 0.35 * k, y + high), cz],
        at: [x, y + up, z],
      });
    };
    for (const p of land.portals) {
      from(
        'mouth',
        p.x,
        p.y,
        p.z,
        p.ox * 0.95 - p.oz * 0.3,
        p.oz * 0.95 + p.ox * 0.3,
        0.7 * k,
        5.5 * k,
        1.2 * k,
      );
      from(
        'mouth',
        p.x,
        p.y,
        p.z,
        -p.ox * 0.5 - p.oz * 0.85,
        -p.oz * 0.5 + p.ox * 0.85,
        0.7 * k,
        6.5 * k,
        4.5 * k,
      );
    }
    for (const f of land.features) {
      if (/crossing/.test(f.type)) {
        const [x, y, z, heading] = f.points[Math.floor(f.points.length / 2)];
        const a = Math.sin(heading);
        const b = -Math.cos(heading);
        from('crossing', x, y, z, a * 0.8 - b * 0.6, b * 0.8 + a * 0.6, 0.2 * k, 4 * k, 0.9 * k);
      }
    }
    for (const f of [...land.crossings]) {
      const [x, z] = f.points[Math.floor(f.points.length / 2)];
      const near = land.nearest(x, z);
      from('bridge', x, near.height, z, 0.75, 0.66, 0, 9 * k, 1.5 * k);
    }
    for (const s of railway.switches) {
      const [x, y, z] = s.at;
      from('switch', x, y, z, 0.6, 0.8, 0.1, 3.2 * k, 1.5 * k);
    }
    railway.signals.forEach(({ at: [x, y, z], heading }) =>
      from(
        'signal',
        x,
        y,
        z,
        -Math.sin(heading) + Math.cos(heading) * 0.35,
        Math.cos(heading) + Math.sin(heading) * 0.35,
        0.8 * k,
        3.4 * k,
        0.9 * k,
      ),
    );
    for (const p of railway.platforms) {
      const x = (p.from[0] + p.to[0]) / 2;
      const z = (p.from[2] + p.to[2]) / 2;
      const dx = p.to[0] - p.from[0];
      const dz = p.to[2] - p.from[2];
      const long = Math.hypot(dx, dz);
      from(
        'station',
        x,
        p.from[1],
        z,
        (dx / long) * 0.8 + 0.5,
        (dz / long) * 0.8,
        0.5 * k,
        8 * k,
        1.6 * k,
      );
    }
    world.moveCamera = function () {
      const { eye, at } = this.fixed ?? list[0];
      this.camera.fov = 48;
      this.camera.updateProjectionMatrix();
      this.camera.position.set(...eye);
      this.camera.lookAt(...at);
    };
    return list;
  });
  // One pass along the line, so that ground built for one place serves the next.
  const taken = Object.fromEntries(only.map(kind => [kind, []]));
  for (const place of places.filter(p => only.includes(p.kind)).sort((a, b) => a.at[0] - b.at[0])) {
    await page.evaluate(
      place =>
        new Promise(done => {
          const { world } = trackbed;
          world.fixed = place;
          world.shown = false;
          requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done)));
        }),
      place,
    );
    taken[place.kind].push(
      (await page.screenshot({ type: 'jpeg', quality: 85 })).toString('base64'),
    );
  }
  for (const [kind, shots] of Object.entries(taken)) {
    if (!shots.length) {
      continue;
    }
    const sheet = await browser.context.newPage();
    const across = Math.min(3, shots.length);
    await sheet.setViewportSize({
      width: 1680,
      height: Math.ceil(shots.length / across) * Math.round((1680 / across) * 0.625),
    });
    await sheet.setContent(
      `<body style="margin:0;display:grid;grid-template-columns:repeat(${across},1fr)">${shots.map(s => `<img style="width:100%;display:block" src="data:image/jpeg;base64,${s}">`).join('')}`,
    );
    await sheet.screenshot({
      path: join(out, `${route}-${kind}-${light}.jpg`),
      type: 'jpeg',
      quality: 85,
    });
    await sheet.close();
    console.log(`${kind}: ${shots.length} pictures`);
  }
  console.log(errors.length ? [...new Set(errors)].slice(0, 5).join('\n') : 'no page errors');
  if (errors.length) {
    process.exitCode = 1;
  }
} finally {
  await browser.close();
}
