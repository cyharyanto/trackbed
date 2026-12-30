// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Running gear: bogies that stand on the rails and carry the frame. under: how high the lower side of the frame is where they carry it.

import * as THREE from 'three';
import { at, makeKit, profile, spring } from './shapes.js';
import { addAxle, wheelset } from './wheels.js';

/** Cast side frames with springs in the middle, as under most goods wagons. */
// eslint-disable-next-line max-lines-per-function -- TODO: It lists the parts of one thing. Make the frame, the springs and the axle boxes a function each.
function cast(t, v, { at: places, spread, under, paint: own }) {
  const r = v.wheelRadius;
  const half = t.gauge / 2;
  const out = half + 0.235;
  const a = spread / 2;
  const wheel = wheelset(r, half, { mark: true, journal: out, small: t.small });
  for (const z of places) {
    const group = new THREE.Group();
    const k = makeKit();
    const paint = (colour, dust) => t.coats.paint(colour, dust);
    const { box, tube, put } = k;
    const side = own ?? paint('#6b5d50', 0.95);
    const dark = paint('#50483f', 0.8);
    group.position.set(0, 0, z);
    v.group.add(group);
    for (const s of [-1, 1]) {
      const x = s * out;
      put(
        side,
        profile(
          [
            [-a - 0.2, r - 0.09],
            [-a - 0.2, r + 0.13],
            [-a + 0.02, r + 0.2],
            [-0.42, r + 0.34],
            [0.42, r + 0.34],
            [a - 0.02, r + 0.2],
            [a + 0.2, r + 0.13],
            [a + 0.2, r - 0.09],
            [a + 0.13, r - 0.09],
            [a + 0.13, r + 0.05],
            [a - 0.13, r + 0.05],
            [a - 0.15, r - 0.12],
            [0.36, 0.17],
            [-0.36, 0.17],
            [-a + 0.15, r - 0.12],
            [-a + 0.13, r + 0.05],
            [-a - 0.13, r + 0.05],
            [-a - 0.13, r - 0.09],
          ],
          0.11,
          x,
          {
            bevel: 0.016,
            holes: [
              [
                [-0.25, 0.25],
                [-0.25, r + 0.22],
                [0.25, r + 0.22],
                [0.25, 0.25],
              ],
              [
                [0.35, 0.29],
                [0.35, r + 0.2],
                [a - 0.2, r + 0.06],
              ],
              [
                [-0.35, 0.29],
                [-a + 0.2, r + 0.06],
                [-0.35, r + 0.2],
              ],
            ],
          },
        ),
      );
      for (const c of [-0.16, 0, 0.16]) {
        put(paint('#5a4a3c', 0.6), spring(0.074, 0.24, r + 0.05, 6), x, 0, c);
      }
      for (const c of [-0.27, 0.27]) {
        box(dark, 0.14, r + 0.02, 0.05, x, r / 2 + 0.22, c);
      }
      for (const e of [-1, 1]) {
        tube(paint('#6a5c4e', 0.5), 0.12, 0.13, 0.16, x + s * 0.02, r, e * a, 'x', 14);
        tube(paint('#8d8172', 0.4), 0.075, 0.075, 0.03, x + s * 0.11, r, e * a, 'x', 10);
        for (let n = 0; n < 3; n++) {
          const q = (n / 3) * Math.PI * 2;
          tube(
            paint('#b9b1a4', 0.2),
            0.015,
            0.015,
            0.03,
            x + s * 0.13,
            r + Math.cos(q) * 0.045,
            e * a + Math.sin(q) * 0.045,
            'x',
            6,
          );
        }
      }
      for (const e of [-1, 1]) {
        box(
          paint('#4d3b30', 0.8),
          0.075,
          0.3,
          0.05,
          s * (half + 0.05),
          r - 0.02,
          e * (a - r * 1.07),
        );
        box(dark, 0.05, 0.34, 0.045, s * (half + 0.05), r + 0.1, e * (a - r * 1.07 - 0.045));
      }
    }
    box(side, out * 2 - 0.02, 0.17, 0.4, 0, r + 0.13, 0);
    for (const e of [-1, 1]) {
      (box(dark, half * 2 + 0.16, 0.07, 0.08, 0, r - 0.05, e * (a - r * 1.07 - 0.05)),
        k.rod(dark, at(0, r - 0.05, e * (a - r * 1.07 - 0.05)), at(0.1, r + 0.1, 0), 0.022));
    }
    const top = r + 0.21;
    tube(dark, 0.22, 0.26, under - top + 0.03, 0, (under + top) / 2, 0, 'y', 14);
    for (const s of [-1, 1]) {
      box(dark, 0.14, under - top + 0.03, 0.26, s * out * 0.72, (under + top) / 2, 0);
    }
    k.done(group);
    for (const e of [-1, 1]) {
      addAxle(t.m.wheel, v, wheel, e * a, r, group);
    }
    (v.bogies ??= []).push(group);
  }
}

/** Three driven axles: a high frame over the wheels, two springs at each axle box, brake cylinders, pipes for sand. */
// eslint-disable-next-line max-lines-per-function -- TODO: It lists the parts of one thing. Make the frame, the springs and the brake gear a function each.
function frame(t, v, { at: places, spread, under, paint: own }) {
  const r = v.wheelRadius;
  const half = t.gauge / 2;
  const out = half + 0.25;
  const wheel = wheelset(r, half, { mark: true, journal: out, small: t.small });
  const end = spread + r + 0.16;
  for (const z of places) {
    const group = new THREE.Group();
    const k = makeKit();
    const paint = (colour, dust) => t.coats.paint(colour, dust);
    const { box, tube, put, rod, hose } = k;
    const side = own ?? paint('#6a6157', 0.85);
    const dark = paint('#4a4743', 0.7);
    const way = Math.sign(z);
    group.position.set(0, 0, z);
    v.group.add(group);
    const low = r + 0.2;
    const high = r + 0.4;
    const axles = [-spread, 0, spread];
    const edge = [
      [-end, low + 0.02],
      [-end, high - 0.08],
      [-end + 0.12, high],
    ];
    for (const a of [-spread / 2, spread / 2]) {
      edge.push([a - 0.34, high], [a - 0.2, high + 0.05], [a + 0.2, high + 0.05], [a + 0.34, high]);
    }
    edge.push([end - 0.12, high], [end, high - 0.08], [end, low + 0.02]);
    for (const a of [...axles].reverse()) {
      edge.push(
        [a + 0.34, low],
        [a + 0.27, r - 0.16],
        [a + 0.18, r - 0.16],
        [a + 0.18, low - 0.02],
        [a - 0.18, low - 0.02],
        [a - 0.18, r - 0.16],
        [a - 0.27, r - 0.16],
        [a - 0.34, low],
      );
    }
    for (const s of [-1, 1]) {
      const x = s * out;
      put(side, profile(edge, 0.12, x, { bevel: 0.015 }));
      for (const a of axles) {
        box(dark, 0.19, 0.34, 0.37, x + s * 0.015, r, a);
        tube(paint('#6b6154', 0.5), 0.14, 0.15, 0.09, x + s * 0.13, r, a, 'x', 16);
        tube(paint('#9a9284', 0.3), 0.09, 0.09, 0.03, x + s * 0.185, r, a, 'x', 12);
        for (let n = 0; n < 4; n++) {
          const q = ((n + 0.5) / 4) * Math.PI * 2;
          tube(
            paint('#c2bbb0', 0.1),
            0.014,
            0.014,
            0.03,
            x + s * 0.18,
            r + Math.cos(q) * 0.115,
            a + Math.sin(q) * 0.115,
            'x',
            6,
          );
        }
        for (const e of [-1, 1]) {
          box(dark, 0.16, 0.05, 0.22, x + s * 0.11, r - 0.13, a + e * 0.27);
          put(
            paint('#54483c', 0.5),
            spring(0.078, r - 0.11, low + 0.06, 6),
            x + s * 0.12,
            0,
            a + e * 0.29,
          );
          box(side, 0.17, 0.04, 0.19, x + s * 0.1, low + 0.07, a + e * 0.29);
          box(
            paint('#4d3b30', 0.8),
            0.08,
            0.3,
            0.06,
            s * (half + 0.05),
            r + 0.03,
            a + e * r * 1.09,
          );
          box(dark, out - half, 0.06, 0.05, (s * (half + out)) / 2, r + 0.19, a + e * r * 1.09);
        }
      }
      // Brake cylinders with yellow ends to their rods, a damper, and the pipe that joins them.
      for (const a of [-spread / 2, spread / 2]) {
        tube(paint('#5c5850', 0.4), 0.085, 0.085, 0.3, x + s * 0.11, high + 0.0, a, 'z', 12);
        tube(paint('#dfa916', 0.2), 0.035, 0.035, 0.16, x + s * 0.11, high, a + way * 0.22, 'z', 8);
        box(side, 0.1, 0.1, 0.08, x + s * 0.06, high, a);
      }
      hose(
        dark,
        [
          at(x + s * 0.13, high + 0.08, -spread / 2),
          at(x + s * 0.13, high + 0.15, -spread * 0.2),
          at(x + s * 0.13, high + 0.13, spread * 0.2),
          at(x + s * 0.13, high + 0.08, spread / 2),
        ],
        0.013,
        5,
      );
      rod(
        paint('#77706a', 0.3),
        at(x + s * 0.17, r + 0.12, 0.02),
        at(x + s * 0.13, under + 0.04, spread * 0.3),
        0.035,
      );
      box(dark, 0.3, 0.08, 0.1, x + s * 0.02, under + 0.03, spread * 0.3);
      for (const e of [-1, 1]) {
        hose(
          dark,
          [
            at(s * (half + 0.14), low + 0.1, e * (end - 0.03)),
            at(s * (half + 0.12), r, e * (end + 0.02)),
            at(s * (half + 0.05), 0.1, e * (spread + r * 0.92)),
          ],
          0.018,
          5,
        );
      }
    }
    for (const e of [-1, 1]) {
      box(side, out * 2, 0.16, 0.12, 0, low + 0.09, e * (end - 0.08));
    }
    box(side, out * 2, 0.18, 0.5, 0, r + 0.32, spread / 2);
    box(side, out * 2, 0.18, 0.5, 0, r + 0.32, -spread / 2);
    box(dark, half * 1.5, 0.4, 0.5, 0, r + 0.05, spread / 2 + 0.05);
    box(dark, half * 1.5, 0.4, 0.5, 0, r + 0.05, -spread / 2 + 0.05);
    box(side, 0.5, 0.16, spread, 0, r + 0.32, 0);
    const top = r + 0.38;
    tube(dark, 0.26, 0.3, under - top + 0.04, 0, (under + top) / 2, 0, 'y', 16);
    for (const s of [-1, 1]) {
      for (const e of [-1, 1]) {
        tube(
          paint('#141414', 0.4),
          0.1,
          0.11,
          under - top + 0.04,
          s * out * 0.72,
          (under + top) / 2,
          (e * spread) / 2,
          'y',
          12,
        );
      }
    }
    k.done(group);
    for (const a of axles) {
      addAxle(t.m.wheel, v, wheel, a, r, group);
    }
    (v.bogies ??= []).push(group);
  }
}

// A light frame with two axles, for small gauges. The bogie carries the vehicle on a centre bearing and four coil springs.
function plain(t, vehicle, { at: places, spread, under }) {
  const axles = 2;
  const r = vehicle.wheelRadius;
  const k = t.small ? 0.2 : 1;
  const m = t.m;
  const half = t.gauge / 2;
  const out = half + (t.small ? 0.045 : 0.24);
  const shape = wheelset(r, half, { mark: true, journal: out, small: t.small });
  for (const z of places) {
    const bogie = new THREE.Group();
    const kit = makeKit();
    const long = spread * (axles - 1) + r * 2.1;
    bogie.position.set(0, 0, z);
    vehicle.group.add(bogie);
    for (const s of [-1, 1]) {
      kit.box(m.steel, 0.09 * k, r * 0.42, long * 0.94, s * out, r * 1.18, 0);
      kit.box(m.steel, 0.1 * k, r * 0.5, long * 0.34, s * out, r * 0.86, 0);
      for (let i = 0; i < axles; i++) {
        const a = (i - (axles - 1) / 2) * spread;
        kit.box(m.steel, 0.15 * k, r * 0.56, r * 0.6, s * (out + 0.03 * k), r, a);
        kit.tube(m.bright, r * 0.16, r * 0.16, 0.06 * k, s * (out + 0.12 * k), r, a, 'x', 14);
      }
      for (const a of [-0.12, 0.12]) {
        for (let c = 0; c < 4; c++) {
          kit.tube(
            m.steel,
            r * 0.15,
            r * 0.15,
            r * 0.055,
            s * (out + 0.05 * k),
            r * (0.86 + c * 0.13),
            a * spread * 1.4,
            'y',
            12,
          );
        }
      }
      for (let i = 0; i < axles; i++) {
        for (const e of [-1, 1]) {
          (kit.box(
            m.rail,
            0.07 * k,
            r * 0.52,
            r * 0.13,
            s * (half + 0.045 * k),
            r * 0.96,
            (i - (axles - 1) / 2) * spread + e * r * 1.08,
          ),
            kit.box(
              m.steel,
              out - half,
              r * 0.09,
              r * 0.09,
              (s * (half + out)) / 2,
              r * 1.17,
              (i - (axles - 1) / 2) * spread + e * r * 1.08,
            ));
        }
      }
    }
    kit.box(m.steel, out * 2, r * 0.3, spread * 0.32, 0, r * 1.05, 0);
    const top = r * 1.18;
    const tall = under - top;
    kit.tube(m.steel, 0.2 * k, 0.24 * k, tall + 0.02 * k, 0, top + tall / 2, 0, 'y', 20);
    for (const s of [-1, 1]) {
      for (const e of [-1, 1]) {
        const x = s * out * 0.8;
        const z = e * spread * 0.11;
        kit.tube(m.steel, 0.045 * k, 0.045 * k, tall + 0.02 * k, x, top + tall / 2, z, 'y', 12);
        const turns = Math.max(3, Math.round(tall / (0.045 * k)));
        for (let i = 0; i < turns; i++) {
          kit.tube(
            m.steel,
            0.075 * k,
            0.075 * k,
            (tall / turns) * 0.55,
            x,
            top + ((i + 0.5) / turns) * tall,
            z,
            'y',
            10,
          );
        }
      }
    }
    kit.done(bogie);
    for (let i = 0; i < axles; i++) {
      addAxle(t.m.wheel, vehicle, shape, (i - (axles - 1) / 2) * spread, r, bogie);
    }
    (vehicle.bogies ??= []).push(bogie);
  }
}

/** The kinds of bogie that a look file can name. t: the trains, which own the wheels. v: the vehicle. */
export const BOGIES = { cast, frame, plain };
