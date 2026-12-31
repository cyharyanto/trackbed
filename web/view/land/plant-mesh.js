// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// One thing to draw for many plants of a kind.

import * as THREE from 'three';
import { barkOf, countOf } from './places.js';

/** plants: a kind of plant with its places in a square, see dress() in land.js. Its near shape is drawn unless another is given. */
export function plantMesh(plants, shape = plants.shape, material = plants.material) {
  const { places, name, isBark } = plants;
  const mesh = new THREE.InstancedMesh(shape, material, 0);
  mesh.instanceMatrix = new THREE.InstancedBufferAttribute(places.matrices, 16);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(
    isBark ? barkOf(places) : places.tints,
    3,
  );
  mesh.count = countOf(places);
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  mesh.name = name;
  return mesh;
}
