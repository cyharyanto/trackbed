// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Corrugated iron that has stood in the weather for years. Iron comes in sheets, and each rusts at its own pace: the zinc goes dull,
// then spots appear, then streaks run down the ridges until the whole sheet is brown. Neighbours differ, because some were replaced.

import * as THREE from 'three';
import { hash, step } from '../random.js';

const SHEET = { wide: 0.8, long: 2.4 }; // metres
const COLUMNS = 12;
const ROWS = 3;
const DOTS = 40; // along each metre
const RIDGES = 1.6; // metres of iron that one length of the picture of its ridges covers: see sheet() in iron.js

const ZINC = ['#b4b8b6', '#d6c9a6'];
const RUST = ['#c88446', '#8e4a26'];
const colours = list => list.map(value => new THREE.Color(value).convertLinearToSRGB().toArray());

/** Smooth chance from 0 to 1 that repeats after so many steps each way. */
function repeating(x, y, across, down, seed) {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [step(0, 1, x - i), step(0, 1, y - j)];
  const at = (m, n) => hash((i + m) % across, (j + n) % down, seed) / 4294967296;
  const low = at(0, 0) + (at(1, 0) - at(0, 0)) * u;
  const high = at(0, 1) + (at(1, 1) - at(0, 1)) * u;
  return low + (high - low) * v;
}

/** How far a dot is rusted, from 0 to 1. age: how old the whole roof or wall is, from 0 to 1. */
function rustAt(px, py, age, seed) {
  const [x, y] = [px / DOTS, py / DOTS];
  const [column, row] = [Math.floor(x / SHEET.wide), Math.floor(y / SHEET.long)];
  const own = hash(column, row, seed) / 4294967296;
  const width = COLUMNS * SHEET.wide;
  const height = ROWS * SHEET.long;
  const noise = (fx, fy, n) =>
    repeating(x * fx, y * fy, Math.round(width * fx), Math.round(height * fy), seed + n);
  const streaks = noise(10, 1.25, 1);
  const spots = noise(5, 5, 2) * 0.6 + noise(20, 20, 3) * 0.4;
  const lap = step(0.3, 0, y - row * SHEET.long) * 0.16; // water stays where one sheet lies over the next
  const worn = streaks * 0.45 + spots * 0.55 + lap + (own - 0.5) * 0.75;
  return step(1.02 - age, 1.3 - age, worn);
}

function draw(age, seed) {
  const wide = Math.round(COLUMNS * SHEET.wide * DOTS);
  const high = Math.round(ROWS * SHEET.long * DOTS);
  const [zinc, rust] = [colours(ZINC), colours(RUST)];
  const data = new Uint8Array(wide * high * 4);
  const stained = age * 0.8;
  for (let py = 0; py < high; py++) {
    for (let px = 0; px < wide; px++) {
      const rusted = rustAt(px, py, age, seed);
      const grain = hash(px >> 1, py >> 2, seed + 9) / 4294967296;
      const joint = px % (SHEET.wide * DOTS) < 1 || py % (SHEET.long * DOTS) < 1 ? 0.78 : 1;
      const at = (py * wide + px) * 4;
      for (let c = 0; c < 3; c++) {
        const clean = zinc[0][c] + (zinc[1][c] - zinc[0][c]) * stained;
        const brown =
          rust[0][c] + (rust[1][c] - rust[0][c]) * step(0.35, 1, rusted * (0.7 + grain * 0.6));
        data[at + c] = 255 * (clean + (brown - clean) * rusted) * joint * (0.93 + grain * 0.1);
      }
      data[at + 3] = 255;
    }
  }
  const picture = new THREE.DataTexture(data, wide, high);
  picture.wrapS = picture.wrapT = THREE.RepeatWrapping;
  picture.repeat.set(RIDGES / (COLUMNS * SHEET.wide), RIDGES / (ROWS * SHEET.long));
  picture.colorSpace = THREE.SRGBColorSpace;
  picture.magFilter = THREE.LinearFilter;
  picture.minFilter = THREE.LinearMipmapLinearFilter;
  picture.generateMipmaps = true;
  picture.anisotropy = 8;
  picture.needsUpdate = true;
  return picture;
}

/** Iron of three ages, from the material of new iron: { spotted, worn, brown }. */
export function rustyIron(iron) {
  return Object.fromEntries(
    Object.entries({ spotted: 0.4, worn: 0.62, brown: 0.95 }).map(([name, age], i) => {
      const material = iron.clone();
      material.color?.set('#ffffff');
      material.map = draw(age, 71 + i);
      return [name, material];
    }),
  );
}
