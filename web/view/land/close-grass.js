// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Close grass.
// Grass is only worth drawing near the eye, so a patch of it moves with the camera. A place always has the same grass.

import * as THREE from 'three';
import { keepStill } from '../still-scene.js';
import { farOf } from '../quality.js';
import { TALL, TUFTS } from './grower.js';
import { Pace } from './pace.js';

const TIME = { share: 0.18, least: 3, most: 24 }; // see pace.js
const SHOWN_AFTER = 120; // milliseconds that finished grass waits at most until it is shown
const LEAD = 2.5; // seconds of travel for which grass is grown in advance. It is kept, and drawn only when the eye is near
const LONGEST = 160; // metres of it at most

export class CloseGrass {
  /** grower: makes the grass. clock: the time in milliseconds, which a test may set. */
  constructor(scene, earth, plants, quality, grower, clock) {
    Object.assign(this, { scene, earth, plants, quality, grower });
    this.helpers = null; // workers that make it, if there are any
    this.asked = new Set(); // names of cells that they are at
    this.arrived = 0;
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

  setQuality(quality, grower) {
    this.quality = quality;
    this.grower = grower;
    this.asked = new Set();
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
    const made =
      all || !this.helpers
        ? this.growSome(missing, all ? Infinity : jumped ? 90 : time)
        : this.askSome(missing);
    // Filling the meshes takes time too, so what is ready waits a moment for more.
    if (made < missing.length) {
      this.key = null;
      const isSoon =
        this.filledAt !== undefined && !jumped && clock() - this.filledAt < SHOWN_AFTER;
      if (isSoon || (this.helpers && !this.arrived)) {
        return true;
      }
    }
    this.filledAt = clock();
    this.arrived = 0;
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
  growSome(missing, milliseconds) {
    const { clock } = this.pace;
    const until = clock() + milliseconds;
    let made = 0;
    for (; made < missing.length && clock() < until; made++) {
      const { name, cx, cz } = missing[made];
      this.cells.set(name, { cx, cz, kinds: this.grower.cell(cx, cz) });
    }
    return made;
  }

  /** Has the most urgent cells made by the helpers. They come later, so none is ready now. */
  askSome(missing) {
    const { helpers, asked } = this;
    for (const { name, cx, cz } of missing) {
      if (!helpers.hasRoom('cell')) {
        break;
      }
      if (asked.has(name)) {
        continue;
      }
      asked.add(name);
      helpers.ask('cell', cx, cz).then(
        kinds => {
          asked.delete(name);
          // After a change of quality nobody waits for it any more.
          if (asked === this.asked) {
            this.cells.set(name, { cx, cz, kinds });
            this.arrived++;
          }
        },
        () => asked.delete(name), // the page is told by the helpers, and makes it itself
      );
    }
    return missing.length ? -1 : 0;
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
        const n = Math.min(part.matrices.length / 16, room - at);
        mesh.instanceMatrix.array.set(part.matrices.subarray(0, n * 16), at * 16);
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
