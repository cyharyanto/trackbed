// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Close grass.
// Grass is only worth drawing near the eye, so a patch of it moves with the camera. A place always has the same grass.

import * as THREE from 'three';
import { farOf } from '../quality.js';
import { bladeTint } from './blade-tint.js';
import { hash, layered, seeded } from '../random.js';

// How many plants a square of 5 m gets, or one of 1.25 m on a miniature railway: tall grass and flowers, and tufts of short grass.
const TALL = { full: 46, miniature: 58 };
const TUFTS = { full: 90, miniature: 84 };

// Growing takes time from the picture. It gets a share of the time that passes, and not a fixed time for each picture: a slow computer draws fewer
// pictures, and would then grow less grass for the same metres.
const SHARE = 0.18;
const LEAST = 3; // milliseconds for one picture
const MOST = 24;
const SHOWN_AFTER = 120; // milliseconds that finished grass waits at most until it is shown
const LEAD = 0.6; // seconds of travel that grass is grown ahead of where it can be seen
const FURTHEST = 0.4; // of the reach: the meshes have room for so much more

export class CloseGrass {
  /** clock: the time in milliseconds, which a test may set. */
  constructor(scene, earth, plants, quality, clock = () => performance.now()) {
    Object.assign(this, { scene, earth, plants, quality, clock });
    this.cells = new Map();
    this.velocity = [0, 0]; // metres a second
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
    const passed = this.measure(x, z);
    if (key === this.key) {
      return false;
    }
    this.key = key;
    const kinds = this.kinds();
    this.meshes ??= this.makeMeshes(kinds);
    const { wanted, missing } = this.cellsAround(cx, cz);
    // After the camera has jumped there is nothing around it yet, so that one picture may take longer.
    const { jumped } = this;
    const time = Math.min(MOST, Math.max(LEAST, passed * SHARE));
    const made = this.growSome(missing, kinds.length, all ? Infinity : jumped ? 90 : time);
    // Filling the meshes takes time too, so what is ready waits a moment for more.
    if (made < missing.length) {
      this.key = null;
      if (this.filledAt !== undefined && !jumped && this.clock() - this.filledAt < SHOWN_AFTER) {
        return true;
      }
    }
    this.filledAt = this.clock();
    for (const name of this.cells.keys()) {
      if (!wanted.has(name)) {
        this.cells.delete(name);
      }
    }
    this.fillMeshes();
    return true;
  }

  /** Notes how fast the eye moves, or that it has jumped. Returns the milliseconds since the last picture. */
  measure(x, z) {
    const now = this.clock();
    const passed = now - (this.measuredAt ?? now);
    const [fromX, fromZ] = this.at ?? [x, z];
    const away = Math.hypot(x - fromX, z - fromZ);
    this.jumped = !this.at || away > this.reach * 0.25;
    if (this.jumped) {
      this.velocity = [0, 0];
    } else if (passed > 0) {
      this.velocity = [((x - fromX) / passed) * 1000, ((z - fromZ) / passed) * 1000];
    }
    this.at = [x, z];
    this.measuredAt = now;
    return passed;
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
      this.scene.add(mesh);
      return mesh;
    });
  }

  /**
   * The names of all cells within reach, and those that have not grown yet, the most urgent first: those that the eye comes to soonest. Ahead of
   * a moving eye the reach is longer, so that grass is ready before it can be seen.
   */
  cellsAround(cx, cz) {
    const seen = Math.ceil(this.reach / this.size);
    const lead = this.velocity.map(speed => (speed * LEAD) / this.size);
    const far = Math.min(seen * FURTHEST, Math.hypot(...lead));
    const cells = seen + Math.ceil(far);
    const [ux, uz] = far > 0 ? lead.map(part => part / Math.hypot(...lead)) : [0, 0];
    const wanted = new Set();
    const missing = [];
    for (let i = -cells; i <= cells; i++) {
      for (let j = -cells; j <= cells; j++) {
        const away = Math.hypot(i, j);
        const ahead = away ? (i * ux + j * uz) / away : 0; // 1 straight ahead, -1 straight behind
        if (away > seen + 0.5 + far * Math.max(0, ahead)) {
          continue;
        }
        const name = `${cx + i},${cz + j}`;
        wanted.add(name);
        if (!this.cells.has(name)) {
          missing.push({ urgency: away * (1.5 - ahead), name, cx: cx + i, cz: cz + j });
        }
      }
    }
    missing.sort((a, b) => a.urgency - b.urgency);
    return { wanted, missing };
  }

  /** Grows cells for so many milliseconds. The outer ones come last, and are faded out anyway. Returns how many were made. */
  growSome(missing, kinds, milliseconds) {
    const until = this.clock() + milliseconds;
    let made = 0;
    for (; made < missing.length && this.clock() < until; made++) {
      const { name, cx, cz } = missing[made];
      const random = seeded(hash(cx, cz, this.earth.seed + 400));
      const cell = [...this.tallPlants(cx, cz, random), ...this.tufts(cx, cz, random)];
      this.cells.set(name, pack(cell, kinds));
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

  fillMeshes() {
    this.meshes.forEach((mesh, kind) => {
      const room = mesh.instanceMatrix.count;
      mesh.instanceColor ??= new THREE.InstancedBufferAttribute(
        new Float32Array(room * 3).fill(1),
        3,
      );
      let at = 0;
      for (const cell of this.cells.values()) {
        const part = cell[kind];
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
