// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Rides through the land on computers of different speed, with a clock that this test sets, and looks whether the grass ahead of the train is
// there. It needs no browser. A player saw bare banks ahead of the cab while the computer was busy: the grass came too late.
//
//   node tests/grass.mjs [path of another close-grass.js, to compare]

import { register } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

register('../tools/lib/scene-hooks.mjs', import.meta.url);
const file = resolve(process.argv[2] ?? 'web/view/land/close-grass.js');
const { CloseGrass } = await import(pathToFileURL(file).href);
const THREE = await import('three');

const SIZE = 5; // metres of one cell
const LOOK = 24; // metres ahead that must have grass
const RIDES = [
  { name: 'a quick computer at 77 km/h', pictures: 60, speed: 77, work: 0.4 },
  { name: 'a busy computer at 77 km/h', pictures: 20, speed: 77, work: 1.2 },
  { name: 'a busy computer at 120 km/h', pictures: 20, speed: 120, work: 1.2 },
  { name: 'a slow computer at 77 km/h', pictures: 12, speed: 77, work: 1.8 },
];

const shape = new THREE.BufferGeometry();
const plants = {
  tallgrass: { shapes: [shape], material: new THREE.MeshBasicMaterial() },
  dandelion: { shapes: [shape], material: new THREE.MeshBasicMaterial() },
  tufts: null,
};
const level = { grass: 0.6, far: { grass: 52 } };

/** Shares of the ground ahead that showed grass, one for each picture. work: milliseconds that a cell takes. */
function ride({ pictures, speed, work }) {
  let now = 0;
  const clock = () => now;
  performance.now = clock; // for a version that asks the browser itself
  const grass = new CloseGrass(
    { add() {}, remove() {} },
    { small: false, seed: 1 },
    plants,
    level,
    clock,
  );
  let shown = new Set();
  grass.tallPlants = () => {
    now += work;
    return [];
  };
  grass.tufts = () => [];
  grass.fillMeshes = () => {
    shown = new Set(grass.cells.keys());
  };
  grass.follow(0, 0, true);
  const shares = [];
  for (let n = 1; n < pictures * 8; n++) {
    now = (n * 1000) / pictures;
    const z = -(now / 1000) * (speed / 3.6);
    grass.follow(0, z);
    let [wanted, there] = [0, 0];
    for (let far = 0; far <= LOOK; far += SIZE) {
      for (let side = -10; side <= 10; side += SIZE) {
        wanted++;
        there += shown.has(`${Math.floor(side / SIZE)},${Math.floor((z - far) / SIZE)}`) ? 1 : 0;
      }
    }
    shares.push(there / wanted);
  }
  return shares;
}

let failed = 0;
for (const each of RIDES) {
  const least = Math.min(...ride(each));
  const right = least === 1;
  failed += right ? 0 : 1;
  console.log(
    `${right ? 'ok  ' : 'FAIL'} ${each.name}: at least ${Math.round(least * 100)} % of the ground ahead has its grass`,
  );
}
process.exitCode = failed ? 1 : 0;
