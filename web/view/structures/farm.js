// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The farms beside the line: a house with a veranda under an iron roof, its water tank, sheds, yard and fence, and the road and wires that
// lead to it. farmSites decides where. In a kit x is to the right, and -z is ahead.

import * as THREE from 'three';
import { person } from '../people.js';
import { seeded } from '../random.js';
import { rustyIron } from '../materials/rusty-iron.js';
import { shed, sizeOfShed } from './farm-sheds.js';
import { stringFence } from './fences.js';
import { gate } from './gate.js';
import { at, hippedRoof, strut } from './iron.js';
import { paddocks } from './paddocks.js';
import { ute } from './ute.js';
import { town } from './town.js';
import { ruts, telegraph } from './verge.js';
import { windmill } from './windmill.js';

const COTTAGE = { wide: 8.4, deep: 6, high: 2.7, veranda: 1.9 };
const FLOOR = 0.5; // metres: the house stands on stumps
// walls: boards that lap over each other, unless it says brick, or render over stone.
const HOUSES = [
  { wide: 10.4, deep: 6.6, high: 2.9, veranda: 2.3 },
  { wide: 13, deep: 7.2, high: 3, veranda: 2.1 },
  { wide: 8.8, deep: 6.2, high: 2.8, veranda: 2.5 },
  { wide: 15.5, deep: 8.4, high: 2.7, veranda: 1.6, walls: 'brick' },
  { wide: 12, deep: 8, high: 2.7, veranda: 1.4, walls: 'brick' },
  { wide: 17.5, deep: 6.6, high: 3, veranda: 2.6, walls: 'render' },
  { wide: 11.5, deep: 6.8, high: 3, veranda: 2.4, walls: 'render' },
];
// The shed beside a house, open to the yard for machines and hay.
const MACHINES = [
  { wide: 12, deep: 6.6, eaves: 3.3, ridge: 4.7 },
  { wide: 9, deep: 7, eaves: 3.6, ridge: 5.1 },
  { wide: 16, deep: 6.8, eaves: 3.4, ridge: 4.8 },
];
const STRAW = '#b59a5c';

/** The place that lies so far to the right of a farm's house and ahead of it. Every other farm has left and right exchanged. */
const beside = ({ x, z, heading, hand }, right, ahead) => [
  x + Math.cos(heading) * right * hand + Math.sin(heading) * ahead,
  z + Math.sin(heading) * right * hand - Math.cos(heading) * ahead,
];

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
  if (farm.house.walls) {
    box(
      farm.house.walls === 'brick' ? m.brick : paints.render,
      wide,
      high + FLOOR + 0.4,
      deep,
      0,
      (FLOOR + high - 0.4) / 2,
      0,
    );
  } else {
    weatherboards(kit, paints.wall, farm.house);
  }
  openings(
    kit,
    farm.empty ? Object.assign(Object.create(site), { window: m.glass }) : site,
    farm.house,
    paints,
  );
  verandaOf(kit, { ...m, boards: paints.floor, sleeper: paints.post, white: paints.trim }, w, d);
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
  if (farm.empty) {
    // An old cottage has its fireplace outside, against the wall.
    box(m.brick, 1, top + 0.6, 1.5, (-farm.hand * (wide + 0.9)) / 2, top / 2 - 0.2, 0.4);
    box(m.brick, 0.7, 2.4, 0.8, (-farm.hand * (wide + 0.9)) / 2, top + 1, 0.4);
  } else {
    box(m.brick, 0.75, 3.1, 0.75, -farm.hand * wide * 0.3, top + 1.1, 0.9);
  }
  // Rain from the roof runs through a pipe into the tank.
  const { hand } = farm;
  const tank = [hand * (w + 2.3), d - 1.2];
  box(m.platformEdge, 3.3, 0.9, 3.3, tank[0], 0.05, tank[1]);
  add(paints.tank, new THREE.CylinderGeometry(1.45, 1.45, 2, 26), tank[0], 1.5, tank[1]);
  box(m.steel, 1.1, 0.09, 0.09, hand * (w + 0.75), FLOOR + 2.18, tank[1]);
  box(m.steel, 0.09, 0.3, 0.09, hand * (w + 1.26), FLOOR + 2.05, tank[1]);
  if (!farm.empty && farm.random() < 0.6) {
    const place = (farm.random() - 0.5) * wide;
    site.crowd(kit, [[person(farm.random, { child: false }), place, FLOOR, -d + 0.8, 0.3]]);
  }
  kit.done();
  if (!farm.empty) {
    site.lamps.push([kit, 0, FLOOR + 2, -deep / 2 - 0.4]);
  }
  site.stands.push({ name: 'the farmhouse', x, y: floor, z });
  // The grass around a house is kept short, for fear of snakes and fire. It grows up to the walls of an empty one.
  land.keepClear.push([x, z, farm.empty ? Math.min(w, d) : (farm.garden ?? 17)]);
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
  ute(
    site,
    beside(farm, -12 - farm.random() * 7, 4 + farm.random() * 3),
    farm.random() * 6.28,
    paints.ute,
  );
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
function yardFence(site, farm, paints) {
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
  // The gate stands open, folded back along the fence.
  gate(
    site,
    beside(farm, 2, front + 0.25),
    -farm.heading + (farm.hand < 0 ? 0.2 : Math.PI - 0.2),
    3.8,
    paints.post,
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

const pick = (list, random) => list[Math.floor(random() * list.length)];

/** A level place for a building. off: the half sizes that a view may not pass through. */
function level(land, name, { x, z, heading, floor }, long, wide) {
  land.level.push({
    name,
    x,
    z,
    y: floor + land.drop,
    ux: Math.cos(heading),
    uz: Math.sin(heading),
    long,
    wide,
    solid: { off: 0, long: Math.max(2, long - 6), wide: Math.max(2, wide - 5) },
    reach: Math.hypot(long, wide) + 64,
  });
}

/** The ground is made level where a home stands, with the shed beside the house, and at each shed further out. */
function levelHome(land, farm) {
  // Many a house that stands alone was left when farms were joined.
  farm.empty = farm.buildings === 1 && farm.random() < 0.6;
  farm.house = farm.empty ? COTTAGE : pick(HOUSES, farm.random);
  farm.hand = farm.random() < 0.5 ? -1 : 1;
  farm.floor = land.natural(farm.x, farm.z);
  const [x, z] = beside(farm, farm.buildings > 1 ? -12 : 0, -3);
  level(land, 'the farm', { ...farm, x, z }, farm.buildings > 1 ? 28 : 16, 14);
  farm.sheds.forEach(place => levelShed(land, place, farm.random));
}

function levelShed(land, place, random) {
  place.size = sizeOfShed(random);
  place.floor = land.natural(place.x, place.z);
  level(land, 'the shed', place, place.size.wide / 2 + 2, place.size.deep / 2 + 2);
}

const painted = (material, colour) => {
  const copy = material.clone();
  copy.color?.set(colour);
  return copy;
};

/** Paints of one farm, drawn from those that the landscape file offers. */
function paintsOf(site, { walls, roofs, renders, trims, rust }, random, empty = false) {
  const { m } = site;
  site.rusty ??= rustyIron(m.roof);
  const { spotted, worn, brown } = site.rusty;
  const colour = pick(['#3e5a4c', '#7a3328', '#33465c', '#8a7a55'], random);
  const old = random() < rust.sheds;
  const iron = pick(['#9aa09d', '#a3a49b', '#8d938f', '#7d8a80', '#a08d76'], random);
  return {
    wall: painted(m.white, pick(empty ? ['#7a4436', '#857a6c', '#94886f'] : walls, random)),
    render: painted(m.white, pick(renders, random)),
    trim: painted(m.white, empty ? '#7f7565' : pick(trims, random)),
    roof:
      empty || random() < rust.homes
        ? pick(empty ? [worn, spotted] : [spotted], random)
        : painted(m.roof, pick(roofs, random)),
    shed: old ? pick([brown, brown, worn], random) : painted(m.roof, iron),
    shedRoof: old
      ? pick([spotted, worn], random)
      : painted(m.roof, pick(['#a7aca9', '#98938a', iron], random)),
    tank: empty ? brown : painted(m.roof, '#a9b0ae'),
    straw: painted(m.white, STRAW),
    post: painted(m.white, '#5a5047'),
    door: painted(m.white, colour),
    shedDoor: old ? worn : painted(m.white, colour),
    panel: painted(m.white, `#${new THREE.Color(colour).multiplyScalar(0.72).getHexString()}`),
    floor: painted(m.white, '#8d8272'),
    ute: painted(m.white, pick(['#e9e9e4', '#8f9a9c', '#a33a2c', '#c9bd98'], random)),
  };
}

/** A home with all that belongs to it, drawn together. */
function home(workshop, farm, spec) {
  const site = workshop.together();
  const paints = paintsOf(site, spec, farm.random, farm.empty);
  const { heading, floor, random } = farm;
  house(site, farm, paints);
  if (farm.buildings > 1) {
    const size = MACHINES[Math.floor(random() * MACHINES.length)];
    const [x, z] = beside(farm, -15 - size.wide / 2, -9);
    shed(site, { x, z, heading, floor }, size, paints, random);
  }
  farm.sheds.forEach(place => shed(site, place, place.size, paints, random));
  if (!farm.empty) {
    yard(site, farm, paints);
    road(site.land, farm);
    power(site, farm, paints);
    yardFence(site, farm, paints);
  }
  site.pour('a farm');
}

/** A house in a town: closer to its neighbours, and without a farm's yard. */
function townHouse(site, home, paints) {
  const { random } = home;
  const kind = pick(HOUSES, random);
  house(site, { ...home, house: kind, hand: random() < 0.5 ? -1 : 1, garden: 9 }, paints);
}

function townPaints(site, spec, random) {
  const paints = paintsOf(site, spec, random);
  return {
    ...paints,
    lace: painted(site.m.white, '#f1eee4'),
    front: painted(
      site.m.white,
      pick(['#b9c7c4', '#c98f6a', '#8fa08a', '#d3b56d', '#a9b4c4'], random),
    ),
    slate: painted(site.m.roof, '#4b4a55'),
    sign: painted(
      site.m.white,
      pick(['#7a2f28', '#24453a', '#2f4460', '#c9a24a', '#5b3a52'], random),
    ),
  };
}

/** Builds the farmland and the verge. Returns what changes with time or distance: the wheels that turn, and the pieces of fence and wire. */
export function farms(site, farmland, track, { farms: spec, verge }) {
  const { homes, sheds, herds } = farmland;
  const shades = seeded(site.land.seed + 53);
  homes.forEach(farm => levelHome(site.land, farm));
  sheds.forEach(place => levelShed(site.land, place, place.random));
  homes.forEach(farm => home(site, farm, spec));
  sheds.forEach(place =>
    shed(site, place, place.size, paintsOf(site, spec, place.random), place.random),
  );
  const builders = { paints: () => townPaints(site, spec, shades), house: townHouse };
  site.land.towns.forEach(place => town(site, place, builders));
  const wheels = herds.filter(({ pumped }) => pumped).map(herd => windmill(site, herd));
  const side = site.land.seed % 2 ? 1 : -1;
  const telegraphs = telegraph(site, track, verge.telegraph, side);
  ruts(site, track, verge.road, side);
  return { wheels, telegraphs, fences: paddocks(site, farmland, track, verge.fence) };
}
