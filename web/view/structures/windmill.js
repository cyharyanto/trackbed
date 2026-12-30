// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// A windmill that pumps water into a trough, for a herd without a dam.

import * as THREE from 'three';
import { at, strut } from './iron.js';

const MILL = 8.5; // metres to the hub
const VANES = 18;

/** The tower stands at the trough of a herd, which drinks what it pumps. Returns the wheel, which turns in the wind. */
export function windmill(site, { x, z, spread, track, far }) {
  const { m, land } = site;
  const back = (spread * 0.55) / far; // it stands at the far side of the herd, seen from the line
  const [px, pz] = [x + (x - track[0]) * back, z + (z - track[2]) * back];
  site.making = 'a windmill';
  const ground = land.height(px, pz);
  const kit = site.kit(px, ground, pz, 0.6);
  const { box, add } = kit;
  const foot = 1.25;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const from = at(sx * foot, -0.5, sz * foot);
      const to = at(sx * 0.13, MILL, sz * 0.13);
      add(m.roof, strut(from, to, 0.04));
    }
  }
  for (const level of [0.2, 0.45, 0.7, 0.88]) {
    const half = foot + (0.13 - foot) * level;
    for (const s of [-1, 1]) {
      box(m.roof, half * 2, 0.05, 0.05, 0, level * MILL, s * half);
      box(m.roof, 0.05, 0.05, half * 2, s * half, level * MILL, 0);
    }
  }
  box(m.steel, 0.03, MILL, 0.03, 0, MILL / 2, 0);
  box(m.steel, 0.28, 0.3, 0.7, 0, MILL + 0.1, 0);
  box(m.roof, 0.04, 0.05, 1.7, 0, MILL + 0.1, 1.1);
  box(m.white, 0.02, 0.75, 1, 0, MILL + 0.15, 2.1);
  // The trough, with water to the brim.
  box(m.platformEdge, 0.9, 0.6, 4, 2.6, 0.22, 0);
  box(m.water, 0.72, 0.03, 3.8, 2.6, 0.53, 0);
  box(m.steel, 2.2, 0.06, 0.06, 1.1, 0.45, 0);
  kit.done();
  site.stands.push({ name: 'the windmill', x: px, y: ground, z: pz });
  land.keepClear.push([px, pz, 5.5, 'path']); // trampled bare by the herd
  return wheel(site, kit.group);
}

function wheel(site, tower) {
  const kit = site.kit(0, 0, 0);
  const { add } = kit;
  for (let i = 0; i < VANES; i++) {
    const vane = new THREE.BoxGeometry(0.3, 0.95, 0.015).rotateY(0.55).translate(0, 1.02, 0);
    add(site.m.roof, vane.rotateZ((i / VANES) * 2 * Math.PI));
  }
  for (const r of [0.62, 1.32]) {
    add(site.m.steel, new THREE.TorusGeometry(r, 0.016, 5, 36));
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 2 * Math.PI;
    add(site.m.steel, strut(at(0, 0, 0), at(Math.sin(a) * 1.32, Math.cos(a) * 1.32, 0), 0.014));
  }
  add(site.m.steel, new THREE.CylinderGeometry(0.1, 0.1, 0.3, 10).rotateX(Math.PI / 2));
  const group = kit.done();
  group.position.set(0, MILL + 0.1, -0.5);
  tower.add(group);
  return group;
}
