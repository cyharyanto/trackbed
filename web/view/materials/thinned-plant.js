// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Plants with fewer leaves, for the distance.

import * as THREE from 'three';
import { seeded } from '../random.js';

/** The same leafy plant for the distance: one leaf in `less`, each so much larger that the whole looks as full. */
export function thinned(assets, { shapes, material }, less, fade, from) {
  const thin = material.clone();
  thin.color.multiplyScalar(0.75);
  assets.animate(thin, { fade, from, up: 0.3 });
  return {
    material: thin,
    shapes: shapes.map((shape, k) => {
      const random = seeded(k + 401);
      const { index, attributes } = shape;
      const faces = index.count / 3;
      const grow = Math.sqrt(less) * 0.8;
      const out = new THREE.BufferGeometry();
      const kept = [];
      for (let f = 0; f < faces; f++) {
        if (random() * less < 1) {
          kept.push(index.getX(f * 3), index.getX(f * 3 + 1), index.getX(f * 3 + 2));
        }
      }
      for (const [name, from] of Object.entries(attributes)) {
        const data = new Float32Array(kept.length * from.itemSize);
        kept.forEach((v, i) => {
          for (let c = 0; c < from.itemSize; c++) {
            data[i * from.itemSize + c] = from.getComponent(v, c);
          }
        });
        if (name === 'position') {
          for (let i = 0; i < data.length; i += 9) {
            for (let c = 0; c < 3; c++) {
              const middle = (data[i + c] + data[i + 3 + c] + data[i + 6 + c]) / 3;
              for (const j of [0, 3, 6]) {
                data[i + j + c] = middle + (data[i + j + c] - middle) * grow;
              }
            }
          }
        }
        out.setAttribute(name, new THREE.BufferAttribute(data, from.itemSize));
      }
      return out;
    }),
  };
}
