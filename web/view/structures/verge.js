// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The strip between the track and the railway's fence: the telegraph poles with their wires, and the two ruts of the track on which
// the people who look after the line drive.

import * as THREE from 'three';
import { join } from '../join.js';
import { seeded } from '../random.js';
import { hasRoom, longestOf, placesAlong } from './beside.js';

const POLE = 8.6; // metres
const ARMS = [8.2, 7.5, 7.1]; // heights of the crossarms
const ACROSS = [-1.1, -0.78, -0.46, 0.46, 0.78, 1.1]; // where the insulators stand on one
const WIRED = [
  [0, 0],
  [0, 2],
  [0, 5],
  [1, 0],
  [1, 3],
  [2, 1],
  [2, 5],
]; // the arms and insulators that still carry a wire
const SAG = 0.55;
const PIECE = 6; // poles whose wires are drawn as one thing
const RUTS = [-0.8, 0.8]; // metres from the middle of the road
const RUT = 0.42; // half the width of one
const ROAD = 160; // metres of road that are drawn as one thing

function poleShapes() {
  const wood = [
    new THREE.CylinderGeometry(0.11, 0.16, POLE + 1, 9).translate(0, POLE / 2 - 0.5, 0),
  ];
  const white = [];
  for (const y of ARMS) {
    wood.push(new THREE.BoxGeometry(2.5, 0.1, 0.08).translate(0, y, 0.13));
    for (const x of ACROSS) {
      white.push(new THREE.CylinderGeometry(0.035, 0.055, 0.15, 7).translate(x, y + 0.12, 0.13));
    }
  }
  for (const s of [-1, 1]) {
    wood.push(
      new THREE.BoxGeometry(0.04, 0.95, 0.03)
        .rotateZ(s * 0.85)
        .translate(s * 0.36, ARMS[0] - 0.36, 0.15),
    );
  }
  return { wood: join(wood), white: join(white) };
}

/** Poles every so many metres. Some lean a little. Returns the pieces of wire, each with its middle, for those near the eye. */
export function telegraph(site, track, { away, every }, side) {
  const { land, m } = site;
  const random = seeded(land.seed + 877);
  const poles = placesAlong(longestOf(track), every).map(([px, pz, rx, rz]) => {
    const [x, z] = [px + rx * side * away, pz + rz * side * away];
    if (!hasRoom(land, x, z, away)) {
      return null;
    }
    const lean = random() < 0.25 ? (random() - 0.5) * 0.14 : (random() - 0.5) * 0.03;
    const turn = new THREE.Euler((random() - 0.5) * 0.03, Math.atan2(-rz, rx), lean, 'YXZ');
    land.keepClear.push([x, z, 0.5]);
    return new THREE.Matrix4().compose(
      new THREE.Vector3(x, land.height(x, z), z),
      new THREE.Quaternion().setFromEuler(turn),
      new THREE.Vector3(1, 1, 1),
    );
  });
  const standing = poles.filter(Boolean);
  if (!standing.length) {
    return [];
  }
  const shapes = poleShapes();
  for (const [shape, material] of [
    [shapes.wood, m.sleeper],
    [shapes.white, m.white],
  ]) {
    const mesh = new THREE.InstancedMesh(shape, material, standing.length);
    standing.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = 'telegraph poles';
    mesh.computeBoundingSphere();
    site.scene.add(mesh);
  }
  return wires(site, poles);
}

function wires({ scene }, poles) {
  const material = new THREE.LineBasicMaterial({
    color: '#23282b',
    transparent: true,
    opacity: 0.6,
  });
  const pieces = [];
  for (let from = 0; from < poles.length - 1; from += PIECE) {
    const points = [];
    for (let i = from; i < Math.min(from + PIECE, poles.length - 1); i++) {
      if (poles[i] && poles[i + 1]) {
        for (const [arm, pin] of WIRED) {
          const top = new THREE.Vector3(ACROSS[pin], ARMS[arm] + 0.2, 0.13);
          const [a, b] = [poles[i], poles[i + 1]].map(pole => top.clone().applyMatrix4(pole));
          const place = t =>
            a
              .clone()
              .lerp(b, t)
              .setY(a.y + (b.y - a.y) * t - SAG * 4 * t * (1 - t));
          for (let k = 0; k < 8; k++) {
            points.push(place(k / 8), place((k + 1) / 8));
          }
        }
      }
    }
    if (points.length) {
      const mesh = new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(points),
        material,
      );
      mesh.geometry.computeBoundingSphere();
      const { center: middle, radius } = mesh.geometry.boundingSphere;
      scene.add(mesh);
      pieces.push({ mesh, middle, radius });
    }
  }
  return pieces;
}

/** Two ruts of bare earth with grass between them. It lies on the ground and uses the ground's own material. */
export function ruts(site, track, away, side) {
  const { land } = site;
  let rows = [];
  const lay = () => {
    if (rows.length > 1) {
      strips(site, rows);
    }
    rows = rows.slice(-1);
  };
  for (const [px, pz, rx, rz] of placesAlong(longestOf(track), 1.25)) {
    const [x, z] = [px + rx * side * away, pz + rz * side * away];
    if (!hasRoom(land, x, z, away, 0)) {
      lay();
      rows = [];
      continue;
    }
    rows.push(
      RUTS.map(rut => [-RUT, 0, RUT].map(at => [x + rx * (rut + at), z + rz * (rut + at)])),
    );
    RUTS.forEach(rut => land.keepClear.push([x + rx * rut, z + rz * rut, RUT]));
    if (rows.length > ROAD / 1.25) {
      lay();
    }
  }
  lay();
}

function strips({ scene, land, m }, rows) {
  const position = [];
  const colour = [];
  const index = [];
  rows.forEach((row, i) => {
    row.forEach((strip, r) => {
      strip.forEach(([x, z], c) => {
        position.push(x, land.height(x, z) + (c === 1 ? 0.035 : 0.045), z);
        colour.push(0.6, c === 1 ? 1 : 0.55, 1.05); // how dry, how bare, how light: see ground-material.js
        const at = (i * 2 + r) * 3 + c;
        if (i && c) {
          index.push(at - 7, at - 1, at - 6, at - 6, at - 1, at);
        }
      });
    });
  });
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  shape.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  shape.setIndex(index);
  shape.computeVertexNormals();
  // Whichever way the line runs, the ruts are seen from above.
  if (shape.attributes.normal.getY(1) < 0) {
    shape.setIndex(index.reverse());
    shape.computeVertexNormals();
  }
  const mesh = new THREE.Mesh(shape, m.ground);
  mesh.receiveShadow = true;
  mesh.name = 'the road beside the line';
  scene.add(mesh);
}
