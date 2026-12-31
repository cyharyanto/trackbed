// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Far grass.
// Beyond the tufts stand broad clumps, in patches that never change. The further away, the fewer of a patch are drawn: the shader shrinks the last
// ones away, and what it hides is not sent. A patch starts with few clumps and is made again with more when the eye comes nearer.

import * as THREE from 'three';
import { keepStill } from '../still-scene.js';
import { farOf } from '../quality.js';
import { bladeTint } from './blade-tint.js';
import { hash, layered, seeded } from '../random.js';
import { Pace } from './pace.js';

const TIME = { share: 0.18, least: 1.5, most: 24 }; // see pace.js
const LEAD = 5; // seconds of travel for which patches are sown in advance
const LEAP = 60; // metres

const TINT = new THREE.Color();

export class FarGrass {
  /** clock: the time in milliseconds, which a test may set. */
  constructor(scene, earth, plants, quality, clock) {
    Object.assign(this, { scene, earth, plants, quality });
    this.pace = new Pace({ ...TIME, clock });
    this.patches = new Map();
    this.due = [];
  }

  setQuality(quality) {
    this.quality = quality;
    this.at = null;
    this.sowing = null;
    for (const { mesh } of this.patches.values()) {
      if (mesh) {
        this.scene.remove(mesh);
        mesh.dispose();
      }
    }
    this.patches.clear();
  }

  follow(x, z, all = false) {
    const { meadow } = this.plants;
    const far = farOf(this.quality, this.earth.small);
    const k = this.earth.small ? 0.27 : 1;
    const size = 96 * k;
    if (!meadow) {
      return;
    }
    this.pace.move(x, z, LEAP);
    const [soonX, soonZ] = this.pace.velocity.map((part, n) => [x, z][n] + part * LEAD);
    if (!this.at || all || Math.hypot(x - this.at[0], z - this.at[1]) > size / 12) {
      this.at = [x, z];
      const wanted = new Set();
      const cells = Math.ceil(far.meadow / size);
      const cx = Math.floor(x / size);
      const cz = Math.floor(z / size);
      this.due = [];
      for (let i = cx - cells; i <= cx + cells; i++) {
        for (let j = cz - cells; j <= cz + cells; j++) {
          const awayFrom = (px, pz) =>
            Math.hypot(
              Math.max(i * size - px, 0, px - (i + 1) * size),
              Math.max(j * size - pz, 0, pz - (j + 1) * size),
            );
          const away = awayFrom(x, z);
          if (away > far.meadow) {
            continue;
          }
          const name = `${i},${j}`;
          const needAt = metres => Math.min(1, (far.dense / Math.max(metres, 0.01)) ** 1.4);
          const need = needAt(away);
          const soon = Math.max(need, needAt(awayFrom(soonX, soonZ)));
          const patch = this.patches.get(name);
          wanted.add(name);
          if (patch) {
            this.thin(patch, need);
          }
          if (!patch || patch.share < soon) {
            const urgency = this.pace.urgency((i + 0.5) * size - x, (j + 0.5) * size - z);
            // What is missing now comes before what will be missing soon.
            const isLate = !patch || patch.share < need;
            this.due.push([urgency + (isLate ? 0 : far.meadow * 3), i, j, name, soon]);
          }
        }
      }
      for (const [name, { mesh }] of this.patches) {
        if (!wanted.has(name)) {
          if (mesh) {
            this.scene.remove(mesh);
            mesh.dispose();
          }
          this.patches.delete(name);
        }
      }
      this.due.sort((a, b) => b[0] - a[0]);
    }
    for (
      const until = this.pace.clock() + this.pace.time;
      (this.sowing || this.due.length) && (all || this.pace.clock() < until);
    ) {
      this.sowing ??= this.sow(...this.due.pop().slice(1), size, k);
      if (this.sowing.next().done) {
        this.sowing = null;
      }
    }
  }

  *sow(i, j, name, need, size, k) {
    const { meadow } = this.plants;
    const share = [0.06, 0.15, 0.4, 1].find(s => s >= need);
    const random = seeded(hash(i, j, this.earth.seed + 700));
    const places = [];
    const tints = [];
    const { wilting } = this.earth.climate.grass;
    for (let n = 0; n < meadow.count * share; n++) {
      if (n % 100 === 99) {
        yield;
      }
      const px = (i + random()) * size;
      const pz = (j + random()) * size;
      const turn = random() * 6.283;
      const scale = k * (0.75 + random() * 0.6);
      const dice = random();
      const shade = random();
      const near = this.earth.nearest(px, pz);
      const arid = this.earth.dryness(px, pz, near);
      const { thick, height, wilts } = this.earth.growth(near);
      const patch = layered(px / 9 / k, pz / 9 / k, this.earth.seed + 57, 3) * 0.5 + 0.5;
      if (
        dice > 1.15 + thick - arid * 0.45 - (1 - patch) * 0.75 ||
        near.distance < this.earth.flat * 1.3 + k ||
        !this.earth.isClear(px, pz, k) ||
        this.earth.isWet(px, pz)
      ) {
        continue;
      }
      const dry = Math.min(1, arid * 0.8 + shade * 0.35 * wilting * wilts);
      const c = Math.cos(turn) * scale;
      const s = Math.sin(turn) * scale;
      places.push(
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
        this.earth.height(px, pz, near) - 0.04 * k,
        pz,
        1,
      );
      TINT.setHSL(...bladeTint(this.earth.climate.grass, dry, shade));
      tints.push(TINT.r, TINT.g, TINT.b);
    }
    const patch = { share, mesh: null };
    const old = this.patches.get(name);
    if (old?.mesh) {
      this.scene.remove(old.mesh);
      old.mesh.dispose();
    }
    if (places.length) {
      const mesh = (patch.mesh = new THREE.InstancedMesh(meadow.shape, meadow.material, 0));
      mesh.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(places), 16);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(tints), 3);
      patch.made = mesh.count = places.length / 16;
      mesh.computeBoundingSphere();
      mesh.receiveShadow = true;
      mesh.name = 'far grass';
      this.thin(patch, need);
      this.scene.add(keepStill(mesh));
    }
    this.patches.set(name, patch);
  }

  /** Shows only the share of a patch that is needed so far away. */
  thin({ mesh, made }, need) {
    if (mesh) {
      mesh.count = Math.min(made, Math.ceil(this.plants.meadow.count * need));
      mesh.visible = mesh.count > 0;
    }
  }
}
