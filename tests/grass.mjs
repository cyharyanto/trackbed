// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Rides through the land on computers of different speed, with a clock that this test sets, and looks whether the grass ahead of the train is
// there. It needs no browser. A player saw bare banks ahead of the cab while the computer was busy: the grass came too late.
// The grass is made in the page here, as on a device without a core to spare for helpers.
//
//   node tests/grass.mjs

import { register } from 'node:module';

register('../tools/lib/scene-hooks.mjs', import.meta.url);
const { CloseGrass } = await import('../web/view/land/close-grass.js');
const { FarGrass } = await import('../web/view/land/far-grass.js');
const THREE = await import('three');

const SECONDS = 40;
const GATHERS = 20; // seconds until the train has its speed, which is quicker than any real one
const PAUSE = [30, 32]; // seconds from the start between which a computer with a pause has hardly any time for grass
const RIDES = [
  { name: 'a quick computer at 77 km/h', pictures: 60, speed: 77, slow: 1 },
  { name: 'a busy computer at 77 km/h', pictures: 20, speed: 77, slow: 3 },
  { name: 'a busy computer at 120 km/h', pictures: 20, speed: 120, slow: 3 },
  { name: 'a slow computer at 77 km/h', pictures: 12, speed: 77, slow: 4.5 },
  {
    name: 'a computer that is busy for two seconds',
    pictures: 30,
    speed: 77,
    slow: 2,
    pause: true,
  },
];

const material = new THREE.MeshBasicMaterial();
const shapes = [new THREE.BufferGeometry()];
const plants = {
  tallgrass: { shapes, material },
  dandelion: { shapes, material },
  tufts: null,
  meadow: { count: 3600, shape: shapes[0], material },
};
const level = { grass: 0.6, far: { grass: 52, dense: 70, meadow: 420 } };
const scene = { add() {}, remove() {} };

let now = 0;
const clock = () => now;

/** Close grass: how much of the ground up to 40 m ahead shows it. A cell takes 0.4 ms on a quick computer. */
function closeGrass(work) {
  const size = 5;
  const grower = {
    cell: () => {
      now += work(0.4);
      return [];
    },
  };
  const grass = new CloseGrass(scene, { small: false, seed: 1 }, plants, level, grower, clock);
  let shown = new Set();
  grass.fillMeshes = () => {
    shown = new Set(grass.cells.keys());
  };
  const share = z => {
    let [wanted, there] = [0, 0];
    for (let far = 0; far <= 40; far += size) {
      for (let side = -10; side <= 10; side += size) {
        wanted++;
        there += shown.has(`${Math.floor(side / size)},${Math.floor((z - far) / size)}`) ? 1 : 0;
      }
    }
    return there / wanted;
  };
  return { grass, share };
}

/** Far grass: how much of what the ground from 45 to 150 m ahead needs is there. A hundred clumps take 0.4 ms on a quick computer. */
function farGrass(work) {
  const size = 96;
  const none = new Float32Array(0);
  const grower = {
    *patch(i, j, share) {
      for (let n = 0; n < plants.meadow.count * share; n += 100) {
        now += work(0.4);
        yield;
      }
      return { matrices: none, tints: none };
    },
  };
  const grass = new FarGrass(scene, { small: false, seed: 1 }, plants, level, grower, clock);
  const share = z => {
    let [wanted, there] = [0, 0];
    for (let far = 45; far <= 150; far += 5) {
      for (const side of [-12, 12]) {
        const patch = grass.patches.get(
          `${Math.floor(side / size)},${Math.floor((z - far) / size)}`,
        );
        const need = Math.min(1, (level.far.dense / far) ** 1.4);
        wanted++;
        there += (patch?.share ?? 0) >= need ? 1 : 0;
      }
    }
    return there / wanted;
  };
  return { grass, share };
}

/** The smallest share of grass ahead in any picture of a ride. */
function ride(kind, { pictures, speed, slow, pause = false }) {
  now = 0;
  const isBusy = () => pause && now > PAUSE[0] * 1000 && now < PAUSE[1] * 1000;
  const { grass, share } = kind(milliseconds => milliseconds * slow * (isBusy() ? 50 : 1));
  grass.follow(0, 0, true);
  let least = 1;
  let z = 0;
  for (let n = 1; n < pictures * SECONDS; n++) {
    now = (n * 1000) / pictures;
    z -= ((speed / 3.6) * Math.min(1, now / 1000 / GATHERS)) / pictures;
    grass.follow(0, z);
    least = Math.min(least, share(z));
  }
  return least;
}

let failed = 0;
for (const [name, kind] of [
  ['close grass', closeGrass],
  ['far grass', farGrass],
]) {
  for (const each of RIDES) {
    const least = ride(kind, each);
    failed += least === 1 ? 0 : 1;
    console.log(
      `${least === 1 ? 'ok  ' : 'FAIL'} ${name}, ${each.name}: never less than ${Math.round(least * 100)} % of it ahead`,
    );
  }
}
process.exitCode = failed ? 1 : 0;
