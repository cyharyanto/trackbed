// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Where the shade under distant trees lies: see far-shade.js, which draws it.

import { Matrix4, Vector3 } from '../maths.js';

const LIFTED = 0.35; // metres above the ground, which is drawn coarsely out there

/**
 * One matrix for each tree, as numbers, or null without trees. plants: [{ crown, places }]. sun: away, the direction from it on the ground, and stretch,
 * how much longer a shadow is than its tree is high.
 */
export function shadesUnder(land, plants, { away: [ax, az], stretch }) {
  const count = plants.reduce((sum, { places }) => sum + places.matrices.length / 16, 0);
  if (!count) {
    return null;
  }
  const shades = new Float32Array(count * 16);
  const [along, side, up] = [0, 0, 0].map(() => new Vector3());
  const place = new Matrix4();
  let n = 0;
  for (const { crown, places } of plants) {
    for (let i = 0; i < places.matrices.length; i += 16) {
      const e = places.matrices.subarray(i, i + 16);
      const size = Math.hypot(e[4], e[5], e[6]);
      const reach = crown.reach * size;
      const far = crown.high * size * stretch;
      const [x, z] = [e[12] + ax * far, e[14] + az * far];
      const ground = land.height(x, z);
      // It lies on the slope: one side runs away from the sun, the other across.
      along.set(ax * reach, land.height(x + ax * reach, z + az * reach) - ground, az * reach);
      side.set(-az * reach, land.height(x - az * reach, z + ax * reach) - ground, ax * reach);
      along.multiplyScalar(Math.max(1, stretch * 0.6));
      up.crossVectors(side, along).normalize();
      place.makeBasis(along, up, side).setPosition(x, ground + LIFTED, z);
      place.toArray(shades, n * 16);
      n++;
    }
  }
  return shades;
}
