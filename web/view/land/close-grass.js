// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Close grass.
// Grass is only worth drawing near the eye, so a patch of it moves with the camera. A place always has the same grass.

import * as THREE from 'three';
import { keepStill } from '../still-scene.js';
import { farOf } from '../quality.js';
import { bladeTint } from './blade-tint.js';
import { hash, layered, seeded } from '../random.js';
import { Pace } from './pace.js';

// How many plants a square of 5 m gets, or one of 1.25 m on a miniature railway: tall grass and flowers, and tufts of short grass.
const TALL = { full: 46, miniature: 58 };
const TUFTS = { full: 90, miniature: 84 };

const TIME = { share: 0.18, least: 3, most: 24 }; // see pace.js
const SHOWN_AFTER = 120; // milliseconds that finished grass waits at most until it is shown
const LEAD = 2.5; // seconds of travel for which grass is grown in advance. It is kept, and drawn only when the eye is near
const LONGEST = 160; // metres of it at most

export class CloseGrass {
  /** clock: the time in milliseconds, which a test may set. */
  constructor(scene, earth, plants, quality, clock) {
    Object.assign(this, { scene, earth, plants, quality });
    this.pace = new Pace({ ...TIME, clock });
    this.cells = new Map();
  }

  get size() {
    return this.earth.small ? 1.25 : 5;
  }

  perCell(plants) {
    return (this.earth.small ? plants.miniature : plants.full) * this.quality.grass;
  }

  get reach() {
    return farOf(this.quality, this.earth.small).grass;
  }

  setQuality(quality) {
    this.quality = quality;
    this.cells.clear();
    this.key = null;
    for (const mesh of this.meshes ?? []) {
      this.scene.remove(mesh);
      mesh.dispose();
    }
    this.meshes = null;
  }

  /** Brings the grass to where the eye is. Returns whether anything was drawn anew. */
  follow(x, z, all = false) {
    const cx = Math.floor(x / this.size);
    const cz = Math.floor(z / this.size);
    const key = `${cx},${cz}`;
    this.pace.move(x, z, this.reach * 0.25);
    if (key === this.key) {
      return false;
    }
    this.key = key;
    const kinds = this.kinds();
    this.meshes ??= this.makeMeshes(kinds);
    const { wanted, missing } = this.cellsAround(cx, cz);
    // After the camera has jumped there is nothing around it yet, so that one picture may take longer.
    const { jumped, time, clock } = this.pace;
    const made = this.growSome(missing, kinds.length, all ? Infinity : jumped ? 90 : time);
    // Filling the meshes takes time too, so what is ready waits a moment for more.
    if (made < missing.length) {
      this.key = null;
      if (this.filledAt !== undefined && !jumped && clock() - this.filledAt < SHOWN_AFTER) {
        return true;
      }
    }
    this.filledAt = clock();
    // What was wanted a moment ago is often wanted again, as in a curve. So only cells well out of the way are given up.
    const kept = (this.reach / this.size + 3) ** 2;
    for (const [name, cell] of this.cells) {
      const isAhead = this.pace.isAhead(cell.cx - cx, cell.cz - cz);
      if (!isAhead && !wanted.has(name) && (cell.cx - cx) ** 2 + (cell.cz - cz) ** 2 > kept) {
        this.cells.delete(name);
      }
    }
    this.fillMeshes(cx, cz);
    return true;
  }

  /** Every shape that can grow here, in the order of the meshes: tall grass, flowers, tufts. */
  kinds() {
    const { tufts, tallgrass, dandelion } = this.plants;
    return [
      ...tallgrass.shapes.map(shape => ({ shape, material: tallgrass.material, casts: true })),
      ...dandelion.shapes.map(shape => ({ shape, material: dandelion.material })),
      ...(tufts?.shapes ?? []).map(shape => ({ shape, material: tufts.material, tuft: true })),
    ];
  }

  makeMeshes(kinds) {
    const cells = (Math.PI * (this.reach + this.size * 1.5) ** 2) / this.size ** 2;
    const roomForTall = Math.ceil(this.perCell(TALL) * cells * 0.12) + 40;
    const roomForTufts = Math.ceil(this.perCell(TUFTS) * cells * 0.4);
    return kinds.map(({ shape, material, casts = false, tuft }) => {
      const mesh = new THREE.InstancedMesh(shape, material, tuft ? roomForTufts : roomForTall);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      mesh.castShadow = casts;
      this.scene.add(keepStill(mesh));
      return mesh;
    });
  }

  /**
   * The names of all cells to have, and those that have not grown yet, the most urgent first. To have are those within reach of the eye, and of
   * every place that it comes to in the next seconds: a disc that is pulled out ahead.
   */
  cellsAround(cx, cz) {
    const seen = this.reach / this.size + 0.5;
    const { speed, velocity } = this.pace;
    const lead = Math.min(speed * LEAD, LONGEST) / this.size;
    const [ux, uz] = speed > 0 ? velocity.map(part => part / speed) : [0, 0];
    const cells = Math.ceil(seen + lead);
    const wanted = new Set();
    const missing = [];
    for (let i = -cells; i <= cells; i++) {
      for (let j = -cells; j <= cells; j++) {
        const along = i * ux + j * uz;
        const onWay = Math.min(lead, Math.max(0, along));
        if (Math.hypot(i - ux * onWay, j - uz * onWay) > seen) {
          continue;
        }
        const name = `${cx + i},${cz + j}`;
        wanted.add(name);
        if (!this.cells.has(name)) {
          missing.push({ urgency: this.pace.urgency(i, j), name, cx: cx + i, cz: cz + j });
        }
      }
    }
    missing.sort((a, b) => a.urgency - b.urgency);
    return { wanted, missing };
  }

  /** Grows cells for so many milliseconds. The outer ones come last, and are faded out anyway. Returns how many were made. */
  growSome(missing, kinds, milliseconds) {
    const { clock } = this.pace;
    const until = clock() + milliseconds;
    let made = 0;
    for (; made < missing.length && clock() < until; made++) {
      const { name, cx, cz } = missing[made];
      const random = seeded(hash(cx, cz, this.earth.seed + 400));
      const cell = [...this.tallPlants(cx, cz, random), ...this.tufts(cx, cz, random)];
      this.cells.set(name, { cx, cz, kinds: pack(cell, kinds) });
    }
    return made;
  }

  /** How likely a plant is a tall stalk or a flower. Stock eats the stalks, and flowers come up in short grass. */
  chances(near) {
    const { paddock, verge } = this.earth.climate;
    if (!paddock) {
      return { stalk: 0.06, flower: 0.012 };
    }
    return this.earth.isGrazed(near)
      ? { stalk: 0, flower: paddock.flowers }
      : { stalk: verge.stalks, flower: 0.012 };
  }

  /** Tall grass and flowers of one cell, as [kind, place]. */
  tallPlants(cx, cz, random) {
    const { size } = this;
    const stalks = this.plants.tallgrass.shapes.length;
    const flowers = this.plants.dandelion.shapes.length;
    const { tall } = this.earth.climate.grass;
    const count = Math.ceil(this.perCell(TALL));
    const cell = [];
    for (let n = 0; n < count; n++) {
      const px = (cx + random()) * size;
      const pz = (cz + random()) * size;
      const near = this.earth.nearest(px, pz);
      const pick = random();
      if (
        near.distance < this.earth.flat * (0.72 + random() * 0.6) ||
        (near.kind === 1 && near.distance < this.earth.wall + 0.3) ||
        !this.earth.isClear(px, pz, 0) ||
        (this.earth.isWet(px, pz) && random() < 0.8)
      ) {
        continue;
      }
      const lush = 1 - this.earth.dryness(px, pz, near, [-0.2, 0.45]);
      const { stalk, flower } = this.chances(near);
      const clump = layered(px / 2.4, pz / 2.4, this.earth.seed + 55, 2);
      const kind =
        pick < flower && lush > 0.4
          ? stalks + Math.floor(random() * flowers)
          : pick < stalk + Math.max(0, clump) * stalk * 4
            ? Math.floor(random() * stalks)
            : -1;
      if (kind < 0) {
        continue;
      }
      const big = kind >= stalks ? 1 : (this.earth.small ? 0.7 : 1.5) + random() * 0.9;
      cell.push([
        kind,
        this.earth.standing(
          px,
          pz,
          near,
          big,
          random,
          new THREE.Color().setHSL(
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
    const { size } = this;
    const first = this.plants.tallgrass.shapes.length + this.plants.dandelion.shapes.length;
    const blades = this.plants.tufts?.shapes.length ?? 0;
    const { wilting } = this.earth.climate.grass;
    const count = Math.ceil(this.perCell(TUFTS));
    const cell = [];
    for (let n = 0; blades && n < count; n++) {
      const px = (cx + random()) * size;
      const pz = (cz + random()) * size;
      const near = this.earth.nearest(px, pz);
      const arid = this.earth.dryness(px, pz, near);
      const { thick, height, wilts } = this.earth.growth(near);
      const patch = layered(px / 3.1, pz / 3.1, this.earth.seed + 57, 3) * 0.5 + 0.5;
      if (
        random() > 1.15 + thick - arid * 0.45 - (1 - patch) * 0.75 ||
        near.distance < this.earth.flat * (0.8 + random() * 0.5) ||
        !this.earth.isClear(px, pz, 0) ||
        this.earth.isWet(px, pz)
      ) {
        continue;
      }
      const dry = Math.min(1, arid * 0.8 + random() * 0.35 * wilting * wilts);
      cell.push([
        first + Math.floor(random() * blades),
        this.earth.standing(
          px,
          pz,
          near,
          this.earth.small
            ? 0.3 + patch * 0.3 + random() * 0.2
            : (1.35 + patch * 0.6 + random() * 0.4) * height,
          random,
          new THREE.Color().setHSL(...bladeTint(this.earth.climate.grass, dry, random())),
          0.12,
        ),
      ]);
    }
    return cell;
  }

  /** Hands the grass around the eye to the graphics card. What has grown further ahead waits. */
  fillMeshes(cx, cz) {
    const drawn = (this.reach / this.size + 1.5) ** 2;
    const near = [...this.cells.values()].filter(
      cell => (cell.cx - cx) ** 2 + (cell.cz - cz) ** 2 <= drawn,
    );
    this.meshes.forEach((mesh, kind) => {
      const room = mesh.instanceMatrix.count;
      mesh.instanceColor ??= new THREE.InstancedBufferAttribute(
        new Float32Array(room * 3).fill(1),
        3,
      );
      let at = 0;
      for (const cell of near) {
        const part = cell.kinds[kind];
        if (!part || at === room) {
          continue;
        }
        const n = Math.min(part.places.length / 16, room - at);
        mesh.instanceMatrix.array.set(part.places.subarray(0, n * 16), at * 16);
        mesh.instanceColor.array.set(part.tints.subarray(0, n * 3), at * 3);
        at += n;
      }
      mesh.count = at;
      for (const attribute of [mesh.instanceMatrix, mesh.instanceColor]) {
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0, at * attribute.itemSize);
        attribute.needsUpdate = true;
      }
    });
  }
}

/** The plants of a cell for each kind, as plain numbers, so that filling the meshes is only copying. */
function pack(cell, kinds) {
  return Array.from({ length: kinds }, (_, kind) => {
    const mine = cell.filter(([k]) => k === kind);
    const places = new Float32Array(mine.length * 16);
    const tints = new Float32Array(mine.length * 3);
    mine.forEach(([, { matrix, tint }], n) => {
      places.set(matrix.elements, n * 16);
      tint.toArray(tints, n * 3);
    });
    return mine.length ? { places, tints } : null;
  });
}
