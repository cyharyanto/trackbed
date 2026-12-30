// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Rails: their cross-section, swept along the track.

import * as THREE from 'three';
import { sweep } from './path.js';

export class Rails {
  constructor(size, materials) {
    this.size = size;
    /** For the sides, and for the worn top. */
    this.materials = [materials.rail.clone(), materials.railTop.clone()];
  }

  /** Lays one rail along a path into a group, `side` metres to the right of the middle. shift moves it sideways by distance. */
  lay(group, path, side, shift) {
    const { left, right, crown } = this.#profiles(side);
    return [
      [left, 0],
      [right, 0],
      [crown, 1],
    ].map(([profile, kind]) => {
      const mesh = new THREE.Mesh(sweep(path, profile, 0.6, shift), this.materials[kind]);
      mesh.receiveShadow = true;
      mesh.castShadow = kind === 0 && !this.size.small;
      group.add(mesh);
      return mesh;
    });
  }

  // Flat-bottomed rail: foot, web and head, with the worn top as a piece of its own.
  #profiles(side) {
    const { railHeight: h, top, k } = this.size;
    const w = 0.035 * k;
    const foot = 0.07 * k;
    const base = top - h;
    const half = [
      [foot, base],
      [foot, base + 0.012 * k],
      [w * 0.35, base + h * 0.22],
      [w * 0.28, top - h * 0.3],
      [w, top - h * 0.22],
      [w, top - h * 0.05],
    ];
    return {
      left: half.map(([x, y]) => [side - x, y]),
      right: half.map(([x, y]) => [side + x, y]).reverse(),
      crown: [
        [side - w, top - h * 0.05],
        [side - w * 0.55, top],
        [side + w * 0.55, top],
        [side + w, top - h * 0.05],
      ],
    };
  }
}
