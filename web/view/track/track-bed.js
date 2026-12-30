// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// What the rails lie on: ballast, and sleepers of wood that are all a little unlike.

import * as THREE from 'three';
import { seeded } from '../random.js';
import { frameAt, pointAt, sweep } from './path.js';

export class TrackBed {
  constructor(size, materials) {
    this.size = size;
    this.materials = materials;
  }

  /** Lays ballast and sleepers along a path into a group. */
  lay(group, path, seed) {
    const { half, railHeight: h, top, sleeper, k, small } = this.size;
    const base = top - h;
    const crest = sleeper.length / 2 + 0.26 * k;
    const bed = base - sleeper.height * 0.22;
    const floor = top - 0.7 * k;
    const profile = [
      [-crest - 0.85 * k, floor],
      [-crest - 0.1 * k, bed - 0.05 * k],
      [-crest, bed],
      [-half * 0.55, bed - 0.018 * k],
      [half * 0.55, bed - 0.018 * k],
      [crest, bed],
      [crest + 0.1 * k, bed - 0.05 * k],
      [crest + 0.85 * k, floor],
    ];
    const ballast = new THREE.Mesh(
      sweep(path, profile, small ? 0.55 : 1.7),
      this.materials.ballast,
    );
    ballast.receiveShadow = true;
    group.add(ballast);
    const from = path[0].s;
    const to = path.at(-1).s;
    const count = Math.max(1, Math.round((to - from) / sleeper.every));
    const mesh = new THREE.InstancedMesh(
      (this.sleeper ??= sleeperShape(this.size)),
      this.materials.sleeper,
      count,
    );
    const random = seeded(seed + 1);
    const tint = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const p = pointAt(path, from + ((i + 0.5) * (to - from)) / count);
      const matrix = frameAt(path, p, (random() - 0.5) * 0.03, (random() - 0.5) * 0.02 * k);
      mesh.setMatrixAt(i, matrix.setPosition(p.x, p.y + base - sleeper.height / 2, p.z));
      mesh.setColorAt(i, tint.setHSL(0.07, 0.08 + random() * 0.12, 0.5 + random() * 0.4));
    }
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
}

function sleeperShape({ small, sleeper }) {
  const { length, width, height } = sleeper;
  const shape = new THREE.BoxGeometry(length, height, width);
  const uv = shape.attributes.uv;
  const n = shape.attributes.normal;
  const p = shape.attributes.position;
  const t = small ? 0.5 : 1.6;
  // Show the timber's grain along the sleeper, one plank wide.
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(
      i,
      Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) / t : p.getX(i) / t,
      (Math.abs(n.getY(i)) > 0.5 ? p.getZ(i) : p.getY(i)) / t,
    );
  }
  return shape;
}
