// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Simple people, joined into one shape per group and coloured by vertex, so that a whole train of them costs little.

import * as THREE from 'three';
import { join } from './join.js';

const skins = ['#f0c8a4', '#d9a57c', '#a9744f', '#7a4d33', '#e8b995'];
const hairs = ['#2a1d15', '#5b3a22', '#a5814f', '#1a1613', '#8c8883'];
const tops = [
  '#b8362b',
  '#2e5f92',
  '#e0b13c',
  '#3f7a53',
  '#d9d4c6',
  '#6a4a86',
  '#d0733a',
  '#2c3642',
];
const legs = ['#27324a', '#4a4338', '#6b6f76', '#2b2b2d', '#7c6a4e'];

export const peopleMaterial = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.82,
});

function coloured(shape, colour) {
  const c = new THREE.Color(colour);
  const count = shape.attributes.position.count;
  const data = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    data.set([c.r, c.g, c.b], i * 3);
  }
  shape.setAttribute('color', new THREE.BufferAttribute(data, 3));
  return shape;
}

// A rounded limb between two points.
function limb(from, to, radius, colour) {
  const way = new THREE.Vector3().subVectors(to, from);
  const shape = new THREE.CapsuleGeometry(radius, way.length(), 3, 8);
  shape.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize()),
  );
  const middle = from.clone().add(to).multiplyScalar(0.5);
  return coloured(shape.translate(middle.x, middle.y, middle.z), colour);
}

const hand = (at, skin) =>
  coloured(
    new THREE.SphereGeometry(0.045, 8, 7).scale(0.6, 1.15, 0.85).translate(at.x, at.y, at.z),
    skin,
  );

/** pose: 'stand', 'astride' (on a ride-on car) or 'sit' (on a bench). Faces -z, with the seat or the ground at y = 0. */
// eslint-disable-next-line max-lines-per-function -- TODO: It lists the parts of one thing. Make the body, the clothes and each pose a function.
export function person(random, { pose = 'stand', child = random() < 0.35, driver = false } = {}) {
  const pick = list => list[Math.floor(random() * list.length)];
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  const k = child ? 0.68 : 0.94 + random() * 0.12;
  const skin = pick(skins);
  const hair = pick(hairs);
  const top = driver ? '#24427a' : pick(tops);
  const leg = driver ? '#24427a' : pick(legs);
  const hip = pose === 'stand' ? 0.86 : 0.1;
  const lean = pose === 'stand' ? 0 : -0.03;
  const parts = [];
  const chest = hip + 0.42;
  const neck = hip + 0.56;
  const wave = pose !== 'stand' ? random() < 0.16 : random() < 0.3;
  const torso = new THREE.CapsuleGeometry(0.155, 0.3, 4, 12);
  torso.scale(1.08, 1, 0.74);
  torso.translate(0, hip + 0.27, lean);
  parts.push(
    coloured(torso, top),
    limb(v(0, neck - 0.02, lean), v(0, neck + 0.07, lean - 0.01), 0.052, skin),
  );
  const head = new THREE.SphereGeometry(0.108, 14, 12);
  head.scale(0.9, 1.12, 1);
  head.translate(0, neck + 0.19, lean - 0.015);
  parts.push(coloured(head, skin));
  // A face: eyes with whites, brows, a nose, a mouth and ears.
  const front = (shape, x, y, z, colour) =>
    parts.push(coloured(shape.translate(x, neck + 0.19 + y, lean - 0.015 - z), colour));
  const dot = (r, sides = 8) => new THREE.SphereGeometry(r, sides, 6);
  for (const s of [-1, 1]) {
    front(dot(0.0165).scale(1.15, 0.8, 0.6), s * 0.036, 0.018, 0.0955, '#f3efe8');
    front(dot(0.0085).scale(1, 1, 0.6), s * 0.036, 0.018, 0.1045, '#2a1c14');
    front(new THREE.BoxGeometry(0.034, 0.007, 0.01), s * 0.037, 0.043, 0.097, hair);
    front(dot(0.022).scale(0.5, 1, 0.8), s * 0.097, 0, 0, skin);
  }
  front(new THREE.ConeGeometry(0.014, 0.04, 6).rotateX(0.35), 0, -0.004, 0.108, skin);
  front(dot(0.02).scale(1.2, 0.32, 0.5), 0, -0.046, 0.0935, '#a4524a');
  if (driver || random() < 0.4) {
    const shade = driver ? '#1f2a3c' : pick(tops);
    const crown = new THREE.SphereGeometry(0.119, 14, 8, 0, 6.3, 0, 1.5);
    crown.translate(0, neck + 0.215, lean - 0.01);
    const brim = driver
      ? new THREE.CylinderGeometry(0.1, 0.1, 0.012, 14, 1, false, Math.PI / 2, Math.PI)
      : new THREE.CylinderGeometry(0.2, 0.205, 0.014, 18);
    brim.translate(0, neck + 0.228, lean - (driver ? 0.07 : 0.01));
    parts.push(coloured(crown, shade), coloured(brim, shade));
  } else {
    const cap = new THREE.SphereGeometry(0.117, 14, 10, 0, 6.3, 0, 1.75);
    cap.rotateX(0.35);
    cap.translate(0, neck + 0.205, lean);
    parts.push(coloured(cap, hair));
  }
  for (const s of [-1, 1]) {
    const shoulder = v(s * 0.185, chest + 0.07, lean);
    if (wave && s === 1) {
      parts.push(
        limb(shoulder, v(s * 0.36, chest + 0.24, lean - 0.03), 0.044, top),
        limb(
          v(s * 0.36, chest + 0.24, lean - 0.03),
          v(s * 0.34, chest + 0.5, lean - 0.06),
          0.036,
          skin,
        ),
        hand(v(s * 0.34, chest + 0.54, lean - 0.065), skin),
      );
    } else if (pose === 'stand') {
      parts.push(
        limb(shoulder, v(s * 0.235, chest - 0.19, lean + 0.02), 0.044, top),
        limb(
          v(s * 0.235, chest - 0.19, lean + 0.02),
          v(s * 0.22, chest - 0.42, lean - 0.05),
          0.036,
          skin,
        ),
        hand(v(s * 0.22, chest - 0.47, lean - 0.055), skin),
      );
    } else {
      parts.push(
        limb(shoulder, v(s * 0.24, chest - 0.18, lean - 0.07), 0.044, top),
        limb(
          v(s * 0.24, chest - 0.18, lean - 0.07),
          v(s * 0.12, hip + 0.1, lean - 0.31),
          0.036,
          skin,
        ),
      );
    }
    if (pose === 'stand') {
      const apart = 0.085 + random() * 0.03;
      parts.push(
        limb(v(s * 0.085, hip, 0), v(s * apart, 0.46, -0.01), 0.072, leg),
        limb(v(s * apart, 0.46, -0.01), v(s * apart, 0.1, 0.01), 0.052, leg),
        limb(v(s * apart, 0.045, 0.03), v(s * apart, 0.04, -0.12), 0.042, '#2b2320'),
      );
    } else if (pose === 'sit') {
      parts.push(
        limb(v(s * 0.09, hip, 0), v(s * 0.1, hip, -0.42), 0.072, leg),
        limb(v(s * 0.1, hip, -0.42), v(s * 0.1, hip - 0.4, -0.44), 0.052, leg),
        limb(v(s * 0.1, hip - 0.44, -0.42), v(s * 0.1, hip - 0.44, -0.56), 0.042, '#2b2320'),
      );
    }
    // Astride: knees out to each side of the bench and feet on the footboards.
    else {
      parts.push(
        limb(v(s * 0.09, hip, 0), v(s * 0.24, hip - 0.02, -0.3), 0.07, leg),
        limb(v(s * 0.24, hip - 0.02, -0.3), v(s * 0.25, hip - 0.33, -0.23), 0.05, leg),
        limb(v(s * 0.25, hip - 0.37, -0.2), v(s * 0.25, hip - 0.37, -0.34), 0.04, '#2b2320'),
      );
    }
  }
  const shape = join(parts);
  return shape.scale(k, k, k);
}
