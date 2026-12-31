// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Where many plants of a kind stand, as plain numbers: 16 for each matrix and 3 for each tint. Two lists of numbers can be handed from a worker to the
// page without a copy, and on to the graphics card as they are.

import { Color } from '../maths.js';

/** list: each { matrix, tint }. A plant without a tint of its own is white. */
export function packPlaces(list) {
  const matrices = new Float32Array(list.length * 16);
  const tints = new Float32Array(list.length * 3).fill(1);
  list.forEach(({ matrix, tint }, i) => {
    matrices.set(matrix.elements, i * 16);
    tint?.toArray(tints, i * 3);
  });
  return { matrices, tints };
}

export const countOf = ({ matrices }) => matrices.length / 16;

const BARK = new Color();
/** The shades of the bark of these trees, from grey-brown to cream. The tint of a tree is that of its leaves. */
export function barkOf({ matrices }) {
  const shades = new Float32Array((matrices.length / 16) * 3);
  for (let i = 0; i * 16 < matrices.length; i++) {
    const [x, z] = [matrices[i * 16 + 12], matrices[i * 16 + 14]];
    const chance = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
    BARK.setRGB(0.72, 0.68, 0.62)
      .multiplyScalar(0.75 + chance * 0.85)
      .toArray(shades, i * 3);
  }
  return shades;
}
