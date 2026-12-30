// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The driver's place: the driver, the headlight, the desk with its dials and levers, and what they show.

import * as THREE from 'three';
import { Gauge } from '../gauges.js';
import { peopleMaterial, person } from '../people.js';
import { seeded } from '../random.js';
import { DriverScreen } from './screen.js';
import { at, makeKit } from './shapes.js';

/** A person at the controls of a full-size engine. */
export function addDriver(trains, v, [x, seat, z]) {
  if (trains.small) {
    return;
  }
  const kit = makeKit();
  kit.put(
    peopleMaterial,
    person(seeded(v.train * 7 + 3), { pose: 'sit', child: false, driver: true }),
    x,
    seat,
    z,
  );
  const group = kit.done(new THREE.Group());
  v.group.add(group);
  v.driverFigure = group;
}

export function addHeadlight(trains, v, y, front) {
  if (!v.driven) {
    return;
  }
  const light = new THREE.SpotLight(
    '#ffe9c0',
    trains.night ? (trains.small ? 90 : 5200) : 0,
    trains.small ? 45 : 420,
    trains.small ? 0.42 : 0.2,
    0.55,
    1.6,
  );
  light.position.set(0, y, -front - 0.1);
  light.target.position.set(0, trains.small ? 0 : -1, -front - (trains.small ? 14 : 130));
  v.group.add(light, light.target);
  v.light = light;
  light.userData.full = trains.small ? 90 : 5200;
}

const TILT = -0.42; // the instruments lean back towards the driver

/** The instruments of a modern cab: one screen. */
function addScreen(inside, { night, x, y, z }, { topPull, notches }) {
  const screen = new DriverScreen(0.9, {
    topSpeed: 120,
    topPull,
    topPressure: 7e5,
    notches,
    night,
  });
  screen.mesh.position.set(x, y + 0.03, z - 0.01);
  screen.mesh.rotation.x = TILT;
  inside.add(screen.mesh);
  return screen;
}

/** The instruments of an older cab: a row of dials. */
function addDials(inside, { night, x, y, z }, { topPull }) {
  const dials = {
    speed: { label: 'Speed', unit: 'km/h', max: 120, every: 20 },
    brake: { label: 'Brake', unit: 'kPa', max: 800, every: 200, twin: true },
    force: { label: 'Pull', unit: 'kN', max: topPull, every: topPull / 4 },
    engine: { label: 'Engine', unit: 'x100 rpm', max: 20, every: 4 },
  };
  const gauges = {};
  Object.entries(dials).forEach(([name, options], i) => {
    const gauge = new Gauge(0.115, { ...options, night });
    gauge.group.position.set(x - 0.4 + i * 0.29, y, z);
    gauge.group.rotation.x = TILT;
    inside.add(gauge.group);
    gauges[name] = gauge;
  });
  return gauges;
}

/** Inside a diesel: desk, dials, levers, side walls, roof, wipers. Shown only from the driver's seat. */
// eslint-disable-next-line max-lines-per-function -- TODO: It lists the parts of one thing. Describe the cab as a list of parts in the look of the vehicle, as its outside is.
export function addDesk(
  trains,
  v,
  { eye, front, floor, wide, roof, pillar = false, screen = false, keep = false },
) {
  if (!v.driven) {
    v.eye = eye;
    return;
  }
  const kit = makeKit();
  const { box, tube, rod } = kit;
  const m = trains.m;
  const inside = new THREE.Group();
  const wall = new THREE.MeshStandardMaterial({ color: '#8d9a8c', roughness: 0.75 });
  const dark = new THREE.MeshStandardMaterial({ color: '#2c3231', roughness: 0.6 });
  const back = eye.z + 1.05;
  const long = back - front;
  const mid = (front + back) / 2;
  box(dark, wide, 0.05, long, 0, floor, mid);
  box(wall, wide, 0.05, long, 0, roof + 0.02, mid);
  box(wall, wide, roof - floor, 0.06, 0, (roof + floor) / 2, back);
  for (const s of [-1, 1]) {
    box(wall, 0.06, 1.2, long, (s * wide) / 2, floor + 0.6, mid);
    box(wall, 0.06, 0.28, long, (s * wide) / 2, roof - 0.12, mid);
    for (const z of [front + 0.06, mid, back - 0.05]) {
      box(wall, 0.07, roof - floor, 0.1, (s * wide) / 2, (roof + floor) / 2, z);
    }
  }
  box(wall, wide, 0.98, 0.07, 0, floor + 0.49, front + 0.04);
  box(wall, wide, 0.2, 0.07, 0, roof - 0.08, front + 0.04);
  if (pillar) {
    box(wall, 0.09, roof - floor, 0.09, 0, (roof + floor) / 2, front + 0.04);
  } else {
    box(wall, 0.07, roof - floor, 0.08, 0, (roof + floor) / 2, front + 0.04);
  }
  const x = eye.x;
  const deskZ = front + 0.36;
  const deskY = floor + 0.96;
  box(dark, 1.35, 0.06, 0.6, x + 0.06, deskY, deskZ, [0.2, 0, 0]);
  box(dark, 1.35, 0.92, 0.5, x + 0.06, floor + 0.46, deskZ - 0.04);
  const binnacle = screen
    ? new THREE.BoxGeometry(0.98, 0.4, 0.14)
    : new THREE.BoxGeometry(1.28, 0.34, 0.14);
  binnacle.rotateX(TILT);
  kit.put(dark, binnacle, screen ? x : x + 0.05, deskY + (screen ? 0.215 : 0.2), deskZ - 0.14);
  for (let i = 0; i < 10; i++) {
    tube(
      i % 4 === 0 ? trains.paint.red : m.bright,
      0.013,
      0.013,
      0.03,
      x - 0.4 + i * 0.09,
      deskY + 0.06,
      deskZ + 0.18,
      'y',
      10,
    );
  }
  tube(m.steel, 0.02, 0.02, 0.35, wide * 0.3, floor + 1.15, front + 0.35, 'y', 12);
  tube(trains.paint.red, 0.16, 0.16, 0.03, wide * 0.3, floor + 1.33, front + 0.35, 'y', 24);
  box(trains.paint.seat, 0.5, 0.1, 0.5, x, eye.y - 0.82, eye.z + 0.18);
  box(trains.paint.seat, 0.5, 0.62, 0.1, x, eye.y - 0.45, eye.z + 0.44);
  // The wiper is parked upright at the outer edge of the driver's window, clear of the track ahead.
  const side = Math.sign(x) || 1;
  const edge = side * (wide / 2 - 0.12);
  rod(
    trains.paint.black,
    at(edge, roof - 0.2, front + 0.015),
    at(edge - side * 0.03, floor + 1.16, front - 0.01),
    0.01,
  );
  kit.done(inside);
  inside.traverse(o => {
    o.castShadow = false;
  });
  const lever = (px, colour) => {
    const g = new THREE.Group();
    const k2 = makeKit();
    k2.rod(m.bright, at(0, 0, 0), at(0, 0.2, 0), 0.013);
    k2.put(
      new THREE.MeshStandardMaterial({ color: colour, roughness: 0.4 }),
      new THREE.SphereGeometry(0.032, 14, 10),
      0,
      0.22,
      0,
    );
    k2.done(g);
    g.position.set(px, deskY + 0.03, deskZ + 0.06);
    inside.add(g);
    return g;
  };
  v.parts.throttle = lever(x - 0.5, '#161616');
  v.parts.trainBrake = lever(x + 0.5, '#b3261e');
  const pull = Math.max(1, Math.ceil(v.maxForce / 2e5)) * 200; // a dial with a little room above the most that this engine pulls
  const face = { night: trains.night, x, y: deskY + 0.235, z: deskZ - 0.055 };
  if (screen) {
    v.screen = addScreen(inside, face, { topPull: pull, notches: v.notches });
  } else {
    v.gauges = addDials(inside, face, { topPull: pull });
  }
  const lamp = new THREE.PointLight('#ffe2b0', trains.night ? 0.35 : 0, 3, 2);
  lamp.position.set(0, roof - 0.2, mid);
  lamp.userData.full = lamp.intensity;
  lamp.intensity = 0;
  v.group.add(lamp);
  v.cabLamp = lamp;
  inside.visible = false;
  v.group.add(inside);
  v.inside = inside;
  v.eye = eye;
  v.keepBody = keep;
}

/** Shows a cab from the inside, or puts the outside back. The lamp is dimmed, never hidden: all shaders are made again when the number of lamps changes. */
export function showInside(vehicle, inside) {
  if (vehicle.cabLamp) {
    vehicle.cabLamp.intensity = inside ? vehicle.cabLamp.userData.full : 0;
  }
  if (vehicle.inside) {
    vehicle.inside.visible = inside;
    vehicle.body.visible = !inside;
  }
  if (vehicle.driverFigure) {
    vehicle.driverFigure.visible = !inside;
  }
}

/** Moves the dials and levers to what the engine reports. */
export function showReadings(trains, v, s) {
  const g = v.gauges ?? {};
  const { parts } = v;
  const speed = Math.abs(s.speed) * 3.6;
  g.speed?.set(speed);
  g.brake?.set(s.brakePipe / 1000, s.brakeCylinder / 1000);
  g.force?.set(Math.abs(s.force) / 1000);
  g.engine?.set(s.engineSpeed / 100);
  g.boiler?.set(s.boilerPressure / 1000);
  if (v.inside?.visible) {
    v.screen?.show(s);
  }
  if (parts.throttle) {
    parts.throttle.rotation.x = 0.5 - s.throttle / 100;
  }
  if (parts.trainBrake) {
    parts.trainBrake.rotation.x = 0.5 - s.trainBrake / 100;
  }
  if (parts.regulator) {
    parts.regulator.rotation.z = -0.55 + (s.throttle / 100) * 1.1;
  }
  if (parts.brakeHandle) {
    parts.brakeHandle.rotation.z = 0.7 - (s.trainBrake / 100) * 1.6;
  }
  if (parts.reverser) {
    parts.reverser.rotation.x = (-0.5 * s.reverser * Math.abs(s.cutoff)) / 75;
  }
  if (parts.water) {
    parts.water[0].scale.y = Math.max(0.01, Math.min(1, s.waterLevel)) * parts.water[1];
  }
  if (v.fire) {
    v.fire.intensity =
      (0.8 + Math.sin(s.time * 11) * 0.12 + Math.sin(s.time * 17.3) * 0.1) *
      s.fire *
      (trains.small ? 0.2 : 2.2) *
      (trains.night ? 1 : 0.5);
  }
}
