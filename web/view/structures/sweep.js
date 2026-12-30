// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Shapes that follow a line, such as a bridge deck or a tunnel lining.

import * as THREE from 'three';

// Points along a feature with the way it runs, for sweeping shapes over it.
export function wayAlong(points, every) {
  const out = [];
  for (let i = 1; i < points.length; i++) {
    const [ax, ay, az] = points[i - 1];
    const [bx, by, bz] = points[i];
    const length = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(length / every));
    for (let j = i === 1 ? 0 : 1; j <= n; j++) {
      const t = j / n;
      out.push({ x: ax + (bx - ax) * t, y: ay + (by - ay) * t, z: az + (bz - az) * t });
    }
  }
  let s = 0;
  out.forEach((p, i) => {
    const a = out[Math.max(0, i - 1)];
    const b = out[Math.min(out.length - 1, i + 1)];
    const l = Math.hypot(b.x - a.x, b.z - a.z);
    if (i) {
      s += Math.hypot(p.x - out[i - 1].x, p.z - out[i - 1].z);
    }
    Object.assign(p, { s, rx: -(b.z - a.z) / l, rz: (b.x - a.x) / l });
  });
  return out;
}

/** Draws a profile, points across and up, along the way that wayAlong gives. */
export function sweep(run, profile, tile, inward = false) {
  const position = [];
  const uv = [];
  const index = [];
  const n = profile.length;
  for (const p of run) {
    let around = 0;
    profile.forEach(([across, up], j) => {
      if (j) {
        around += Math.hypot(across - profile[j - 1][0], up - profile[j - 1][1]);
      }
      position.push(p.x + p.rx * across, p.y + up, p.z + p.rz * across);
      uv.push(p.s / tile, around / tile);
    });
  }
  for (let i = 0; i < run.length - 1; i++) {
    for (let j = 0; j < n - 1; j++) {
      const a = i * n + j;
      const b = a + n;
      inward ? index.push(a, b, a + 1, b, b + 1, a + 1) : index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  shape.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return shape;
}
