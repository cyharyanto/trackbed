// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// A farm beside the line: a house with a veranda under an iron roof, its water tank, a machine shed with hay, a windmill that fills a trough,
// fences and the road to it all. farmSites decides where. In a kit x is to the right, and -z is ahead, towards the track.

import * as THREE from 'three';
import { person } from '../people.js';
import { closestTrack } from '../land/farms.js';
import { stringFence } from './fences.js';

const FLOOR = 0.5; // metres: the house stands on stumps
const HOUSES = [
  { wide: 10.4, deep: 6.6, high: 2.9, veranda: 2.3 },
  { wide: 13, deep: 7.2, high: 3, veranda: 2.1 },
  { wide: 8.8, deep: 6.2, high: 2.8, veranda: 2.5 },
];
const SHEDS = [
  { wide: 12, deep: 6.6, eaves: 3.3, ridge: 4.7 },
  { wide: 9, deep: 7, eaves: 3.6, ridge: 5.1 },
  { wide: 16, deep: 6.8, eaves: 3.4, ridge: 4.8 },
];
const MILL = 8.5; // metres to the hub
const VANES = 18;
const STRAW = '#b59a5c';

/** The place that lies so far to the right of a farm's house and ahead of it. Every other farm has left and right exchanged. */
const beside = ({ x, z, heading, hand }, right, ahead) => [
  x + Math.cos(heading) * right * hand + Math.sin(heading) * ahead,
  z + Math.sin(heading) * right * hand - Math.cos(heading) * ahead,
];

/** A flat sheet of iron between corners, given around its edge from the lower left. Its ridges run up the slope. */
function sheet(corners, tile = 1.6) {
  const [a, b] = corners;
  const along = new THREE.Vector3().subVectors(b, a).normalize();
  const normal = new THREE.Vector3()
    .crossVectors(along, new THREE.Vector3().subVectors(corners[2], a))
    .normalize();
  const up = new THREE.Vector3().crossVectors(normal, along);
  const position = [];
  const uv = [];
  for (let i = 1; i < corners.length - 1; i++) {
    for (const p of [a, corners[i], corners[i + 1]]) {
      const from = new THREE.Vector3().subVectors(p, a);
      position.push(p.x, p.y, p.z);
      uv.push(from.dot(along) / tile, from.dot(up) / tile);
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  shape.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  shape.computeVertexNormals();
  return shape;
}

const at = (x, y, z) => new THREE.Vector3(x, y, z);

/** Four slopes that rise from a rectangle to a smaller one, or to a ridge. Each is [half width, height, half depth]. */
function hippedRoof(add, material, [w, y, d], [W, Y, D]) {
  const low = [at(-w, y, d), at(w, y, d), at(w, y, -d), at(-w, y, -d)];
  const high = [at(-W, Y, D), at(W, Y, D), at(W, Y, -D), at(-W, Y, -D)];
  for (let i = 0; i < 4; i++) {
    const n = (i + 1) % 4;
    const top = high[n].distanceTo(high[i]) < 0.01 ? [high[i]] : [high[n], high[i]];
    add(material, sheet([low[i], low[n], ...top]));
  }
}

function verandaOf(kit, m, wide, deep) {
  const { box } = kit;
  box(m.boards, wide * 2, 0.1, deep * 2, 0, FLOOR - 0.05, 0);
  const edge = [];
  // Six posts to a side leave the stair free in the middle.
  for (let i = 0; i < 6; i++) {
    edge.push([(i / 2.5 - 1) * wide, -deep], [(i / 2.5 - 1) * wide, deep]);
  }
  for (let i = 1; i < 4; i++) {
    edge.push([-wide, (i / 2 - 1) * deep], [wide, (i / 2 - 1) * deep]);
  }
  for (const [x, z] of edge) {
    const [px, pz] = [x * 0.985, z * 0.98];
    box(m.white, 0.1, 2.25, 0.1, px, FLOOR + 1.1, pz);
    box(m.sleeper, 0.18, 0.9, 0.18, px, FLOOR - 0.5, pz);
  }
  for (const s of [-1, 1]) {
    box(m.white, wide * 2, 0.16, 0.06, 0, FLOOR + 2.12, s * deep * 0.98);
    box(m.white, 0.06, 0.16, deep * 2, s * wide * 0.985, FLOOR + 2.12, 0);
  }
  for (const [x, z] of [-0.6, -0.2, 0.2, 0.6].flatMap(at =>
    [-0.4, 0.1, 0.5].map(back => [at, back]),
  )) {
    box(m.sleeper, 0.22, 0.9, 0.22, x * wide, FLOOR - 0.5, z * deep);
  }
  // The stair: two side boards that lean on the veranda, and three treads between them.
  for (const s of [-1, 1]) {
    box(m.boards, 0.06, 0.24, 1.12, s * 0.86, FLOOR - 0.3, -deep - 0.45, {
      turnX: -Math.atan2(0.48, 0.9),
    });
  }
  for (let i = 0; i < 3; i++) {
    box(m.boards, 1.7, 0.08, 0.3, 0, FLOOR - 0.04 - (i + 0.5) * 0.16, -deep - 0.15 - i * 0.3);
  }
}

/** Walls of boards that lap over each other, each leaning out a little at its foot. */
function weatherboards({ box }, paint, { wide, deep, high }) {
  const each = 0.18;
  const count = Math.round(high / each);
  box(paint, wide - 0.06, high, deep - 0.06, 0, FLOOR + high / 2, 0);
  for (let i = 0; i < count; i++) {
    const y = FLOOR + (i + 0.5) * (high / count);
    for (const s of [-1, 1]) {
      box(paint, wide, each * 1.12, 0.02, 0, y, (s * deep) / 2 - s * 0.022, { turnX: -s * 0.13 });
      box(paint, 0.02, each * 1.12, deep, (s * wide) / 2 - s * 0.022, y, 0, { turnZ: s * 0.13 });
    }
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      box(paint, 0.12, high, 0.12, (sx * wide) / 2, FLOOR + high / 2, (sz * deep) / 2);
    }
  }
}

function openings(kit, site, { wide, deep }, paints) {
  const { box } = kit;
  const framed = (x, z, w, h, y, along) => {
    const size = (extra, thick) =>
      along ? [thick, h + extra, w + extra] : [w + extra, h + extra, thick];
    box(site.m.white, ...size(0.16, 0.08), x, FLOOR + y, z);
    box(site.window, ...size(0, 0.12), x, FLOOR + y, z);
    box(site.m.white, ...(along ? [0.14, 0.04, w] : [w, 0.04, 0.14]), x, FLOOR + y, z);
  };
  const places = wide > 12 ? [0.2, 0.38] : [0.3];
  for (const s of [-1, 1]) {
    for (const place of places) {
      framed(s * wide * place, -deep / 2, 1.1, 1.6, 1.35, false);
      framed(s * wide * place, deep / 2, 1.1, 1.1, 1.6, false);
    }
    framed((s * wide) / 2, 0, 1.1, 1.3, 1.5, true);
  }
  // The door: a frame, four panels and a handle.
  box(site.m.white, 1.08, 2.16, 0.08, 0, FLOOR + 1.06, -deep / 2);
  box(paints.door, 0.92, 2.06, 0.13, 0, FLOOR + 1.03, -deep / 2);
  for (const s of [-1, 1]) {
    for (const [y, h] of [
      [0.5, 0.6],
      [1.42, 0.9],
    ]) {
      box(paints.panel, 0.3, h, 0.02, s * 0.2, FLOOR + y, -deep / 2 - 0.065);
    }
  }
  box(site.m.bright, 0.05, 0.05, 0.08, 0.38, FLOOR + 1, -deep / 2 - 0.08);
}

function house(site, farm, paints) {
  const { m, land } = site;
  const { x, z, heading, floor } = farm;
  site.making = 'a farmhouse';
  const kit = site.kit(x, floor, z, -heading);
  const { box, add } = kit;
  const { wide, deep, high, veranda } = farm.house;
  const [w, d] = [wide / 2 + veranda, deep / 2 + veranda];
  weatherboards(kit, paints.wall, farm.house);
  openings(kit, site, farm.house, paints);
  verandaOf(kit, { ...m, boards: paints.floor, sleeper: paints.post }, w, d);
  const top = FLOOR + high;
  hippedRoof(
    add,
    paints.roof,
    [w + 0.25, FLOOR + 2.2, d + 0.25],
    [wide / 2 - 0.02, top - 0.1, deep / 2 - 0.02],
  );
  hippedRoof(
    add,
    paints.roof,
    [wide / 2 + 0.35, top - 0.06, deep / 2 + 0.35],
    [(wide - deep) / 2, top + 2.1, 0.001],
  );
  box(m.roof, wide - deep + 0.3, 0.1, 0.22, 0, top + 2.1, 0);
  box(m.brick, 0.75, 3.1, 0.75, -farm.hand * wide * 0.3, top + 1.1, 0.9);
  // Rain from the roof runs through a pipe into the tank.
  const { hand } = farm;
  const tank = [hand * (w + 2.3), d - 1.2];
  box(m.platformEdge, 3.3, 0.9, 3.3, tank[0], 0.05, tank[1]);
  add(paints.tank, new THREE.CylinderGeometry(1.45, 1.45, 2, 26), tank[0], 1.5, tank[1]);
  box(m.steel, 1.1, 0.09, 0.09, hand * (w + 0.75), FLOOR + 2.18, tank[1]);
  box(m.steel, 0.09, 0.3, 0.09, hand * (w + 1.26), FLOOR + 2.05, tank[1]);
  if (farm.random() < 0.6) {
    const place = (farm.random() - 0.5) * wide;
    site.crowd(kit, [[person(farm.random, { child: false }), place, FLOOR, -d + 0.8, 0.3]]);
  }
  kit.done();
  site.lamps.push([kit, 0, FLOOR + 2, -deep / 2 - 0.4]);
  site.stands.push({ name: 'the farmhouse', x, y: floor, z });
  land.keepClear.push([x, z, 17]); // the grass around the house is kept short, for fear of snakes and fire
}

/** A machine shed of iron under a gable, open to the yard, with round bales of hay. */
function shed(site, farm, paints) {
  const { land } = site;
  const { wide, deep, eaves, ridge } = farm.shed;
  const [x, z] = beside(farm, -15 - wide / 2, -9);
  site.making = 'a farm shed';
  const kit = site.kit(x, farm.floor, z, -farm.heading);
  const { box, add } = kit;
  const [w, d] = [wide / 2, deep / 2];
  const bays = Math.round(wide / 4);
  for (let i = 0; i <= bays; i++) {
    const px = (i / bays - 0.5) * (wide - 0.2);
    box(paints.post, 0.2, eaves + 0.4, 0.2, px, eaves / 2 - 0.2, -d + 0.1);
    box(paints.post, 0.2, eaves + 0.4, 0.2, px, eaves / 2 - 0.2, d - 0.1);
  }
  box(paints.post, wide, 0.22, 0.1, 0, eaves - 0.08, -d + 0.1);
  add(paints.shed, sheet([at(w, 0, d), at(-w, 0, d), at(-w, eaves, d), at(w, eaves, d)]));
  for (const s of [-1, 1]) {
    const end = [
      at(s * w, 0, -d),
      at(s * w, 0, d),
      at(s * w, eaves, d),
      at(s * w, ridge, 0),
      at(s * w, eaves, -d),
    ];
    add(paints.shed, sheet(end));
  }
  const over = 0.35;
  const fall = ((ridge - eaves) / d) * over;
  for (const s of [-1, 1]) {
    const [a, b] = [s * (w + over), -s * (w + over)];
    const low = eaves - fall + 0.05;
    add(
      paints.roof,
      sheet([
        at(a, low, s * (d + over)),
        at(b, low, s * (d + over)),
        at(b, ridge + 0.05, 0),
        at(a, ridge + 0.05, 0),
      ]),
    );
  }
  const side = farm.hand * (w - 2.4);
  for (const [px, py, pz] of [
    [-0.72, 0.72, 1.2],
    [0.72, 0.72, 1.2],
    [0, 1.96, 1.2],
    [-0.4, 0.72, -0.2],
  ].slice(0, 2 + Math.floor(farm.random() * 3))) {
    add(
      paints.straw,
      new THREE.CylinderGeometry(0.72, 0.72, 1.25, 20).rotateX(Math.PI / 2),
      side + px,
      py,
      pz,
    );
  }
  kit.done();
  site.stands.push({ name: 'the farm shed', x, y: farm.floor, z });
  land.keepClear.push([x, z, wide / 2 + 3.5]);
}

/** Washing on a rotary line behind the house, and the ute by the shed. */
function yard(site, farm, paints) {
  const { m, land } = site;
  const [x, z] = beside(farm, 5, -13.5);
  site.making = 'a clothesline';
  const line = site.kit(x, land.height(x, z), z, 0.4);
  line.add(m.bright, new THREE.CylinderGeometry(0.035, 0.035, 2.6, 8), 0, 0.9, 0);
  const cloths = ['#d9d9d2', '#b7483a', '#4f6f93', '#d8c37a', '#e6e2d6'].map(colour => {
    const cloth = m.white.clone();
    cloth.color?.set(colour);
    cloth.side = THREE.DoubleSide;
    return cloth;
  });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * 2 * Math.PI;
    line.add(
      m.bright,
      strut(at(0, 1.75, 0), at(Math.sin(a) * 1.8, 2.05, Math.cos(a) * 1.8), 0.018),
    );
    const b = a + Math.PI / 4;
    const half = 1.8 * Math.SQRT1_2;
    line.add(
      m.bright,
      new THREE.BoxGeometry(half * 2, 0.012, 0.012).translate(0, 2.05, half).rotateY(b),
    );
    for (const s of [-0.7, 0.1, 0.75]) {
      if (farm.random() < 0.7) {
        const [w, h] = [0.35 + farm.random() * 0.35, 0.5 + farm.random() * 0.5];
        const cloth = new THREE.PlaneGeometry(w, h).translate(s, 2.05 - h / 2, half).rotateY(b);
        line.add(cloths[Math.floor(farm.random() * cloths.length)], cloth);
      }
    }
  }
  line.done();
  land.keepClear.push([x, z, 2]);
  ute(site, farm, paints);
}

function ute(site, farm, paints) {
  const { m, land } = site;
  const [x, z] = beside(farm, -12 - farm.random() * 7, 4 + farm.random() * 3);
  site.making = 'a ute';
  const kit = site.kit(x, land.height(x, z), z, -farm.heading + farm.random() * 6.28);
  const { box, add } = kit;
  box(paints.ute, 1.76, 0.42, 4.9, 0, 0.72, 0);
  for (const s of [-1, 1]) {
    // Dark lines around the door, its handle, and the pillar between the windows.
    for (const pz of [-1.12, 0.42]) {
      box(m.steel, 0.012, 0.44, 0.018, s * 0.882, 0.75, pz);
    }
    box(m.steel, 0.02, 0.03, 0.14, s * 0.885, 0.86, 0.28);
    box(paints.ute, 0.06, 0.46, 0.07, s * 0.77, 1.18, -0.3, { turnZ: s * 0.14 });
    for (const end of [-1.5, 1.45]) {
      add(
        m.steel,
        new THREE.CylinderGeometry(0.42, 0.42, 0.03, 24).rotateZ(Math.PI / 2),
        s * 0.872,
        0.44,
        end,
      );
    }
  }
  box(paints.ute, 1.7, 0.14, 1.25, 0, 0.98, -1.72);
  add(paints.ute, cabin(1.6, 0.62, 1.72, 0.34), 0, 0.92, -0.32);
  add(m.glass, cabin(1.63, 0.44, 1.62, 0.26), 0, 1.0, -0.32);
  for (const s of [-1, 1]) {
    box(m.bright, 0.05, 0.34, 1.95, s * 0.88, 1.06, 1.45);
    for (const end of [-1.5, 1.45]) {
      add(
        m.steel,
        new THREE.CylinderGeometry(0.34, 0.34, 0.2, 20).rotateZ(Math.PI / 2),
        s * 0.79,
        0.34,
        end,
      );
      add(
        m.bright,
        new THREE.CylinderGeometry(0.2, 0.2, 0.21, 14).rotateZ(Math.PI / 2),
        s * 0.795,
        0.34,
        end,
      );
    }
    box(m.white, 0.3, 0.16, 0.06, s * 0.62, 0.8, -2.45);
  }
  box(m.bright, 1.8, 0.34, 0.05, 0, 1.06, 2.42);
  box(m.bright, 1.8, 0.05, 1.95, 0, 0.94, 1.45);
  box(m.steel, 1.7, 0.18, 0.14, 0, 0.52, -2.46);
  kit.done();
  land.keepClear.push([x, z, 2.6]);
}

/** A cabin that narrows towards its roof: width, height, length, and how far each end leans in. */
function cabin(wide, high, long, lean) {
  const shape = new THREE.BoxGeometry(wide, high, long).translate(0, high / 2, 0);
  const p = shape.attributes.position;
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) > high / 2) {
      p.setXYZ(i, p.getX(i) * 0.88, p.getY(i), p.getZ(i) - Math.sign(p.getZ(i)) * lean);
    }
  }
  shape.computeVertexNormals();
  return shape;
}

/** The tower stands at the trough of the first herd, which drinks what it pumps. Returns the wheel, which turns in the wind. */
function windmill(site, { x, z, spread }, farm) {
  const { m, land } = site;
  const [px, pz] = [x + farm.inland[0] * spread * 0.55, z + farm.inland[1] * spread * 0.55];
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

function strut(from, to, radius) {
  const along = new THREE.Vector3().subVectors(to, from);
  return new THREE.CylinderGeometry(radius, radius, along.length(), 6)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(at(0, 1, 0), along.normalize()))
    .translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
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

/** Wire along the railway and back into the land, so that the herds stay where they are. */
function fencing(site, farm, track) {
  const { inland } = farm;
  const [ax, , az] = farm.track;
  const lane = [];
  for (let s = -240; s <= 240; s += 4) {
    const [px, , pz] = closestTrack(track, ax - inland[1] * s, az + inland[0] * s);
    const [ox, oz] = [ax - inland[1] * s - px, az + inland[0] * s - pz];
    const off = ox * inland[0] + oz * inland[1];
    const out = off > 0 ? 11 : 11 - off;
    lane.push([ax - inland[1] * s + inland[0] * out, az + inland[0] * s + inland[1] * out]);
  }
  const back = ([x, z]) =>
    Array.from({ length: 45 }, (_, i) => [x + inland[0] * i * 4, z + inland[1] * i * 4]);
  return stringFence(site, [lane, back(lane[0]), back(lane.at(-1))]);
}

function road(land, farm) {
  const [x, z] = beside(farm, 4, 12);
  const [tx, tz] = farm.road;
  const long = Math.hypot(tx - x, tz - z);
  for (let s = 0; s <= long; s += 1.6) {
    const t = s / long;
    const sway = Math.sin(t * Math.PI) * Math.min(26, long * 0.12);
    const px = x + (tx - x) * t - ((tz - z) / long) * sway;
    const pz = z + (tz - z) * t + ((tx - x) / long) * sway;
    if (land.nearest(px, pz).distance > 9) {
      land.keepClear.push([px, pz, 1.7, 'path']);
    }
  }
  // Bare earth between the house and the shed, where people walk and turn.
  for (const [right, ahead, wide] of [
    [-6, 11, 4],
    [-13, 7, 5],
    [-20, 1, 6],
  ]) {
    land.keepClear.push([...beside(farm, right, ahead), wide, 'path']);
  }
}

/** Poles that bring electricity along the farm's road, with a wire that sags between them. */
function power(site, farm, paints) {
  const { m, land } = site;
  const [hx, hz] = beside(farm, 9, -8);
  const [tx, tz] = farm.road;
  const long = Math.hypot(tx - hx, tz - hz);
  const way = [(tx - hx) / long, (tz - hz) / long];
  const tops = [];
  for (let s = 0; s <= Math.min(long, 420); s += 52) {
    const [x, z] = [hx + way[0] * s - way[1] * 6, hz + way[1] * s + way[0] * 6];
    if (land.nearest(x, z).distance < 14 || land.isWet(x, z)) {
      break;
    }
    site.making = 'a power pole';
    const kit = site.kit(x, land.height(x, z), z, -Math.atan2(way[0], -way[1]));
    kit.add(paints.post, new THREE.CylinderGeometry(0.11, 0.17, 9, 10), 0, 3.9, 0);
    kit.box(paints.post, 1.7, 0.11, 0.09, 0, 7.9, 0.1);
    for (const across of [-0.7, 0.7]) {
      kit.box(m.white, 0.06, 0.14, 0.06, across, 8, 0.1);
    }
    kit.done();
    land.keepClear.push([x, z, 1.5]);
    tops.push(at(x, land.height(x, z) + 8.05, z));
  }
  if (tops.length) {
    const [x, z] = beside(farm, farm.house.wide * 0.3, -farm.house.deep / 2);
    service(site, tops[0], at(x, farm.floor + FLOOR + farm.house.high + 0.35, z));
  }
  wires(site, tops, way);
}

/** The line from the last pole to a bracket on the roof of the house. */
function service(site, pole, roof) {
  site.making = 'the line to a house';
  const kit = site.kit(0, 0, 0);
  const foot = roof.clone().add(at(0, -0.5, 0));
  const top = roof.clone().add(at(0, 0.6, 0));
  kit.add(site.m.bright, strut(foot, top, 0.03));
  const place = t =>
    pole
      .clone()
      .lerp(top, t)
      .add(at(0, -4 * 0.35 * t * (1 - t), 0));
  for (let k = 0; k < 6; k++) {
    kit.add(site.m.steel, strut(place(k / 6), place((k + 1) / 6), 0.014));
  }
  kit.done({ shadow: false });
}

/** A low fence around the house, with a gap for the gate where the road comes in. It keeps the herds off the veranda. */
function yardFence(site, farm) {
  const { wide, deep, veranda } = farm.house;
  const [w, d] = [wide / 2 + veranda, deep / 2 + veranda];
  const [left, right, front, back] = [-w - 4, w + 6, d + 6, -d - 9];
  const side = (from, to) => {
    const steps = Math.max(1, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / 2.6));
    return Array.from({ length: steps + 1 }, (_, i) =>
      beside(
        farm,
        from[0] + ((to[0] - from[0]) * i) / steps,
        from[1] + ((to[1] - from[1]) * i) / steps,
      ),
    );
  };
  stringFence(
    site,
    [
      side([2, front], [left, front]),
      side([left, front], [left, back]),
      side([left, back], [right, back]),
      side([right, back], [right, front]),
      side([right, front], [6, front]),
    ],
    { low: true },
  );
}

function wires(site, tops, [wx, wz]) {
  site.making = 'a power line';
  const kit = site.kit(0, 0, 0);
  for (let i = 1; i < tops.length; i++) {
    for (const across of [-0.7, 0.7]) {
      const place = t => {
        const p = tops[i - 1].clone().lerp(tops[i], t);
        return p.add(at(-wz * across, -4 * 0.9 * t * (1 - t), wx * across));
      };
      for (let k = 0; k < 8; k++) {
        kit.add(site.m.steel, strut(place(k / 8), place((k + 1) / 8), 0.012));
      }
    }
  }
  if (tops.length > 1) {
    kit.done({ shadow: false });
  }
}

/** The ground is made level where the house and the shed stand. Do this before any ground is drawn. */
function levelYard(land, farm) {
  const pick = list => list[Math.floor(farm.random() * list.length)];
  farm.house = pick(HOUSES);
  farm.shed = pick(SHEDS);
  farm.hand = farm.random() < 0.5 ? -1 : 1;
  farm.floor = land.natural(farm.x, farm.z);
  const [x, z] = beside(farm, -9, -3);
  const place = { long: 25, wide: 14 };
  land.level.push({
    name: 'the farm',
    x,
    z,
    y: farm.floor + land.drop,
    ux: Math.cos(farm.heading),
    uz: Math.sin(farm.heading),
    ...place,
    solid: { off: 0, long: place.long - 6, wide: place.wide - 5 },
    reach: Math.hypot(place.long, place.wide) + 64,
  });
}

/** Paints of one farm, drawn from those that the landscape file offers. */
function paintsOf({ m }, { walls, roofs }, random) {
  const pick = list => list[Math.floor(random() * list.length)];
  const painted = (material, colour) => {
    const copy = material.clone();
    copy.color?.set(colour);
    return copy;
  };
  const wall = painted(m.white, pick(walls));
  return {
    wall,
    roof: painted(m.roof, pick(roofs)),
    shed: painted(m.roof, '#9aa09d'),
    tank: painted(m.roof, '#a9b0ae'),
    straw: painted(m.white, STRAW),
    post: painted(m.white, '#5a5047'),
    ...doorOf(pick(['#3e5a4c', '#7a3328', '#33465c', '#8a7a55']), painted, m),
    floor: painted(m.white, '#8d8272'),
    ute: painted(m.white, pick(['#e9e9e4', '#8f9a9c', '#a33a2c', '#c9bd98'])),
  };
}

const doorOf = (colour, painted, { white }) => ({
  door: painted(white, colour),
  panel: painted(white, `#${new THREE.Color(colour).multiplyScalar(0.72).getHexString()}`),
});

/** Builds the farms and returns the wheels of their windmills. */
export function farms(site, sites, track, spec) {
  sites.forEach(farm => levelYard(site.land, farm));
  return sites.flatMap(farm => {
    const paints = paintsOf(site, spec, farm.random);
    house(site, farm, paints);
    shed(site, farm, paints);
    yard(site, farm, paints);
    road(site.land, farm);
    power(site, farm, paints);
    fencing(site, farm, track);
    yardFence(site, farm);
    return farm.herds.slice(0, 1).map(herd => windmill(site, herd, farm));
  });
}
