// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// What stands beside the line: signal boxes, sheds and picnic places.

import * as THREE from 'three';
import { person } from '../people.js';
import { seeded } from '../random.js';

// eslint-disable-next-line max-lines-per-function -- TODO: It lists the parts of one thing. Make the walls, the windows and the stairs a function each.
export function signalbox(site, { points: [[x, y, z, heading]], right }) {
  const m = site.m;
  const k = site.small ? 0.62 : 1;
  const w = 3.2 * k;
  const d = 5 * k;
  const base = 2.1 * k;
  const room = 2.1 * k;
  const ground = site.land.height(x, z) - 0.05;
  const kit = site.kit(x, Math.max(ground, y - 0.1), z, -heading);
  const { box, add } = kit;
  const s = right < 0 ? 1 : -1;
  box(m.brick, w, base + 0.6, d, 0, base / 2 - 0.3, 0);
  box(m.boards, w * 0.98, room * 0.42, d * 0.98, 0, base + room * 0.21, 0);
  box(site.window, w * 0.94, room * 0.6, d * 0.94, 0, base + room * 0.7, 0);
  for (let i = 0; i <= 7; i++) {
    for (const side of [-1, 1]) {
      box(
        m.white,
        0.05 * k,
        room * 0.6,
        0.06 * k,
        side * w * 0.475,
        base + room * 0.7,
        (i / 7 - 0.5) * d * 0.95,
      );
    }
  }
  for (let i = 0; i <= 4; i++) {
    for (const side of [-1, 1]) {
      box(
        m.white,
        0.06 * k,
        room * 0.6,
        0.05 * k,
        (i / 4 - 0.5) * w * 0.95,
        base + room * 0.7,
        side * d * 0.475,
      );
    }
  }
  for (const h of [0.42, 0.7, 1]) {
    box(m.white, w * 0.99, 0.05 * k, d * 0.99, 0, base + room * h, 0);
  }
  for (const slope of [-1, 1]) {
    box(m.roof, w * 0.68, 0.05, d + 0.8 * k, slope * w * 0.3, base + room + w * 0.18, 0, {
      turnZ: -slope * 0.55,
    });
  }
  for (const e of [-1, 1]) {
    const gable = new THREE.Shape();
    gable.moveTo(-w / 2, 0);
    gable.lineTo(w / 2, 0);
    gable.lineTo(0, w * 0.31);
    gable.closePath();
    add(
      m.boards,
      new THREE.ExtrudeGeometry(gable, { depth: 0.05, bevelEnabled: false }),
      0,
      base + room,
      e * d * 0.485,
    );
  }
  box(m.brick, 0.34 * k, w * 0.6, 0.34 * k, -s * w * 0.3, base + room + w * 0.32, d * 0.25);
  // A stair up the end to a small landing.
  for (let i = 0; i < 9; i++) {
    box(
      m.sleeper,
      0.8 * k,
      0.04 * k,
      0.24 * k,
      -s * w * 0.2,
      ((i + 1) / 9) * base,
      d / 2 + (9 - i) * 0.21 * k,
    );
  }
  for (const side of [-1, 1]) {
    box(
      m.white,
      0.04 * k,
      0.05 * k,
      2.95 * k,
      -s * w * 0.2 + side * 0.42 * k,
      base * 0.5 + 0.9 * k,
      d / 2 + 1.05 * k,
      { turnX: Math.atan2(base, 1.9 * k) },
    );
  }
  const random = seeded(17);
  site.crowd(kit, [
    [
      person(random, { child: false, driver: true }).scale(k * 1.05, k * 1.05, k * 1.05),
      s * w * 0.2,
      base + 0.05,
      0.4 * k,
      s > 0 ? -Math.PI / 2 : Math.PI / 2,
    ],
  ]);
  // Levers, seen through the glass.
  for (let i = 0; i < 16; i++) {
    add(
      m.bright,
      new THREE.CylinderGeometry(0.012 * k, 0.016 * k, 0.95 * k, 6),
      s * w * 0.36,
      base + 0.5 * k,
      (i / 15 - 0.5) * d * 0.62,
    );
  }
  kit.done();
  site.lamps.push([kit, 0, base + room * 0.8, 0]);
  site.land.keepClear.push([x, z, d * 0.75]);
  site.stands.push({ name: 'the signal box', x, y: Math.max(ground, y - 0.1), z });
}

export function shed(site, { points: [[x, , z, heading]], length }) {
  const m = site.m;
  const k = site.small ? 1 : 2.4;
  const w = 4.4 * k;
  const high = 2.7 * k;
  const back = length * 0.9 + 6;
  const at = [x + Math.sin(heading) * back, z - Math.cos(heading) * back];
  const ground = site.land.height(...at);
  const kit = site.kit(x, ground, z, -heading);
  const { box } = kit;
  site.stands.push({ name: 'the shed', x: at[0], y: ground, z: at[1] });
  for (const s of [-1, 1]) {
    box(m.siding, 0.05, high, length, (s * w) / 2, high / 2, -back);
    box(m.roof, w * 0.56, 0.05, length + 0.6, s * w * 0.25, high + w * 0.1, -back, {
      turnZ: -s * 0.4,
    });
  }
  for (const e of [-1, 1]) {
    box(m.boards, w, high * 0.42, 0.06, 0, high * 0.84, -back + (e * length) / 2);
    for (const s of [-1, 1]) {
      box(m.boards, w * 0.2, high, 0.06, s * w * 0.4, high / 2, -back + (e * length) / 2);
    }
  }
  for (let i = 0; i < 5; i++) {
    for (const s of [-1, 1]) {
      box(
        site.window,
        0.07,
        high * 0.3,
        length * 0.11,
        (s * w) / 2,
        high * 0.6,
        -back + (i / 4 - 0.5) * length * 0.8,
      );
    }
  }
  kit.done();
  site.land.keepClear.push([...at, length * 0.62]);
}

export function picnic(site, { points: [[x, , z, heading]] }) {
  const { table } = site.plants;
  const random = seeded(29);
  for (let i = 0; i < 5; i++) {
    const px =
      x + Math.cos(heading) * (random() * 9 - 1) + Math.sin(heading) * (random() - 0.5) * 16;
    const pz =
      z + Math.sin(heading) * (random() * 9 - 1) - Math.cos(heading) * (random() - 0.5) * 16;
    const near = site.land.nearest(px, pz);
    const turn = random() * 6.3;
    if (near.distance < 3) {
      continue;
    }
    const y = site.land.height(px, pz, near);
    for (const shape of table.shapes) {
      const mesh = new THREE.Mesh(shape, table.material);
      mesh.position.set(px, y, pz);
      mesh.rotation.y = turn;
      mesh.castShadow = mesh.receiveShadow = true;
      site.scene.add(mesh);
    }
    const kit = site.kit(px, y, pz, turn);
    const people = [];
    for (const s of [-1, 1]) {
      for (const e of [-0.5, 0, 0.5]) {
        if (random() < 0.6) {
          people.push([
            person(random, { pose: 'sit' }),
            e * 1.2,
            0.34,
            s * 0.78,
            s > 0 ? 0 : Math.PI,
          ]);
        }
      }
    }
    site.crowd(kit, people);
    kit.done();
    site.land.keepClear.push([px, pz, 1.7]);
  }
}
