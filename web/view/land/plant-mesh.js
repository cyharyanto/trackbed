// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// One thing to draw for many plants of a kind.

import * as THREE from 'three';

/** plants: a kind of plant with its places in a square, from Planting. Its near shape is drawn unless another is given. */
export function plantMesh(plants, shape = plants.shape, material = plants.material) {
  const { places, name } = plants;
  const mesh = new THREE.InstancedMesh(shape, material, places.length);
  places.forEach(({ matrix, tint }, i) => {
    mesh.setMatrixAt(i, matrix);
    if (tint) {
      mesh.setColorAt(i, tint);
    }
  });
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  mesh.name = name;
  return mesh;
}
