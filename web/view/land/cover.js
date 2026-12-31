// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// What covers the ground of a real place: a letter for each square of a grid, as tools/lib/land-cover.mjs names them. t trees, s shrubs,
// g grass, f fields, b buildings, o bare ground, w water, m wetland.

import { noise } from '../random.js';

export class Cover {
  /** runs: letters with how often each repeats, such as "t120b3", row by row from the north-west. */
  constructor({ x, z, step, columns, rows }, runs) {
    Object.assign(this, { x, z, step, columns, rows });
    this.letters = [...runs.matchAll(/([a-z])(\d+)/g)].flatMap(([, letter, count]) =>
      Array(Number(count)).fill(letter),
    );
  }

  set(n, letter) {
    this.letters[n] = letter;
  }

  /** The letter at a place. The edges between squares wander, so that no straight line shows. Beyond the grid there are trees. */
  at(px, pz) {
    const wander = this.step * 0.45;
    const u = (px - this.x + noise(px / 38, pz / 38, 5) * wander) / this.step;
    const v = (pz - this.z + noise(px / 38, pz / 38, 9) * wander) / this.step;
    const [i, j] = [Math.round(u), Math.round(v)];
    return i < 0 || j < 0 || i >= this.columns || j >= this.rows
      ? 't'
      : this.letters[j * this.columns + i];
  }
}
