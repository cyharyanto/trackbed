// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Proves that a worker makes the same land as the page: number for number, for squares, close grass and far grass. The land goes through the same copy
// that a message makes of it. It needs no browser.
//
//   node tests/helpers.mjs

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EngineSession, root } from '../tools/lib/engine.mjs';
import { buildScene, describe, finish } from '../tools/lib/scene.mjs';

const { Grower } = await import('../web/view/land/grower.js');
const { landFrom, snapshotOf } = await import('../web/view/land/snapshot.js');

const RAILWAYS = [
  ['WattleCreek', 'branch-steam'],
  ['Gilas', 'coal-loaded'],
  ['PossumPark', 'ride-on-steam'],
];

/** Everything in it as one text, so that two of them can be compared. */
const print = value =>
  JSON.stringify(value, (_, part) => (ArrayBuffer.isView(part) ? Array.from(part) : part));

let failed = 0;
function compare(name, here, there) {
  const [a, b] = [print(here), print(there)];
  const right = a === b && a.length > 100;
  failed += right ? 0 : 1;
  console.log(
    `${right ? 'ok  ' : 'FAIL'} ${name}: ${a.length} characters${a === b ? '' : ', and the worker gives others'}`,
  );
}

for (const [route, consist] of RAILWAYS) {
  const session = await new EngineSession().start({ route, path: 'outbound', consist });
  const file = join(root, 'content', 'ROUTES', route, 'trackbed-scenery.json');
  const railway = await describe(session, JSON.parse(readFileSync(file, 'utf8')));
  await session.close();
  const { land } = buildScene(railway);
  land.shadeFrom({ x: 0.6, y: 0.5, z: 0.3 });
  // The scene for Node.js has no drawn grass, so the numbers of its shapes are given here.
  const settings = { ...land.settings(), blades: 3, clumps: 3600 };
  const page = new Grower(land, settings);
  const parcel = structuredClone({ land: snapshotOf(land), settings });
  const worker = new Grower(landFrom(parcel.land), parcel.settings);
  for (const part of [0.2, 0.7]) {
    const [x, , z] = land.far[Math.floor(land.far.length * part)];
    const at = size => [Math.floor(x / size), Math.floor(z / size)];
    const place = `${route}, ${Math.round(part * 100)} % of the way`;
    compare(`${place}, a square`, ...[page, worker].map(g => finish(g.square(...at(land.square)))));
    // Some cells lie on the track or in a house and are empty, so a row of them is compared.
    const [cx, cz] = at(settings.size);
    const row = grower => [2, 3, 4, 5, 6].map(n => grower.cell(cx + n, cz + n));
    compare(`${place}, close grass`, row(page), row(worker));
    const k = land.small ? 0.27 : 1;
    compare(
      `${place}, far grass`,
      ...[page, worker].map(g => finish(g.patch(...at(96 * k), 0.15, 96 * k, k))),
    );
  }
  // Things with functions of their own are where a parcel can go wrong. A railway may have none of a kind.
  const special = {
    'a rice field': [...(land.terraces?.plots.values() ?? [])][0],
    'a town': land.towns[0],
    'a dam': land.dams[0],
    'a village': land.villages[0],
  };
  for (const [name, thing] of Object.entries(special).filter(([, found]) => found)) {
    const at = [Math.floor(thing.x / land.square), Math.floor(thing.z / land.square)];
    compare(`${route}, the square of ${name}`, ...[page, worker].map(g => finish(g.square(...at))));
  }
}
process.exitCode = failed ? 1 : 0;
