// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The skin of an animal, ready to draw: its shape, the colours of its coat, and how much each point follows each joint. The graphics card
// bends it, so a whole herd is one order, and no seam can open.

import * as THREE from 'three';
import { noise } from '../random.js';
import { jointsOf, partsOf } from './anatomy.js';
import { depthAt, shares, skinOver, volumeOf } from './volume.js';

/** The colour at a place: the coat, or a mark that lies over it. */
function painter(kind, parts) {
  const tones = Object.fromEntries(
    Object.entries({
      coat: kind.coat,
      face: kind.face,
      legs: kind.legs,
      chest: kind.chest ?? kind.coat,
      hoof: '#26221e',
      nose: kind.nose ?? '#3a2d2a',
      eye: '#080706',
    }).map(([name, colour]) => [name, new THREE.Color(colour)]),
  );
  const { poll } = jointsOf(kind);
  const heads = parts.filter(p => p.of === 'head');
  const [muzzle] = heads.slice(1, 2);
  const eyes = [-1, 1].map(s => [
    s * kind.head * 0.185,
    heads[0].a[1] * 0.45 + heads[0].b[1] * 0.55 + kind.head * 0.06,
    heads[0].a[2] * 0.45 + heads[0].b[2] * 0.55,
  ]);
  return (x, y, z, share) => {
    const wave = noise(x * 5 + 3, z * 5 + y * 3, 11) * 0.12;
    const lower =
      (share['fore lower left'] ?? 0) +
      (share['fore lower right'] ?? 0) +
      (share['hind lower left'] ?? 0) +
      (share['hind lower right'] ?? 0);
    if (Math.min(...eyes.map(e => Math.hypot(e[0] - x, e[1] - y, e[2] - z))) < kind.head * 0.055) {
      return tones.eye;
    }
    if (
      Math.hypot(muzzle.b[0] - x, muzzle.b[1] - y, muzzle.b[2] - kind.head * 0.07 - z) <
      kind.head * 0.125
    ) {
      return tones.nose;
    }
    if (y < kind.height * 0.045) {
      return tones.hoof;
    }
    // Marks fade into the coat over a few hairs.
    const soft = v => Math.min(1, Math.max(0, v * 5 + 0.5));
    const ear = Math.abs(x) - kind.head * 0.3;
    const under = Math.max(
      Math.min(
        poll[0] - kind.head * 0.1 - y,
        -kind.long * 0.36 - z,
        kind.wide * 0.16 - Math.abs(x),
      ) * 2,
      (kind.height * (kind.leg + 0.05) - y) * (share.trunk ?? 0),
    );
    return tones.coat
      .clone()
      .lerp(tones.chest, soft(under - wave))
      .lerp(tones.legs, soft((lower - 0.6 - wave) * 1.5))
      .lerp(tones.face, soft(Math.min(share.head - 0.5 - wave, -ear * 4)));
  };
}

/** Soft lumps of wool on everything but the face and the legs. */
const woolAt = (kind, share, x, y, z) =>
  kind.wool
    ? kind.wool *
      Math.max(0, (share.trunk ?? 0) + (share.neck ?? 0) * 0.9 - 0.15) *
      (0.75 +
        noise(x * 15 + 40, z * 15 + y * 12, 5) * 0.35 +
        noise(y * 31, z * 31 + x * 11, 9) * 0.2)
    : 0;

/** The shape of an animal with cells of the size given. fine cells for near, coarse ones for far away. */
export function hideOf(kind, cell) {
  const { height: H, long: L, wide: W } = kind;
  const parts = partsOf(kind);
  const volume = volumeOf(parts, H * 0.075);
  const blur = H * 0.03;
  const wool = kind.wool ?? 0;
  const reach = L * 0.36 + kind.neck + kind.head * 1.2 + wool;
  const side = Math.max(W * 0.5, kind.head * 0.55) + wool + cell * 2;
  const box = [
    [-side, -H * 0.03 - wool - cell * 2, -reach - cell * 2],
    [side, H * 1.12 + kind.neck * 0.3 + wool, L * 0.56 + wool + cell * 2],
  ];
  const skin = skinOver((x, y, z) => depthAt(volume, x, y, z) - wool * 0.4, box, cell);
  const paint = painter(kind, parts);
  const { position, index } = skin;
  const count = position.length / 3;
  const data = { color: [], bend: [], limb: [], pivot: [] };
  const joints = jointsOf(kind);
  const shape = new THREE.BufferGeometry();
  const attribute = (name, list, size) =>
    shape.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  attribute('position', position, 3);
  shape.setIndex(index);
  shape.computeVertexNormals();
  const normals = shape.attributes.normal.array;
  for (let i = 0; i < count; i++) {
    const [x, y, z] = position.slice(i * 3, i * 3 + 3);
    const share = shares(volume, blur, x, y, z);
    const lump = woolAt(kind, share, x, y, z);
    [x, y, z].forEach((v, axis) => {
      position[i * 3 + axis] = v + normals[i * 3 + axis] * lump;
    });
    const tone = paint(x, y, z, share);
    const shade =
      0.9 + noise(x * 9, z * 9 + y * 7, 3) * 0.09 + (wool ? lump / wool - 0.7 : 0) * 0.35;
    data.color.push(tone.r * shade, tone.g * shade, tone.b * shade);
    follow(data, joints, share, x);
  }
  attribute('position', position, 3);
  attribute('color', data.color, 3);
  attribute('bend', data.bend, 2);
  attribute('limb', data.limb, 4);
  attribute('pivot', data.pivot, 4);
  if (wool) {
    shape.computeVertexNormals();
  }
  return shape;
}

/** How much a point follows the neck and the head, and one leg with its knee. limb: hip, knee, when in the stride, fore 1 or hind -1. */
function follow(data, { fore, hind }, share, x) {
  const neck = (share.neck ?? 0) + (share.head ?? 0);
  data.bend.push(neck, share.head ?? 0);
  const side = x < 0 ? 'left' : 'right';
  const of = end => [share[`${end} upper ${side}`] ?? 0, share[`${end} lower ${side}`] ?? 0];
  const [f, h] = [of('fore'), of('hind')];
  const front = f[0] + f[1] > h[0] + h[1];
  const [upper, lower] = front ? f : h;
  const joint = front ? fore : hind;
  data.limb.push(upper + lower, lower, front === x < 0 ? 0 : 0.5, front ? 1 : -1);
  data.pivot.push(...joint.hip, ...joint.knee);
}
