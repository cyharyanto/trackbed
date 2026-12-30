// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// What only a steam engine has: driving wheels with their rods, a tender, and a cab at the back of the boiler. All sizes come from the look.

import * as THREE from 'three';
import { Gauge } from '../gauges.js';
import { join } from '../join.js';
import { person, peopleMaterial } from '../people.js';
import { seeded } from '../random.js';
import { at, makeKit } from './shapes.js';
import { addAxle, wheelset } from './wheels.js';

/**
 * Driving wheels, leading wheels and rods. drivers: where the axles stand. The rods lie at x and main, which are measured from the rail, as the
 * cylinders are. cross: the middle of the way of the crosshead. The main rod drives the axle with the number `driven`.
 */
export function gear(
  t,
  v,
  { drivers: places, leading, spokes, driven, stroke, x, main, cross, cylinder },
  S,
) {
  const r = v.wheelRadius;
  const half = t.gauge / 2;
  const drivers = places.map(z => z * S);
  const wheel = wheelset(r, half, { spokes, small: t.small });
  const long = drivers[driven] - cross * S;
  const middle = (drivers[0] + drivers.at(-1)) / 2;
  const T = 0.055 * S;
  const high = 0.11 * S;
  for (const z of drivers) {
    addAxle(t.m.wheel, v, wheel, z, r);
  }
  for (const one of leading) {
    addAxle(
      t.m.wheel,
      v,
      wheelset(one.r * S, half, { spokes: one.spokes, small: t.small }),
      one.at * S,
      one.r * S,
    );
  }
  const make = pieces => {
    const mesh = new THREE.Mesh(join(pieces), t.m.bright);
    mesh.castShadow = true;
    v.group.add(mesh);
    return mesh;
  };
  const eye = (z, across, inner, outer) =>
    new THREE.CylinderGeometry(across, across, outer - inner, 18)
      .rotateZ(Math.PI / 2)
      .translate((inner + outer) / 2, 0, z);
  // A rod has a deep groove along it: two flanges and a thin web.
  const bar = (from, to) => {
    const l = to - from;
    const z = (from + to) / 2;
    return [
      new THREE.BoxGeometry(T * 0.5, high * 0.7, l).translate(0, 0, z),
      ...[-1, 1].map(e => new THREE.BoxGeometry(T, high * 0.2, l).translate(0, e * high * 0.4, z)),
    ];
  };
  v.rods = [-1, 1].map(s => {
    const flip = pieces => (s > 0 ? pieces : pieces.map(piece => piece.rotateZ(Math.PI)));
    const gap = (main - x) * S;
    const wheelFace = half + r * 0.16 - (half + x * S); // measured from the coupling rod
    const pins = drivers.flatMap((z, i) => [
      eye(z - middle, high * 1.05, -T * 0.7, T * 0.7),
      eye(z - middle, high * 0.6, wheelFace - T * 0.4, i === driven ? gap + T : T),
    ]);
    return {
      phase: s < 0 ? 0 : Math.PI / 2,
      x: s * (half + x * S),
      main: s * (half + main * S),
      coupling: make(flip([...bar(drivers[0] - middle, drivers.at(-1) - middle), ...pins])),
      rod: make(
        flip([
          ...bar(-long / 2, long / 2),
          ...[-1, 1].map(e => eye((e * long) / 2, high * 1.15, -T * 0.7, T * 0.7)),
        ]),
      ),
      cross: make(
        flip([
          new THREE.BoxGeometry(T * 1.8, high * 3.1, high * 2.2),
          new THREE.CylinderGeometry(high * 0.32, high * 0.32, 0.95 * S, 12)
            .rotateX(Math.PI / 2)
            .translate(0, 0, -0.5 * S),
        ]),
      ),
    };
  });
  Object.assign(v, {
    stroke: (stroke / 2) * S,
    long,
    middle,
    pin: drivers[driven],
    cylinders: [-1, 1].map(s => at(s * (half + cylinder[0] * S), cylinder[1] * S, cylinder[2] * S)),
  });
}

/** Quartered cranks: the coupling rods stay level, the main rods swing, the crossheads slide. */
export function moveRods(v, angle) {
  const r = v.wheelRadius;
  for (const { phase, x, main, coupling, rod, cross } of v.rods) {
    const y = Math.cos(angle + phase) * v.stroke;
    const z = Math.sin(angle + phase) * v.stroke;
    const pin = v.pin + z;
    const end = pin - Math.sqrt(v.long ** 2 - y ** 2);
    coupling.position.set(x, r + y, v.middle + z);
    rod.position.set(main, r + y / 2, (pin + end) / 2);
    rod.rotation.x = -Math.atan2(y, pin - end);
    cross.position.set(main, r, end);
  }
}

/** The place of the crew: the back of the boiler, the fire, and the reversing lever beside the seat. */
export function footplate(t, v, { backhead: back, reverser }, S) {
  const sized = Object.fromEntries(Object.entries(back).map(([name, value]) => [name, value * S]));
  backhead(t, v, sized, S);
  v.fire = new THREE.PointLight('#ff7a2a', 0, t.small ? 2 : 6, 2);
  v.fire.position.set(0, sized.floor + 0.5 * S, sized.z + 0.95 * S);
  v.group.add(v.fire);
  if (!reverser) {
    return;
  }
  // Forward for full gear ahead, upright in the middle, back for reverse.
  const pole = new THREE.Group();
  const kit = makeKit();
  const [x, y, z] = reverser.at;
  const foot = makeKit();
  kit.rod(t.m.bright, at(0, 0, 0), at(0, 0.98, 0), 0.02);
  kit.rod(t.paint.red, at(0, 0.98, 0), at(0, 1.14, 0), 0.026);
  kit.rod(t.m.bright, at(0, 0.8, 0.024), at(0, 1.08, 0.032), 0.008);
  kit.done(pole);
  pole.position.set(x, y, z);
  foot.box(t.m.steel, 0.12, 0.22, 0.3, x, y - 0.08, z);
  foot.done(v.group);
  v.group.add(pole);
  v.parts.reverser = pole;
}

/** Someone who sits on the tender of a small engine and drives it. This person is as large as any other. */
export function rider(group, [x, y, z]) {
  const kit = makeKit();
  kit.put(
    peopleMaterial,
    person(seeded(41), { pose: 'sit', child: false, driver: true }).scale(0.98, 0.98, 0.98),
    x,
    y,
    z,
  );
  kit.done(group);
}

// Dials, water glass, regulator, brake handle, valves and fire door. Everything a driver reads lies in front of the left-hand seat, clear of the levers.
// eslint-disable-next-line max-lines-per-function -- TODO: It lists the parts of one thing. Make the fire door, the pipes and the gauges a function each.
function backhead(t, v, { z, centre, r, floor }, S) {
  const kit = makeKit();
  const { box, tube, rod, put } = kit;
  const m = t.m;
  const y = up => centre + up * r;
  const face = z + 0.03 * S;
  const limit = t.small ? 1000 : 1600;
  tube(t.paint.black, r, r, 0.03 * S, 0, centre + 0.02 * S, z, 'z', 48);
  box(t.paint.black, r * 2, r * 1.05, 0.03 * S, 0, centre - r * 0.5, z);
  for (let i = 0; i <= 26; i++) {
    const a = (i / 26) * Math.PI;
    put(
      m.steel,
      new THREE.SphereGeometry(0.017 * S, 8, 6),
      Math.cos(a) * r * 0.94,
      centre + 0.02 * S + Math.sin(a) * r * 0.94,
      face,
    );
  }
  // Steam manifold across the top, with a hand wheel for each pipe.
  tube(m.brass, 0.045 * S, 0.045 * S, r * 0.62, r * 0.42, y(0.62), z + 0.1 * S, 'x', 16);
  [0.18, 0.4, 0.62].forEach((x, i) => {
    rod(m.brass, at(x * r, y(0.62), z + 0.1 * S), at(x * r, y(0.42), z + 0.1 * S), 0.018 * S);
    rod(
      m.brass,
      at(x * r, y(0.42), z + 0.1 * S),
      at(x * r + (i - 1) * 0.1 * S, y(-0.2), face),
      0.014 * S,
    );
    put(
      t.paint.red,
      new THREE.TorusGeometry(0.045 * S, 0.011 * S, 8, 20),
      x * r,
      y(0.5),
      z + 0.17 * S,
    );
    rod(m.bright, at(x * r, y(0.5), z + 0.08 * S), at(x * r, y(0.5), z + 0.18 * S), 0.01 * S);
    rod(
      t.paint.red,
      at(x * r - 0.045 * S, y(0.5), z + 0.17 * S),
      at(x * r + 0.045 * S, y(0.5), z + 0.17 * S),
      0.007 * S,
    );
  });
  // Fire door, in two halves on a slide, with the fire showing between them.
  box(t.paint.fire, 0.42 * S, 0.24 * S, 0.02 * S, 0, floor + 0.62 * S, z + 0.022 * S);
  for (const s of [-1, 1]) {
    box(t.paint.black, 0.19 * S, 0.3 * S, 0.03 * S, s * 0.2 * S, floor + 0.62 * S, z + 0.05 * S);
    rod(
      m.bright,
      at(s * 0.13 * S, floor + 0.55 * S, z + 0.08 * S),
      at(s * 0.13 * S, floor + 0.69 * S, z + 0.08 * S),
      0.011 * S,
    );
  }
  for (const up of [0.46, 0.79]) {
    box(m.steel, 0.86 * S, 0.03 * S, 0.08 * S, 0, floor + up * S, z + 0.04 * S);
  }
  // Water glass between two brass cocks, before a striped plate that makes the level easy to read.
  const gx = -r * 0.36;
  const low = y(-0.18);
  const tall = 0.34 * S;
  const gz = z + 0.115 * S;
  box(m.white, 0.085 * S, tall, 0.056 * S, gx, low + tall / 2, z + 0.036 * S);
  for (const x of [-0.022, 0.022]) {
    box(t.paint.red, 0.012 * S, tall, 0.004 * S, gx + x * S, low + tall / 2, z + 0.066 * S);
  }
  for (const up of [-0.025 * S, tall + 0.025 * S]) {
    tube(m.brass, 0.03 * S, 0.03 * S, 0.06 * S, gx, low + up, gz, 'y', 14);
    rod(m.brass, at(gx, low + up, z), at(gx, low + up, gz), 0.02 * S);
    rod(m.brass, at(gx, low + up, gz), at(gx + 0.075 * S, low + up, gz + 0.02 * S), 0.009 * S);
  }
  const glass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.019 * S, 0.019 * S, tall, 14, 1, true),
    new THREE.MeshPhysicalMaterial({
      color: '#eaf6f6',
      roughness: 0.03,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    }),
  );
  const water = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015 * S, 0.015 * S, 1, 14).translate(0, 0.5, 0),
    new THREE.MeshStandardMaterial({
      color: '#3f7f96',
      roughness: 0.15,
      emissive: '#1d4a58',
      emissiveIntensity: 0.5,
    }),
  );
  glass.position.set(gx, low + tall / 2, gz);
  water.position.set(gx, low, gz);
  v.group.add(glass, water);
  v.parts.water = [water, tall];
  // Levers that move with the controls.
  const lever = new THREE.Group();
  const lk = makeKit();
  lk.rod(m.bright, at(-0.12 * S, 0, 0), at(0.46 * S, 0, 0.03 * S), 0.017 * S);
  lk.rod(t.paint.red, at(0.46 * S, 0, 0.03 * S), at(0.6 * S, 0, 0.04 * S), 0.025 * S);
  lk.tube(m.brass, 0.05 * S, 0.05 * S, 0.06 * S, 0, 0, -0.01 * S, 'z', 18);
  lk.done(lever);
  lever.position.set(r * 0.1, y(0.12), z + 0.2 * S);
  v.group.add(lever);
  v.parts.regulator = lever;
  tube(m.brass, 0.035 * S, 0.045 * S, 0.2 * S, r * 0.1, y(0.12), z + 0.1 * S, 'z', 16);
  const brake = new THREE.Group();
  const bk = makeKit();
  bk.rod(m.brass, at(0, 0, 0), at(0, 0.17 * S, 0.02 * S), 0.013 * S);
  bk.put(m.sleeper, new THREE.SphereGeometry(0.026 * S, 14, 10), 0, 0.185 * S, 0.02 * S);
  bk.done(brake);
  brake.position.set(-r * 0.74, y(0.06), z + 0.17 * S);
  v.group.add(brake);
  v.parts.brakeHandle = brake;
  tube(m.brass, 0.05 * S, 0.06 * S, 0.18 * S, -r * 0.74, y(0.06), z + 0.09 * S, 'z', 18);
  rod(
    m.brass,
    at(-r * 0.74, y(0.04), z + 0.06 * S),
    at(-r * 0.74, y(-0.95), z + 0.06 * S),
    0.018 * S,
  );
  const add = (name, size, x, up, options) => {
    const gauge = new Gauge(size * S, { night: t.night, ...options });
    gauge.group.position.set(x * r, y(up), z + 0.1 * S);
    v.group.add(gauge.group);
    (v.gauges ??= {})[name] = gauge;
    tube(m.brass, size * S * 1.02, size * S * 0.9, 0.09 * S, x * r, y(up), z + 0.05 * S, 'z', 30);
    rod(
      m.brass,
      at(x * r, y(up) - size * 0.9 * S, z + 0.05 * S),
      at(x * r * 0.9, y(up) - size * S - 0.1 * S, face),
      0.011 * S,
    );
  };
  add('boiler', 0.155, -0.13, 0.74, {
    label: 'Boiler',
    unit: 'kPa',
    max: limit,
    every: limit / 4,
    red: t.small ? 758 : 1207,
  });
  add('brake', 0.125, -0.58, 0.55, {
    label: 'Brake',
    unit: 'kPa',
    max: 800,
    every: 200,
    twin: true,
  });
  add('speed', 0.12, -0.13, 0.32, {
    label: 'Speed',
    unit: 'km/h',
    max: t.small ? 25 : 100,
    every: t.small ? 5 : 20,
  });
  kit.done(v.body);
}
