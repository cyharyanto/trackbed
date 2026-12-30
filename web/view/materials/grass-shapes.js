// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Grass as shapes: single blades near the eye, and broad clumps far away.

import * as THREE from 'three';
import { seeded } from '../random.js';

/** Tufts of narrow blades, drawn by the thousand around the eye. Pale at the root and tip, and tinted for each place. */
export function tufts(assets) {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 0.85,
  });
  assets.animate(material, { fade: 'grass', sway: 0.5, up: 0.8, soft: 0.35 });
  const shapes = [0, 1, 2].map(kind => {
    const random = seeded(kind * 61 + 11);
    const position = [];
    const normal = [];
    const colour = [];
    for (let b = 0; b < 15; b++) {
      const around = random() * 6.283;
      const out = random() * 0.13;
      const x = Math.cos(around) * out;
      const z = Math.sin(around) * out;
      const lean = 0.05 + random() * 0.2;
      const tall = (0.16 + random() * 0.24) * (1 + kind * 0.25);
      const wide = 0.0045 + random() * 0.004;
      const turn = random() * 6.283;
      const sx = Math.cos(turn) * wide;
      const sz = Math.sin(turn) * wide;
      const shade = 0.75 + random() * 0.35;
      const point = t => [
        x + Math.cos(around) * lean * t * t,
        tall * t * (1 - lean * t * 0.5),
        z + Math.sin(around) * lean * t * t,
      ];
      const add = (t, s) => {
        const [px, py, pz] = point(t);
        const w = s * (1 - t * 0.85);
        const c = shade * (0.55 + t * 0.55);
        position.push(px + sx * w, py, pz + sz * w);
        normal.push(Math.cos(around) * 0.4, 1, Math.sin(around) * 0.4);
        colour.push(c, c, c);
      };
      for (const [a, c] of [
        [0, 0.5],
        [0.5, 1],
      ]) {
        add(a, -1);
        add(a, 1);
        add(c, 1);
        add(a, -1);
        add(c, 1);
        add(c, -1);
      }
    }
    const shape = new THREE.BufferGeometry();
    for (const [name, data] of [
      ['position', position],
      ['normal', normal],
      ['color', colour],
    ]) {
      shape.setAttribute(name, new THREE.Float32BufferAttribute(data, 3));
    }
    return shape;
  });
  return { shapes, material };
}

/** A clump of grass for the distance: a few broad blades over two metres, one triangle each. count: the most clumps in a mesh. */
export function meadow(assets, count) {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 0.85,
  });
  const random = seeded(97);
  const position = [];
  const normal = [];
  const colour = [];
  assets.animate(material, { fade: 'meadow', from: 'grass', thin: count, up: 0.8, soft: 0.35 });
  for (let b = 0; b < 18; b++) {
    const around = random() * 6.283;
    const out = Math.sqrt(random());
    const x = Math.cos(around) * out;
    const z = Math.sin(around) * out;
    const turn = random() * 6.283;
    const wide = 0.05 + random() * 0.05;
    const sx = Math.cos(turn) * wide;
    const sz = Math.sin(turn) * wide;
    const tall = 0.4 + random() * 0.4;
    const shade = 0.75 + random() * 0.35;
    for (const [px, py, pz, c] of [
      [x - sx, 0, z - sz, 0.62],
      [x + sx, 0, z + sz, 0.62],
      [x + (random() - 0.5) * 0.3, tall, z + (random() - 0.5) * 0.3, 1],
    ]) {
      position.push(px, py, pz);
      normal.push(0, 1, 0);
      colour.push(c * shade, c * shade, c * shade);
    }
  }
  const shape = new THREE.BufferGeometry();
  for (const [name, data] of [
    ['position', position],
    ['normal', normal],
    ['color', colour],
  ]) {
    shape.setAttribute(name, new THREE.Float32BufferAttribute(data, 3));
  }
  return { shape, material, count };
}
