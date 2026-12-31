// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Sheets of roofing iron, and struts between two places.

import * as THREE from 'three';

/** A flat sheet of iron between corners, given around its edge from the lower left. Its ridges run up the slope. */
export function sheet(corners, tile = 1.6) {
  const [a, b] = corners;
  const along = new THREE.Vector3().subVectors(b, a).normalize();
  const normal = new THREE.Vector3()
    .crossVectors(along, new THREE.Vector3().subVectors(corners[2], a))
    .normalize();
  const up = new THREE.Vector3().crossVectors(normal, along);
  const position = [];
  const uv = [];
  for (let i = 1; i < corners.length - 1; i++) {
    for (const p of [a, corners[i], corners[i + 1]]) {
      const from = new THREE.Vector3().subVectors(p, a);
      position.push(p.x, p.y, p.z);
      uv.push(from.dot(along) / tile, from.dot(up) / tile);
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  shape.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  shape.computeVertexNormals();
  return shape;
}

export const at = (x, y, z) => new THREE.Vector3(x, y, z);

/** Four slopes that rise from a rectangle to a smaller one, or to a ridge. Each is [half width, height, half depth]. */
export function hippedRoof(add, material, [w, y, d], [W, Y, D]) {
  const low = [at(-w, y, d), at(w, y, d), at(w, y, -d), at(-w, y, -d)];
  const high = [at(-W, Y, D), at(W, Y, D), at(W, Y, -D), at(-W, Y, -D)];
  for (let i = 0; i < 4; i++) {
    const n = (i + 1) % 4;
    const top = high[n].distanceTo(high[i]) < 0.01 ? [high[i]] : [high[n], high[i]];
    add(material, sheet([low[i], low[n], ...top]));
  }
}

/** A thin round bar from one place to another. */
export function strut(from, to, radius) {
  const along = new THREE.Vector3().subVectors(to, from);
  return new THREE.CylinderGeometry(radius, radius, along.length(), 6)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(at(0, 1, 0), along.normalize()))
    .translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
}
