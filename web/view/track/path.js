// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The course of a track as a list of points, and shapes drawn along it.
//
// Each point has its place (x, y, z), its distance along the track (s), and the direction to its right on the level (rx, rz).

import * as THREE from 'three';

/** A path from the engine's list of numbers: x, y, z of one point after another. */
export function pathOf(points) {
  const path = [];
  let s = 0;
  for (let i = 0; i < points.length; i += 3) {
    if (path.length) {
      const p = path.at(-1);
      const d = Math.hypot(points[i] - p.x, points[i + 2] - p.z);
      if (d < 0.01 && i < points.length - 3) {
        continue;
      }
      s += d;
    }
    path.push({ x: points[i], y: points[i + 1], z: points[i + 2], s });
  }
  path.forEach((p, i) => {
    const a = path[Math.max(0, i - 1)];
    const b = path[Math.min(path.length - 1, i + 1)];
    const length = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    p.rx = -(b.z - a.z) / length;
    p.rz = (b.x - a.x) / length;
  });
  return path;
}

/** The point at a distance along a path. */
export function pointAt(path, s) {
  let j = 0;
  while (j < path.length - 2 && path[j + 1].s < s) {
    j++;
  }
  const a = path[j];
  const b = path[j + 1];
  const t = Math.min(1, Math.max(0, (s - a.s) / (b.s - a.s || 1)));
  const mix = k => a[k] + (b[k] - a[k]) * t;
  return { x: mix('x'), y: mix('y'), z: mix('z'), rx: mix('rx'), rz: mix('rz'), s };
}

/** The part of a path between two distances. */
export function partOf(path, from, to) {
  return [
    pointAt(path, from),
    ...path.filter(p => p.s > from + 0.02 && p.s < to - 0.02),
    pointAt(path, to),
  ];
}

/** The directions of the track at a point p: right, up, and back along the track, as a matrix. turn: how far it is turned on the level. */
export function frameAt(path, p, turn = 0) {
  const a = pointAt(path, p.s - 0.2);
  const b = pointAt(path, p.s + 0.2);
  const right = new THREE.Vector3(p.rx, 0, p.rz).normalize();
  const back = new THREE.Vector3(a.x - b.x, a.y - b.y, a.z - b.z).normalize();
  if (turn) {
    right.applyAxisAngle(new THREE.Vector3(0, 1, 0), turn);
  }
  const up = new THREE.Vector3().crossVectors(back, right).normalize();
  back.crossVectors(right, up);
  return new THREE.Matrix4().makeBasis(right, up, back);
}

/** Sweeps a cross-section, given as [across, up] pairs, along the track. shift moves it sideways by distance. */
export function sweep(path, profile, uvScale = 1, shift = () => 0) {
  const columns = profile.length;
  const position = [];
  const uv = [];
  const normal = [];
  const index = [];
  const facing = [];
  for (let j = 0; j < columns; j++) {
    const a = profile[Math.max(0, j - 1)];
    const b = profile[Math.min(columns - 1, j + 1)];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    facing.push([-(b[1] - a[1]) / length, (b[0] - a[0]) / length]);
  }
  path.forEach(({ x, y, z, rx, rz, s }, i) => {
    let around = 0;
    const move = shift(i, s);
    profile.forEach(([across, up], j) => {
      if (j) {
        around += Math.hypot(across - profile[j - 1][0], up - profile[j - 1][1]);
      }
      position.push(x + rx * (across + move), y + up, z + rz * (across + move));
      normal.push(rx * facing[j][0], facing[j][1], rz * facing[j][0]);
      uv.push(around / uvScale, s / uvScale);
    });
  });
  for (let i = 0; i < path.length - 1; i++) {
    for (let j = 0; j < columns - 1; j++) {
      const a = i * columns + j;
      const b = a + columns;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}
