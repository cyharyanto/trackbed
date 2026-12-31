// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Buffer stops: bent rails, struts and a red beam with a white band.

import * as THREE from 'three';
import { gather } from '../join.js';

/** A stop wherever a track ends without another to carry on. */
export function bufferStops(paths, { half, top, k }, { steel, white }) {
  const ends = [];
  for (const path of paths) {
    ends.push(
      { p: path[0], q: path[Math.min(1, path.length - 1)] },
      { p: path.at(-1), q: path[Math.max(0, path.length - 2)] },
    );
  }
  const red = new THREE.MeshStandardMaterial({ color: '#b3261e', roughness: 0.6 });
  const high = 1.02 * k;
  const stops = [];
  for (const { p, q } of ends) {
    if (ends.some(e => e.p !== p && Math.hypot(e.p.x - p.x, e.p.z - p.z) < 0.35 * k + 0.1)) {
      continue;
    }
    const group = new THREE.Group();
    group.name = 'buffer stop';
    group.userData.closes = { x: p.x, z: p.z, long: 1.7 * k };
    group.position.set(p.x, p.y + top, p.z);
    group.rotation.y = Math.atan2(q.x - p.x, q.z - p.z); // +z looks back along the track
    const add = (material, w, h, l, x, y, z, tilt = 0) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), material);
      mesh.position.set(x, y, z);
      mesh.rotation.x = tilt;
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    };
    for (const s of [-1, 1]) {
      add(steel, 0.09 * k, high, 0.12 * k, s * (half + 0.03 * k), high / 2 - 0.05 * k, 0.55 * k);
      add(steel, 0.08 * k, 1.35 * k, 0.1 * k, s * (half + 0.03 * k), high * 0.44, 1.02 * k, -0.75);
      add(steel, 0.16 * k, 0.16 * k, 0.12 * k, s * (half + 0.03 * k), high, 0.76 * k);
    }
    add(red, (half + 0.42 * k) * 2, 0.32 * k, 0.16 * k, 0, high, 0.63 * k);
    add(white, (half + 0.42 * k) * 0.7, 0.325 * k, 0.165 * k, 0, high, 0.632 * k);
    stops.push(gather(group));
  }
  return stops;
}
