// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Finds places for rice: small plots, each level behind its own low bank, where the map of a real place has fields. Neighbours are planted at
// different times, so one stands under water while the next is ripe.

import { hash, noise, seeded } from '../random.js';

const TRACK = 9; // metres between a plot and any track
const APART = 4; // metres between the places of a plot that are tried, so that no track slips through between them
const BANKED = 2.5; // metres that a plot beside the track may lie above or below it
const STEEPEST = 0.035;
const COMPANY = 7; // plots among the 25 around a place, itself included, that make a field
const FOLLOWS = 0.8; // how many plots are at the same stage as their neighbours
const EDGE = 1.5; // metres inside a plot that belong to its bank
const LEAN = 0.5; // how steeply the ground beside a terrace falls or rises to it

/**
 * Turns some of the land beside the line into fields, more than the map shows. besideLine: { share, within, houses }: which part of the land, how
 * far from the track, and how near and far from the next house. Fields lie together, so a smooth pattern chooses them.
 */
export function sowBesideLine(land, houses, { share, within, houses: [near, far] }) {
  const { cover } = land;
  const taken = new Set();
  for (const [x, , z] of land.far) {
    const reach = Math.ceil(within / cover.step);
    const [ci, cj] = [
      Math.round((x - cover.x) / cover.step),
      Math.round((z - cover.z) / cover.step),
    ];
    for (let i = ci - reach; i <= ci + reach; i++) {
      for (let j = cj - reach; j <= cj + reach; j++) {
        const [px, pz] = [cover.x + i * cover.step, cover.z + j * cover.step];
        const chosen = noise(px / 340, pz / 340, land.seed + 271) * 0.5 + 0.5 < share;
        if (chosen && Math.hypot(px - x, pz - z) < within) {
          taken.add(j * cover.columns + i);
        }
      }
    }
  }
  for (const n of taken) {
    const [x, z] = [
      cover.x + (n % cover.columns) * cover.step,
      cover.z + Math.floor(n / cover.columns) * cover.step,
    ];
    const away = houses.reduce((d, home) => Math.min(d, Math.hypot(home.x - x, home.z - z)), far);
    if (away > near && away < far) {
      cover.set(n, 'f');
    }
  }
}

/** The plots of a railway on one turned grid. The ground follows them, as terraces do: dug in on the high side and filled on the low one. */
export class Terraces {
  /** spec: size of a plot, heading of the grid, stages and how often each is met. within: metres from the line. together: [across, along], plots planted at one time. */
  constructor({ size: [wide, deep], heading, stages, within, together }) {
    const angle = (heading * Math.PI) / 180;
    Object.assign(this, { wide, deep, angle, stages, within, together, plots: new Map() });
    [this.sin, this.cos] = [Math.sin(angle), Math.cos(angle)];
  }

  /** Where a place lies on the grid, in plots. */
  on(x, z) {
    const { sin, cos } = this;
    return [(x * cos + z * sin) / this.wide, (z * cos - x * sin) / this.deep];
  }

  place(u, v) {
    const [a, b] = [u * this.wide, v * this.deep];
    return [a * this.cos - b * this.sin, a * this.sin + b * this.cos];
  }

  key(i, j) {
    return (i + 32768) * 65536 + j + 32768;
  }

  /** Lays the plots where the map has fields and the ground is gentle and free. */
  lay(land, houses) {
    const cells = new Map();
    const [ru, rv] = [this.wide, this.deep].map(side => Math.ceil(this.within / side));
    for (const [x, , z] of land.far) {
      const [ci, cj] = this.on(x, z).map(Math.floor);
      for (let i = ci - ru; i <= ci + ru; i++) {
        for (let j = cj - rv; j <= cj + rv; j++) {
          cells.set(this.key(i, j), [i, j]);
        }
      }
    }
    for (const [key, [i, j]] of cells) {
      const plot = this.plotAt(land, houses, i, j);
      if (plot) {
        this.plots.set(key, plot);
      }
    }
    this.leaveOutTheLonely();
    return this;
  }

  /** Nobody leads water to a single plot in the forest: a field needs company. */
  leaveOutTheLonely() {
    const around = [-2, -1, 0, 1, 2].flatMap(a => [-2, -1, 0, 1, 2].map(b => [a, b]));
    const lonely = [...this.plots].filter(
      ([, plot]) => around.filter(side => this.beside(plot, side)).length < COMPANY,
    );
    for (const [key] of lonely) {
      this.plots.delete(key);
    }
  }

  plotAt(land, houses, i, j) {
    const { wide, deep } = this;
    const [x, z] = this.place(i + 0.5, j + 0.5);
    const reach = Math.hypot(wide, deep) / 2;
    if (land.cover.at(x, z) !== 'f' || !hasRoom(land, houses, x, z, reach)) {
      return null;
    }
    const nears = this.nearsOf(land, i, j);
    if (nears.some(({ distance }) => distance < TRACK)) {
      return null;
    }
    const heights = [0.02, 0.5, 0.98].flatMap(a =>
      [0.02, 0.5, 0.98].map(b => land.height(...this.place(i + a, j + b))),
    );
    if (Math.max(...heights) - Math.min(...heights) > STEEPEST * reach * 2) {
      return null;
    }
    const floor = heights.reduce((sum, height) => sum + height, 0) / heights.length;
    if (nears.some(near => near.distance < 25 && Math.abs(near.height - floor) > BANKED)) {
      return null;
    }
    const random = seeded(hash(i, j, land.seed + 907));
    const [across, along] = this.together;
    const row = Math.floor(j / along);
    const block = hash(Math.floor((i + (row % 2) * 2) / across), row, land.seed + 911) / 4294967296;
    const stage = this.stageOf(random() < FOLLOWS ? block : random());
    return { i, j, x, z, heading: this.angle, wide, deep, floor, stage, random };
  }

  /** The nearest track to places all over a plot. Its corners alone say too little: a track can pass between them. */
  nearsOf(land, i, j) {
    const parts = side => {
      const count = Math.ceil(side / APART);
      return Array.from({ length: count + 1 }, (_, n) => n / count);
    };
    return parts(this.wide).flatMap(a =>
      parts(this.deep).map(b => land.nearest(...this.place(i + a, j + b))),
    );
  }

  /** chance: from 0 to 1. */
  stageOf(chance) {
    const names = Object.entries(this.stages);
    let left = chance * names.reduce((total, [, often]) => total + often, 0);
    return (names.find(([, often]) => (left -= often) < 0) ?? names[0])[0];
  }

  /** The plot beside another one: [across, along] says on which side. */
  beside({ i, j }, [across, along]) {
    return this.plots.get(this.key(i + across, j + along));
  }

  /** The ground inside a plot. By its edge it is as low as the next plot, because its bank stands there and the soil hides the rest. */
  under(own, i, j, u, v) {
    const [a, b] = [EDGE / this.wide, EDGE / this.deep];
    const sides = [u - i < a ? -1 : i + 1 - u < a ? 1 : 0, v - j < b ? -1 : j + 1 - v < b ? 1 : 0];
    const next = [[sides[0], 0], [0, sides[1]], sides].map(
      ([m, n]) => this.plots.get(this.key(i + m, j + n))?.floor ?? own.floor,
    );
    return Math.min(own.floor, ...next);
  }

  /** The ground at a place that was so high before. Beside a plot it slopes to the level of that plot. */
  shape(x, z, height) {
    const [u, v] = this.on(x, z);
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const own = this.plots.get(this.key(i, j));
    if (own) {
      return this.under(own, i, j, u, v) - 0.04;
    }
    let shaped = height;
    for (let m = -1; m <= 1; m++) {
      for (let n = -1; n <= 1; n++) {
        const plot = this.plots.get(this.key(i + m, j + n));
        if (plot) {
          const across = Math.max(0, i + m - u, u - (i + m + 1)) * this.wide;
          const along = Math.max(0, j + n - v, v - (j + n + 1)) * this.deep;
          const lean = Math.hypot(across, along) * LEAN;
          shaped = Math.min(plot.floor + lean, Math.max(plot.floor - lean, shaped));
        }
      }
    }
    return shaped;
  }
}

function hasRoom(land, houses, x, z, reach) {
  return (
    land.isClear(x, z, 4) &&
    !land.isWet(x, z) &&
    land.level.every(p => {
      const [dx, dz] = [x - p.x, z - p.z];
      return (
        Math.abs(dx * p.ux + dz * p.uz) > p.long + reach + 6 ||
        Math.abs(dz * p.ux - dx * p.uz) > p.wide + reach + 6
      );
    }) &&
    houses.every(
      home => Math.hypot(home.x - x, home.z - z) > reach + Math.max(home.wide, home.deep) / 2,
    )
  );
}
