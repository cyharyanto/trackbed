// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// One thing to draw for many plants of a kind.

import * as THREE from 'three';

const BARK = new THREE.Color();
/** The shade of one tree's bark, from grey-brown to cream. The tint of a tree is that of its leaves. */
export function barkOf({ elements }) {
  const chance =
    Math.abs(Math.sin(elements[12] * 12.9898 + elements[14] * 78.233) * 43758.5453) % 1;
  return BARK.setRGB(0.72, 0.68, 0.62).multiplyScalar(0.75 + chance * 0.85);
}

/** plants: a kind of plant with its places in a square, from Planting. Its near shape is drawn unless another is given. */
export function plantMesh(plants, shape = plants.shape, material = plants.material) {
  const { places, name, isBark } = plants;
  const mesh = new THREE.InstancedMesh(shape, material, places.length);
  places.forEach(({ matrix, tint }, i) => {
    mesh.setMatrixAt(i, matrix);
    if (tint) {
      mesh.setColorAt(i, isBark ? barkOf(matrix) : tint);
    }
  });
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  mesh.name = name;
  return mesh;
}
