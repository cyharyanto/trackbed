// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Draws the plants around the eye in full detail. Beyond them the squares show their far shapes.

import * as THREE from 'three';
import { keepStill } from '../still-scene.js';
import { farOf } from '../quality.js';
import { barkOf } from './plant-mesh.js';

const WHITE = new THREE.Color(1, 1, 1);

export class NearPlants {
  constructor(land) {
    this.land = land;
    this.pools = new Map();
    this.filledAt = null; // where the eye was when they were filled last
  }

  // Full plants are drawn only around the eye, from one mesh for each shape that is filled again as the eye moves.
  // The shaders hide what lies beyond the range, so nothing is seen to appear when a mesh is filled.
  fill(x, z) {
    const reach = { ...farOf(this.land.quality, this.land.small), step: this.land.small ? 3 : 9 };
    const most = Math.max(reach.tree, reach.bush) + reach.step;
    const lists = new Map();
    this.filledAt = [x, z];
    for (const group of this.land.squares.values()) {
      const [cx, cz] = group.userData.at;
      const dx = Math.max(cx * this.land.square - x, 0, x - (cx + 1) * this.land.square);
      const dz = Math.max(cz * this.land.square - z, 0, z - (cz + 1) * this.land.square);
      if (dx * dx + dz * dz > most ** 2) {
        continue;
      }
      for (const { shape, material, far, thin, places, isBark } of group.userData.plants) {
        for (const [form, look, from, to] of [
          [shape, material, 0, far ? reach.tree : reach.low],
          ...(thin ? [[thin.shape, thin.material, reach.low * 0.65, reach.bush]] : []),
        ]) {
          const least = Math.max(0, from - reach.step) ** 2;
          const range = (to + reach.step) ** 2;
          let list = lists.get(form);
          if (!list) {
            lists.set(form, (list = { material: look, thin: !!from, places: [], isBark }));
          }
          for (const place of places) {
            const e = place.matrix.elements;
            const d = (e[12] - x) ** 2 + (e[14] - z) ** 2;
            if (d < range && d >= least) {
              list.places.push(place);
            }
          }
        }
      }
    }
    for (const [shape, { material, places, thin, isBark }] of lists) {
      let mesh = this.pools.get(shape);
      if (!mesh || mesh.instanceMatrix.count < places.length) {
        if (mesh) {
          this.land.scene.remove(mesh);
          mesh.dispose();
        }
        mesh = new THREE.InstancedMesh(shape, material, Math.ceil(places.length * 1.4) + 8);
        mesh.frustumCulled = false;
        mesh.castShadow = !thin;
        mesh.receiveShadow = true;
        mesh.setColorAt(0, new THREE.Color(1, 1, 1));
        this.pools.set(shape, mesh);
        this.land.scene.add(keepStill(mesh));
      }
      mesh.count = places.length;
      places.forEach(({ matrix, tint }, i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, isBark ? barkOf(matrix) : (tint ?? WHITE));
      });
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
    }
    for (const [shape, mesh] of this.pools) {
      if (!lists.has(shape)) {
        mesh.count = 0;
      }
    }
  }
}
