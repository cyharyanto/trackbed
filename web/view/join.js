// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Joins simple shapes into one, because each mesh is a separate order to the graphics card.

// @ts-check

import * as THREE from 'three';

/**
 * Joins simple shapes that share the same attributes into one.
 * @param {THREE.BufferGeometry[]} shapes
 */
export function join(shapes) {
  const parts = shapes.map(shape => (shape.index ? shape.toNonIndexed() : shape));
  const result = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv', 'color']) {
    if (!parts[0].attributes[name]) {
      continue;
    }
    const width = parts[0].attributes[name].itemSize;
    const data = new Float32Array(
      parts.reduce((sum, p) => sum + p.attributes[name].array.length, 0),
    );
    let at = 0;
    for (const part of parts) {
      data.set(part.attributes[name].array, at);
      at += part.attributes[name].array.length;
    }
    result.setAttribute(name, new THREE.BufferAttribute(data, width));
  }
  return result;
}
