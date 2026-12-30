// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Wheels and axles.

import * as THREE from 'three';
import { join } from '../join.js';

/** Two wheels on an axle. half: half the gauge. small: with the thin rims of a miniature. mark: a hole, so that one sees it turn. journal: how far the axle ends stand out. */
export function wheelset(
  r,
  half,
  { spokes = 0, flange = true, mark = false, journal = 0, small = false } = {},
) {
  const thick = Math.max(r * 0.16, small ? 0.016 : 0.1);
  const pieces = [];
  for (const s of [-1, 1]) {
    const x = s * (half + thick / 2);
    if (spokes) {
      const ring = new THREE.LatheGeometry(
        [
          [r * 0.84, -thick / 2],
          [r, -thick / 2],
          [r, thick / 2],
          [r * 0.84, thick / 2],
          [r * 0.84, -thick / 2],
        ].map(([a, b]) => new THREE.Vector2(a, b)),
        44,
      );
      pieces.push(ring.rotateZ(Math.PI / 2).translate(x, 0, 0));
      for (let i = 0; i < spokes; i++) {
        const spoke = new THREE.BoxGeometry(thick * 0.6, r * 0.72, r * 0.085);
        spoke.translate(0, r * 0.5, 0);
        spoke.rotateX((i / spokes) * Math.PI * 2);
        pieces.push(spoke.translate(x, 0, 0));
      }
      pieces.push(
        new THREE.CylinderGeometry(r * 0.2, r * 0.2, thick * 1.3, 20)
          .rotateZ(Math.PI / 2)
          .translate(x, 0, 0),
      );
      const weight = new THREE.CylinderGeometry(
        r * 0.85,
        r * 0.85,
        thick * 0.7,
        20,
        1,
        false,
        (s * Math.PI) / 2 + Math.PI - 0.62,
        1.24,
      );
      pieces.push(weight.rotateZ(Math.PI / 2).translate(x, 0, 0));
    } else {
      const dish = new THREE.LatheGeometry(
        [
          [0, thick * 0.1],
          [r * 0.3, thick * 0.35],
          [r * 0.45, -thick * 0.1],
          [r * 0.78, -thick * 0.1],
          [r * 0.84, thick / 2],
          [r, thick / 2],
          [r, -thick / 2],
          [0, -thick / 2],
        ].map(([a, b]) => new THREE.Vector2(a, b)),
        32,
      );
      if (s > 0) {
        dish.rotateZ(-Math.PI / 2);
      } else {
        dish.rotateZ(Math.PI / 2);
      }
      pieces.push(dish.translate(x, 0, 0));
      if (mark) {
        pieces.push(
          new THREE.CylinderGeometry(r * 0.07, r * 0.07, thick * 0.5, 8)
            .rotateZ(Math.PI / 2)
            .translate(x + s * thick * 0.05, r * 0.6, 0),
        );
      }
    }
    if (flange) {
      pieces.push(
        new THREE.CylinderGeometry(r * 1.06, r * 1.06, thick * 0.26, 36)
          .rotateZ(Math.PI / 2)
          .translate(s * (half - thick * 0.1), 0, 0),
      );
    }
  }
  pieces.push(new THREE.CylinderGeometry(r * 0.13, r * 0.13, half * 2, 12).rotateZ(Math.PI / 2));
  if (journal) {
    pieces.push(new THREE.CylinderGeometry(r * 0.1, r * 0.1, journal * 2, 12).rotateZ(Math.PI / 2));
  }
  return join(pieces);
}

/** Puts a wheelset on the track, and lets it turn with the vehicle. */
export function addAxle(material, vehicle, shape, z, r, parent = vehicle.group) {
  const mesh = new THREE.Mesh(shape, material);
  mesh.position.set(0, r, z);
  mesh.castShadow = true;
  parent.add(mesh);
  vehicle.turning.push([mesh, r]);
  return mesh;
}
