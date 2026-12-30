// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Far grass.
// Beyond the tufts stand broad clumps, in patches that never change. The further away, the fewer of a patch are drawn: the shader shrinks the last
// ones away, and what it hides is not sent. A patch starts with few clumps and is made again with more when the eye comes nearer.

import * as THREE from 'three';
import { farOf } from '../quality.js';
import { bladeTint } from './blade-tint.js';
import { hash, layered, seeded, step } from '../random.js';

const TINT = new THREE.Color();

export class FarGrass {
  constructor(scene, earth, plants, quality) {
    Object.assign(this, { scene, earth, plants, quality });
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
    if (!this.at || all || Math.hypot(x - this.at[0], z - this.at[1]) > size / 12) {
      this.at = [x, z];
      const wanted = new Set();
      const cells = Math.ceil(far.meadow / size);
      const cx = Math.floor(x / size);
      const cz = Math.floor(z / size);
      this.due = [];
      for (let i = cx - cells; i <= cx + cells; i++) {
        for (let j = cz - cells; j <= cz + cells; j++) {
          const away = Math.hypot(
            Math.max(i * size - x, 0, x - (i + 1) * size),
            Math.max(j * size - z, 0, z - (j + 1) * size),
          );
          if (away > far.meadow) {
            continue;
          }
          const name = `${i},${j}`;
          const need = Math.min(1, (far.dense / Math.max(away, 0.01)) ** 1.4);
          const patch = this.patches.get(name);
          wanted.add(name);
          if (patch) {
            this.thin(patch, need);
          }
          if (!patch || patch.share < need) {
            this.due.push([away, i, j, name, need]);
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
      const until = performance.now() + 1.5;
      (this.sowing || this.due.length) && (all || performance.now() < until);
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
      const arid =
        this.earth.climate.ground.drought *
        step(-0.3, 0.42, layered(px / 120, pz / 120, this.earth.seed + 31, 4));
      const patch = layered(px / 9 / k, pz / 9 / k, this.earth.seed + 57, 3) * 0.5 + 0.5;
      if (
        dice > 1.15 - arid * 0.45 - (1 - patch) * 0.75 ||
        near.distance < this.earth.flat * 1.3 + k ||
        !this.earth.isClear(px, pz, k) ||
        this.earth.isWet(px, pz)
      ) {
        continue;
      }
      const dry = Math.min(1, arid * 0.8 + shade * 0.35 * wilting);
      const c = Math.cos(turn) * scale;
      const s = Math.sin(turn) * scale;
      places.push(
        c,
        0,
        -s,
        0,
        0,
        scale * (0.8 + patch * 0.5),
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
      mesh.matrixAutoUpdate = false;
      this.thin(patch, need);
      this.scene.add(mesh);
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
