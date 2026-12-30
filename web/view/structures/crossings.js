// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Where people and roads cross the track.

import * as THREE from 'three';
import { person } from '../people.js';
import { seeded } from '../random.js';
import { wayAlong } from './sweep.js';

// Boards between the rails, a gravel path, posts and a warning sign on each side.
export function footcrossing(site, f) {
  const run = wayAlong(f.points, 0.5);
  const p = run[Math.floor(run.length / 2)];
  const m = site.m;
  const { half, top, k, small } = site.size;
  const kit = site.kit(p.x, p.y, p.z, Math.atan2(-p.rz, p.rx));
  const { box, add } = kit;
  const wide = small ? 1.7 : 3.2;
  const flush = top - 0.012 * k;
  const h = 0.09 * k;
  for (const [from, to] of [
    [-half + 0.06 * k, half - 0.06 * k],
    [half + 0.1 * k, half + 1.1 * k],
    [-half - 1.1 * k, -half - 0.1 * k],
  ]) {
    const boards = small ? (to - from > 0.1 ? 3 : 2) : 6;
    for (let i = 0; i < boards; i++) {
      box(
        m.sleeper,
        (to - from) / boards - 0.008,
        h,
        wide,
        from + ((i + 0.5) * (to - from)) / boards,
        flush - h / 2,
        0,
      );
    }
  }
  for (const s of [-1, 1]) {
    const x = s * (small ? 1.15 : 3.4);
    const up = small ? 1.25 : 2.6;
    add(
      m.white,
      new THREE.CylinderGeometry(0.03, 0.035, up, 10),
      x,
      top + up / 2 - 0.15,
      wide * 0.72,
    );
    for (const t of [1, -1]) {
      box(m.white, up * 0.42, 0.085, 0.02, x, top + up - 0.22, wide * 0.72 + s * 0.02, {
        turnZ: t * 0.5,
      });
    }
    for (const z of [-0.62, 0.62]) {
      for (let i = 0; i < 4; i++) {
        box(m.white, 0.05, small ? 0.8 : 1.2, 0.05, x + s * i * 0.55, top + 0.25, z * wide);
      }
    }
    for (const z of [-0.62, 0.62]) {
      for (const y of [0.28, 0.58]) {
        box(m.white, 1.7, 0.05, 0.03, x + s * 0.82, top + y, z * wide);
      }
    }
    const random = seeded(Math.round(p.x * 7) + s);
    if (small || random() < 0.6) {
      site.crowd(
        kit,
        [
          [
            person(random),
            x + s * (0.5 + random() * 0.6),
            top - 0.08,
            (random() - 0.5) * wide * 0.7,
            (s * Math.PI) / 2,
          ],
          [
            person(random, { child: true }),
            x + s * (0.7 + random() * 0.6),
            top - 0.08,
            (random() - 0.5) * wide * 0.7,
            (s * Math.PI) / 2 + 0.3,
          ],
        ],
        { besideTrack: true },
      );
    }
  }
  kit.done();
  for (let i = -18; i <= 18; i++) {
    const bend = Math.sin(i * 0.22 + p.x) * 1.6 * Math.min(1, Math.abs(i) / 6);
    site.land.keepClear.push([
      p.x + p.rx * i * 0.9 - p.rz * bend,
      p.z + p.rz * i * 0.9 + p.rx * bend,
      small ? 0.8 : 1.8,
      'path',
    ]);
  }
}

// A road across the track: asphalt that climbs to the rails, boards between them, crosses and lowered barriers. Beyond the
// asphalt it goes on as a track of bare earth.
export function crossing(site, f) {
  const run = wayAlong(f.points, 0.5);
  const p = run[Math.floor(run.length / 2)];
  const m = site.m;
  const { half, top } = site.size;
  const kit = site.kit(p.x, p.y, p.z, Math.atan2(-p.rz, p.rx));
  const { box, add } = kit;
  const road = 5.4;
  const low = -site.land.drop + 0.12;
  const red = (site.red ??= new THREE.MeshStandardMaterial({ color: '#c22a1f', roughness: 0.5 }));
  const boards = (from, to, count) => {
    for (let i = 0; i < count; i++) {
      box(
        m.asphalt,
        (to - from) / count - 0.01,
        0.09,
        road,
        from + ((i + 0.5) * (to - from)) / count,
        top - 0.012 - 0.045,
        0,
      );
    }
  };
  boards(-half + 0.07, half - 0.07, 2);
  for (const s of [-1, 1]) {
    const from = half + 0.1;
    const to = half + 0.9;
    boards(s > 0 ? from : -to, s > 0 ? to : -from, 1);
  }
  for (const s of [-1, 1]) {
    const foot = half + 0.9;
    const end = 5.4;
    const fall = top - 0.02 - low;
    const long = Math.hypot(end - foot, fall);
    box(
      m.asphalt,
      long + 0.06,
      0.3,
      road,
      (s * (foot + end)) / 2,
      (top - 0.02 + low) / 2 - 0.15,
      0,
      { turnZ: -s * Math.atan2(fall, end - foot) },
    );
    box(m.asphalt, 18, 0.3, road, s * (end + 9), low - 0.15, 0);
    // Traffic keeps to the left, so the barrier is on the near left of each side, and its arm reaches over the whole road.
    const x = s * 4.9;
    const z = s * (road / 2 + 0.6);
    box(m.steel, 0.5, 1.1, 0.4, x, low + 0.5, z);
    for (let i = 0; i < 9; i++) {
      box(i % 2 ? m.white : red, 0.07, 0.11, 0.72, x, low + 1.02, z - s * (0.5 + i * 0.72));
    }
    box(m.steel, 0.2, 0.34, 0.5, x, low + 1.02, z + s * 0.5);
    add(
      m.white,
      new THREE.CylinderGeometry(0.05, 0.05, 3, 10),
      x + s * 0.8,
      low + 1.5,
      z + s * 0.3,
    );
    for (const t of [1, -1]) {
      box(m.white, 0.03, 0.16, 1.3, x + s * 0.84, low + 2.75, z + s * 0.3, { turnX: t * 0.75 });
    }
    const random = seeded(Math.round(p.x * 3) + s);
    site.crowd(
      kit,
      Array.from({ length: 3 }, (_, i) => [
        person(random, { child: i === 2 }),
        s * (6.4 + random() * 1.4),
        low,
        (random() - 0.5) * 3.4,
        (s * Math.PI) / 2 + (random() - 0.5) * 0.5,
      ]),
      { besideTrack: true },
    );
  }
  kit.done();
  for (let i = -90; i <= 90; i++) {
    const away = i * 2.2;
    const bend = (Math.sin(i * 0.05 + p.x) * 9 * Math.max(0, Math.abs(away) - 24)) / 170;
    if (Math.abs(away) < 4) {
      continue;
    }
    site.land.keepClear.push([
      p.x + p.rx * away - p.rz * bend,
      p.z + p.rz * away + p.rx * bend,
      3.4,
      'path',
    ]);
  }
}
