// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Works out what the land holds: one square of ground with its trees, one cell of close grass, one patch of far grass. It answers in plain numbers and
// draws nothing, so it runs as well in a worker (land-worker.js) as in the page. The same place always gives the same numbers, wherever it is asked.

import { Color } from '../maths.js';
import { hash, layered, seeded } from '../random.js';
import { bladeTint } from './blade-tint.js';
import { GroundSquares } from './ground-squares.js';
import { packPlaces } from './places.js';
import { Planting } from './planting.js';
import { shadesUnder } from './shades.js';

// How many plants a cell of 5 m gets, or one of 1.25 m on a miniature railway: tall grass and flowers, and tufts of short grass.
export const TALL = { full: 46, miniature: 58 };
export const TUFTS = { full: 90, miniature: 84 };

const TINT = new Color();

export class Grower {
  /**
   * land: an Earth. settings: how finely it is made, see settingsOf() in land.js. trees: the parts of each kind of tree by name, each with its crown,
   * and models: how many shapes there are of each small plant.
   */
  constructor(land, settings) {
    this.land = land;
    this.settings = settings;
    Object.assign(land, settings.land);
    this.ground = new GroundSquares(land);
    this.planting = new Planting(land, land.climate, settings);
  }

  perCell(plants) {
    return (this.land.small ? plants.miniature : plants.full) * this.settings.grass;
  }

  // --- squares ---

  /** One square: its ground, and its plants as [{ tree | model, k, places }], and the shade under its trees. */
  *square(cx, cz) {
    const { land } = this;
    const shape = yield* this.ground.shape(cx, cz);
    const ground = {
      position: new Float32Array(shape.position),
      normal: new Float32Array(shape.normal),
      colour: new Float32Array(shape.colour),
      index: new Uint32Array(shape.index),
    };
    yield;
    const plants = yield* this.plants(cx, cz);
    yield;
    const shade =
      this.settings.shade && shadesUnder(land, this.crowned(plants), this.settings.shade);
    return { cx, cz, ground, plants, shade: shade || null };
  }

  /** The plants of a square alone. */
  *plants(cx, cz) {
    const grown = yield* this.planting.grow(cx, cz);
    const known = new Map(); // the bark and the leaves of a tree stand in the same places
    return grown.map(({ tree, model, k, places }) => {
      if (!known.has(places)) {
        known.set(places, packPlaces(places));
      }
      return { tree, model, k, places: known.get(places) };
    });
  }

  crowned(plants) {
    return plants
      .map(({ tree, k, places }) => ({ crown: tree && this.settings.trees[tree][k].crown, places }))
      .filter(({ crown }) => crown);
  }

  // --- close grass ---

  /** The plants of one cell for each kind, in the order of CloseGrass.kinds(): { matrices, tints } or null. */
  cell(cx, cz) {
    const random = seeded(hash(cx, cz, this.land.seed + 400));
    const cell = [...this.tallPlants(cx, cz, random), ...this.tufts(cx, cz, random)];
    const { stalks, flowers, blades } = this.settings;
    return Array.from({ length: stalks + flowers + blades }, (_, kind) => {
      const mine = cell.filter(([k]) => k === kind).map(([, place]) => place);
      return mine.length ? packPlaces(mine) : null;
    });
  }

  /** How likely a plant is a tall stalk or a flower. Stock eats the stalks, and flowers come up in short grass. */
  chances(near) {
    const { paddock, verge } = this.land.climate;
    if (!paddock) {
      return { stalk: 0.06, flower: 0.012 };
    }
    return this.land.isGrazed(near)
      ? { stalk: 0, flower: paddock.flowers }
      : { stalk: verge.stalks, flower: 0.012 };
  }

  /** Tall grass and flowers of one cell, as [kind, place]. */
  tallPlants(cx, cz, random) {
    const { size, stalks, flowers } = this.settings;
    const { tall } = this.land.climate.grass;
    const count = Math.ceil(this.perCell(TALL));
    const cell = [];
    for (let n = 0; n < count; n++) {
      const px = (cx + random()) * size;
      const pz = (cz + random()) * size;
      const near = this.land.nearest(px, pz);
      const pick = random();
      if (
        near.distance < this.land.flat * (0.72 + random() * 0.6) ||
        (near.kind === 1 && near.distance < this.land.wall + 0.3) ||
        !this.land.isClear(px, pz, 0) ||
        (this.land.isWet(px, pz) && random() < 0.8)
      ) {
        continue;
      }
      const lush = 1 - this.land.dryness(px, pz, near, [-0.2, 0.45]);
      const { stalk, flower } = this.chances(near);
      const clump = layered(px / 2.4, pz / 2.4, this.land.seed + 55, 2);
      const kind =
        pick < flower && lush > 0.4
          ? stalks + Math.floor(random() * flowers)
          : pick < stalk + Math.max(0, clump) * stalk * 4
            ? Math.floor(random() * stalks)
            : -1;
      if (kind < 0) {
        continue;
      }
      const big = kind >= stalks ? 1 : (this.land.small ? 0.7 : 1.5) + random() * 0.9;
      cell.push([
        kind,
        this.land.standing(
          px,
          pz,
          near,
          big,
          random,
          new Color().setHSL(
            tall.hue[0] + lush * (tall.hue[1] - tall.hue[0]) + random() * 0.03,
            tall.saturation,
            tall.light + random() * 0.24,
          ),
          0.2,
        ),
      ]);
    }
    return cell;
  }

  /** Short grass of one cell. It grows in patches: close where the ground is lush, thin and straw-coloured where it is dry. */
  tufts(cx, cz, random) {
    const { size, stalks, flowers, blades } = this.settings;
    const first = stalks + flowers;
    const { wilting } = this.land.climate.grass;
    const count = Math.ceil(this.perCell(TUFTS));
    const cell = [];
    for (let n = 0; blades && n < count; n++) {
      const px = (cx + random()) * size;
      const pz = (cz + random()) * size;
      const near = this.land.nearest(px, pz);
      const arid = this.land.dryness(px, pz, near);
      const { thick, height, wilts } = this.land.growth(near);
      const patch = layered(px / 3.1, pz / 3.1, this.land.seed + 57, 3) * 0.5 + 0.5;
      if (
        random() > 1.15 + thick - arid * 0.45 - (1 - patch) * 0.75 ||
        near.distance < this.land.flat * (0.8 + random() * 0.5) ||
        !this.land.isClear(px, pz, 0) ||
        this.land.isWet(px, pz)
      ) {
        continue;
      }
      const dry = Math.min(1, arid * 0.8 + random() * 0.35 * wilting * wilts);
      cell.push([
        first + Math.floor(random() * blades),
        this.land.standing(
          px,
          pz,
          near,
          this.land.small
            ? 0.3 + patch * 0.3 + random() * 0.2
            : (1.35 + patch * 0.6 + random() * 0.4) * height,
          random,
          new Color().setHSL(...bladeTint(this.land.climate.grass, dry, random())),
          0.12,
        ),
      ]);
    }
    return cell;
  }

  // --- far grass ---

  /** The clumps of one patch, share of the most that it may have. size: metres of its side. k: how large things are on this railway. */
  *patch(i, j, share, size, k) {
    const { land } = this;
    const random = seeded(hash(i, j, land.seed + 700));
    const matrices = [];
    const tints = [];
    const { wilting } = land.climate.grass;
    for (let n = 0; n < this.settings.clumps * share; n++) {
      if (n % 100 === 99) {
        yield;
      }
      const px = (i + random()) * size;
      const pz = (j + random()) * size;
      const turn = random() * 6.283;
      const scale = k * (0.75 + random() * 0.6);
      const dice = random();
      const shade = random();
      const near = land.nearest(px, pz);
      const arid = land.dryness(px, pz, near);
      const { thick, height, wilts } = land.growth(near);
      const patch = layered(px / 9 / k, pz / 9 / k, land.seed + 57, 3) * 0.5 + 0.5;
      if (
        dice > 1.15 + thick - arid * 0.45 - (1 - patch) * 0.75 ||
        near.distance < land.flat * 1.3 + k ||
        !land.isClear(px, pz, k) ||
        land.isWet(px, pz)
      ) {
        continue;
      }
      const dry = Math.min(1, arid * 0.8 + shade * 0.35 * wilting * wilts);
      const c = Math.cos(turn) * scale;
      const s = Math.sin(turn) * scale;
      matrices.push(
        c,
        0,
        -s,
        0,
        0,
        scale * (0.8 + patch * 0.5) * height,
        0,
        0,
        s,
        0,
        c,
        0,
        px,
        land.height(px, pz, near) - 0.04 * k,
        pz,
        1,
      );
      TINT.setHSL(...bladeTint(land.climate.grass, dry, shade));
      tints.push(TINT.r, TINT.g, TINT.b);
    }
    return { matrices: new Float32Array(matrices), tints: new Float32Array(tints) };
  }
}
