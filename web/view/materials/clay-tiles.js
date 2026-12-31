// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// A roof of curved clay tiles: rows that lap over each other, each tile fired a little differently, with moss and soot from years of rain.

import * as THREE from 'three';
import { hash, noise, step } from '../random.js';

const TILE = { wide: 0.24, long: 0.32 }; // metres that show of one
const COLUMNS = 16;
const ROWS = 12;
const DOTS = 12; // across one tile

export function clayTiles() {
  const [wide, high] = [COLUMNS * DOTS, ROWS * DOTS];
  const data = new Uint8Array(wide * high * 4);
  for (let y = 0; y < high; y++) {
    for (let x = 0; x < wide; x++) {
      const [column, row] = [Math.floor(x / DOTS), Math.floor(y / DOTS)];
      const [u, v] = [(x % DOTS) / DOTS, (y % DOTS) / DOTS];
      const own = 0.8 + (hash(column, row, 3) / 4294967296) * 0.34;
      const round = 0.68 + 0.32 * Math.sin(u * Math.PI); // light on the back of the curve
      const lap = v < 0.14 ? 0.62 : 1; // the shadow under the row above
      const soot = 1 - 0.3 * step(0.1, 0.7, noise(x / 40, y / 40, 8));
      const shade = 255 * own * round * lap * soot;
      const at = (y * wide + x) * 4;
      data.set([Math.min(255, shade), Math.min(255, shade), Math.min(255, shade), 255], at);
    }
  }
  const picture = new THREE.DataTexture(data, wide, high);
  picture.wrapS = picture.wrapT = THREE.RepeatWrapping;
  // The shapes of roofs count 1.6 m to a step: see sheet() in structures/iron.js.
  picture.repeat.set(1.6 / (COLUMNS * TILE.wide), 1.6 / (ROWS * TILE.long));
  picture.colorSpace = THREE.SRGBColorSpace;
  picture.magFilter = THREE.LinearFilter;
  picture.minFilter = THREE.LinearMipmapLinearFilter;
  picture.generateMipmaps = true;
  picture.anisotropy = 8;
  picture.needsUpdate = true;
  return new THREE.MeshStandardMaterial({
    map: picture,
    vertexColors: true,
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
}
