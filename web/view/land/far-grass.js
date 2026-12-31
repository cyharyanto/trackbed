// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Far grass.
// Beyond the tufts stand broad clumps, in patches that never change. The further away, the fewer of a patch are drawn: the shader shrinks the last
// ones away, and what it hides is not sent. A patch starts with few clumps and is made again with more when the eye comes nearer.

import * as THREE from 'three';
import { keepStill } from '../still-scene.js';
import { farOf } from '../quality.js';
import { Pace } from './pace.js';

const TIME = { share: 0.18, least: 1.5, most: 24 }; // see pace.js
const LEAD = 5; // seconds of travel for which patches are sown in advance
const LEAP = 60; // metres

/** A patch is made in one of four thicknesses. */
const shareFor = need => [0.06, 0.15, 0.4, 1].find(share => share >= need);

export class FarGrass {
  /** clock: the time in milliseconds, which a test may set. */
  constructor(scene, earth, plants, quality, grower, clock) {
    Object.assign(this, { scene, earth, plants, quality, grower });
    this.helpers = null;
    this.asked = new Map(); // the share of each patch that the helpers are at
    this.wanted = new Set();
    this.pace = new Pace({ ...TIME, clock });
    this.patches = new Map();
    this.due = [];
  }

  setQuality(quality, grower) {
    this.quality = quality;
    this.grower = grower;
    this.asked = new Map();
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
      const wanted = (this.wanted = new Set());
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
            const order = urgency + (isLate ? 0 : far.meadow * 3);
            this.due.push({ order, i, j, name, need: soon, size, k });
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
      this.due.sort((a, b) => b.order - a.order);
    }
    while (!all && this.helpers?.hasRoom('patch') && this.due.length) {
      this.#ask(this.due.pop());
    }
    if (!all && this.helpers) {
      return;
    }
    for (
      const until = this.pace.clock() + this.pace.time;
      (this.sowing || this.due.length) && (all || this.pace.clock() < until);
    ) {
      this.sowing ??= this.sow(this.due.pop());
      if (this.sowing.next().done) {
        this.sowing = null;
      }
    }
  }

  /** Makes one patch here, a little in each picture. */
  *sow({ i, j, name, need, size, k }) {
    const share = shareFor(need);
    this.#show({ name, need, share }, yield* this.grower.patch(i, j, share, size, k));
  }

  /** Has a patch made by the helpers. */
  #ask({ i, j, name, need, size, k }) {
    const { asked } = this;
    const share = shareFor(need);
    if (asked.get(name) >= share) {
      return;
    }
    asked.set(name, share);
    this.helpers.ask('patch', i, j, share, size, k).then(
      grown => {
        asked.delete(name);
        if (asked === this.asked && this.wanted.has(name)) {
          this.#show({ name, need, share }, grown);
        }
      },
      () => asked.delete(name), // the page is told by the helpers, and makes it itself
    );
  }

  #show({ name, need, share }, { matrices, tints }) {
    const { meadow } = this.plants;
    const patch = { share, mesh: null };
    const old = this.patches.get(name);
    if (old?.mesh) {
      this.scene.remove(old.mesh);
      old.mesh.dispose();
    }
    if (matrices.length) {
      const mesh = (patch.mesh = new THREE.InstancedMesh(meadow.shape, meadow.material, 0));
      mesh.instanceMatrix = new THREE.InstancedBufferAttribute(matrices, 16);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(tints, 3);
      patch.made = mesh.count = matrices.length / 16;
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
