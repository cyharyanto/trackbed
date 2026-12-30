#!/usr/bin/env node
// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Shows how a railway would lie in its invented land for each compass heading of its start, and which heading suits it best.
//
//   node tools/site.mjs <id> [--template folder]
//
// It changes nothing. Put the heading that you choose in origin.heading and build again.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EngineSession, root } from './lib/engine.mjs';
import { LEVELS, Land, THREE, describe, placeScenery, seedOf } from './lib/scene.mjs';
import { readTemplates, templateFolders } from './lib/template.mjs';

const id = process.argv[2];
const content = join(root, 'content');
const entry = JSON.parse(readFileSync(join(content, 'index.json'), 'utf8')).railways.find(
  r => r.route === id,
);
if (!entry) {
  console.error('Name a railway of content/index.json: node tools/site.mjs <id>');
  process.exit(2);
}
const file = join(content, 'ROUTES', id, 'trackbed-scenery.json');
const scenery = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
if (scenery?.terrain) {
  console.error(`${entry.name} stands on measured ground, so it cannot be turned`);
  process.exit(2);
}
const session = await new EngineSession(content).start({
  route: id,
  path: entry.runs[0].path,
  consist: entry.trains[0][0],
});
const railway = await describe(session, scenery);
await session.close();
const now = headingOf(id);
const small = railway.gauge < 0.7;
const found = [];

for (let heading = 0; heading < 360; heading += 15) {
  const turn = ((heading - now) * Math.PI) / 180;
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  const at = p => [
    p[0] * c - p[2] * s,
    p[1],
    p[0] * s + p[2] * c,
    ...p.slice(3, 4).map(h => h + turn),
    ...p.slice(4),
  ];
  const turned = {
    ...railway,
    scenery: null,
    track: railway.track.map(points => {
      const out = [];
      for (let k = 0; k < points.length; k += 3) {
        out.push(...at(points.slice(k, k + 3)));
      }
      return out;
    }),
    platforms: railway.platforms.map(p => ({ ...p, from: at(p.from), to: at(p.to) })),
  };
  const placed = placeScenery(railway);
  const land = new Land(
    new THREE.Scene(),
    new Proxy({}, { get: (known, name) => (known[name] ??= new THREE.MeshStandardMaterial()) }),
    {},
    turned,
    { ...placed, features: placed.features.map(f => ({ ...f, points: f.points.map(at) })) },
    seedOf(railway.name),
    LEVELS.high,
  );
  const off = [];
  for (const points of turned.track) {
    for (let k = 0; k < points.length; k += 9) {
      const [x, y, z] = points.slice(k, k + 3);
      if (!land.nearest(x, z).kind) {
        off.push(y - land.natural(x, z));
      }
    }
  }
  off.sort((a, b) => a - b);
  found.push({
    heading,
    middle: off[off.length >> 1],
    low: off[Math.floor(off.length * 0.1)],
    high: off[Math.floor(off.length * 0.9)],
    mean: off.reduce((sum, v) => sum + Math.abs(v), 0) / off.length,
  });
}
console.log(
  `${entry.name}, now at heading ${now}. Metres of the track above the land (below is negative)\nheading   mean distance   lowest tenth   middle   highest tenth`,
);
const best = [...found].sort((a, b) => a.mean - b.mean)[0];
for (const f of found) {
  console.log(
    `${String(f.heading).padStart(7)} ${f.mean.toFixed(1).padStart(15)} ${f.low.toFixed(1).padStart(14)} ${f.middle.toFixed(1).padStart(8)} ${f.high.toFixed(1).padStart(15)}${f === best ? '   best' : ''}`,
  );
}
console.log(
  small
    ? 'A mean under 1 m looks natural.'
    : 'A mean under 6 m looks natural, because these hills are high.',
);
process.exit(0);

function headingOf(id) {
  const { railways, surveys } = readTemplates(templateFolders());
  const railway = Object.values(railways).find(entry => entry.id === id);
  if (!railway) {
    throw new Error(`No template makes ${id}. Name the folder that does with --template`);
  }
  return (railway.origin ?? surveys[railway.survey].origin).heading;
}
