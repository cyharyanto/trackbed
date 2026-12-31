// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Builds the houses and roads of the villages in a real place. There can be thousands, so each square of land draws all of its houses as
// four shapes: painted walls, windows, tiles and iron. The colours are in the points of the shapes.
// In a house x is to the right, and -z is ahead, towards the road.

import * as THREE from 'three';
import { join } from '../join.js';
import { clayTiles } from '../materials/clay-tiles.js';
import { at, sheet } from './iron.js';

const SQUARE = 250; // metres of land whose houses are drawn together
export const FOOT = 2.2; // metres that walls go into the ground, for houses on a slope
const HIGHEST = 3; // metres from the eaves of a home to its ridge
const EVERY = 2.5; // metres between the places where a road follows the ground
const ROADS = {
  main: { half: 3.1, lift: 0.1, bare: false },
  lane: { half: 1.6, lift: 0.08, bare: false },
  path: { half: 0.8, lift: 0.06, bare: true },
};

const pick = (list, random) => list[Math.floor(random() * list.length)];

function tinted(shape, colour) {
  const { r, g, b } = new THREE.Color(colour);
  const { count } = shape.attributes.position;
  const data = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    data.set([r, g, b], i * 3);
  }
  shape.setAttribute('color', new THREE.BufferAttribute(data, 3));
  return shape;
}

/** Collects the shapes of the houses of one square. */
class Square {
  constructor() {
    this.shapes = { paint: [], window: [], tiles: [], iron: [] };
  }

  put({ x, z, heading, floor }) {
    const place = new THREE.Matrix4().makeRotationY(-heading).setPosition(x, floor, z);
    const add = (kind, shape, colour) =>
      this.shapes[kind].push(tinted(shape, colour).applyMatrix4(place));
    const box = (kind, colour, [w, h, d], [px, py, pz]) =>
      add(kind, new THREE.BoxGeometry(w, h, d).translate(px, py, pz), colour);
    return { add, box };
  }
}

/** A roof over a rectangle: gable ends left and right, or four slopes. fall: metres that it rises for each metre inwards. */
function roof({ add }, kind, colour, { wide, deep, eaves, fall, over, hipped }, wall) {
  const [w, d] = [wide / 2 + over, deep / 2 + over];
  const low = eaves - over * fall;
  const top = low + d * fall;
  const ridge = hipped ? Math.max(0.05, w - d) : w;
  for (const s of [-1, 1]) {
    add(
      kind,
      sheet([
        at(s * w, low, s * d),
        at(-s * w, low, s * d),
        at(-s * ridge, top, 0),
        at(s * ridge, top, 0),
      ]),
      colour,
    );
    add(
      hipped ? kind : 'paint',
      hipped
        ? sheet([at(s * w, low, -s * d), at(s * w, low, s * d), at(s * ridge, top, 0)])
        : sheet([
            at((s * wide) / 2, eaves, (-s * deep) / 2),
            at((s * wide) / 2, eaves, (s * deep) / 2),
            at((s * wide) / 2, top - 0.06, 0),
          ]),
      hipped ? colour : wall,
    );
  }
  return top;
}

function openings({ box }, { wide, deep, sill = 1 }, { frame, door, curtain }, random) {
  const front = -deep / 2;
  const count = Math.max(1, Math.floor((wide - 1.6) / 2.4));
  const way = count > 1 ? Math.floor(random() * count) : 0;
  for (let i = 0; i <= count; i++) {
    const x = ((i + 0.5) / (count + 1) - 0.5) * (wide - 0.5);
    if (i === way) {
      box('paint', frame, [1.05, 2.15, 0.08], [x, 1.07, front]);
      box('paint', door, [0.88, 2.05, 0.14], [x, 1.02, front]);
    } else {
      box('paint', frame, [1.3, 1.3, 0.08], [x, sill + 0.6, front]);
      box('window', '#ffffff', [1.1, 1.1, 0.14], [x, sill + 0.6, front]);
      box('paint', frame, [0.07, 1.1, 0.18], [x, sill + 0.6, front]);
      box(
        'paint',
        curtain,
        [0.36, 1, 0.16],
        [x + (random() < 0.5 ? 0.32 : -0.32), sill + 0.6, front],
      );
    }
  }
  for (const s of [-1, 1]) {
    for (const z of deep > 7 ? [-deep * 0.22, deep * 0.24] : [0]) {
      box('window', '#ffffff', [0.1, 1, 0.9], [(s * wide) / 2, sill + 0.65, z]);
    }
  }
}

/** A village house: painted walls on a plinth, a roof of tiles or iron, and a terrace before the door. */
function home(put, { wide, deep, tight, random }, paints) {
  const wall = pick(paints.walls, random);
  const isTiled = random() < paints.tiled;
  const kind = isTiled ? 'tiles' : 'iron';
  const cover = pick(isTiled ? paints.tiles : paints.irons, random);
  const eaves = 2.7 + random() * 0.5;
  const terrace = wide > 5 && deep > 6 && !tight ? 1.6 + random() * 0.6 : 0;
  const body = { wide, deep: deep - terrace };
  const shifted = {
    add: (k, shape, colour) => put.add(k, shape.translate(0, 0, terrace / 2), colour),
    box: (k, colour, size, [x, y, z]) => put.box(k, colour, size, [x, y, z + terrace / 2]),
  };
  shifted.box('paint', wall, [wide, eaves + FOOT, body.deep], [0, (eaves - FOOT) / 2, 0]);
  shifted.box('paint', paints.plinth, [wide + 0.06, 0.45, body.deep + 0.06], [0, 0.2, 0]);
  const steep = Math.min(isTiled ? 0.62 : 0.4, HIGHEST / (body.deep / 2));
  const shape = { ...body, eaves, fall: steep, over: tight ? 0.08 : 0.6, hipped: random() < 0.45 };
  roof(shifted, kind, cover, shape, wall);
  openings(
    shifted,
    body,
    {
      frame: pick(paints.trims, random),
      door: pick(paints.doors, random),
      curtain: pick(paints.walls, random),
    },
    random,
  );
  if (terrace) {
    const [w, front] = [wide * (0.55 + random() * 0.4), -deep / 2];
    put.box(
      'paint',
      paints.plinth,
      [w, 0.2 + FOOT, terrace],
      [0, (0.2 - FOOT) / 2, front + terrace / 2],
    );
    for (const s of w > 5 ? [-1, 0, 1] : [-1, 1]) {
      put.box(
        'paint',
        pick(paints.trims, random),
        [0.16, 2.35, 0.16],
        [s * (w / 2 - 0.15), 1.17, front + 0.15],
      );
    }
    put.add(
      kind,
      sheet([
        at(w / 2 + 0.3, 2.35, front - 0.35),
        at(-w / 2 - 0.3, 2.35, front - 0.35),
        at(-w / 2 - 0.3, eaves - 0.12, front + terrace + 0.05),
        at(w / 2 + 0.3, eaves - 0.12, front + terrace + 0.05),
      ]),
      cover,
    );
  }
}

/** A kitchen, a stable or a stall: boards under a lean roof. */
function hut(put, { wide, deep, random }, paints) {
  const high = 2.1 + random() * 0.4;
  put.box(
    'paint',
    pick(paints.boards, random),
    [wide, high + FOOT, deep],
    [0, (high - FOOT) / 2, 0],
  );
  put.add(
    'iron',
    sheet([
      at(wide / 2 + 0.3, high - 0.02, -deep / 2 - 0.4),
      at(-wide / 2 - 0.3, high - 0.02, -deep / 2 - 0.4),
      at(-wide / 2 - 0.3, high + 0.45, deep / 2 + 0.3),
      at(wide / 2 + 0.3, high + 0.45, deep / 2 + 0.3),
    ]),
    pick(paints.irons, random),
  );
  put.box(
    'paint',
    pick(paints.boards, random),
    [wide - 0.04, 0.5, 0.1],
    [0, high + 0.18, deep / 2 - 0.06],
  );
  put.box('paint', '#3a2f26', [0.8, 1.8, 0.08], [0, 0.9, -deep / 2]);
}

/** Shops by the main road: one or two floors, shutters below, and an awning over the front. */
function shops(put, { wide, deep, random }, paints) {
  const floors = random() < 0.4 ? 2 : 1;
  const high = floors * 3.4;
  const wall = pick(paints.walls, random);
  put.box('paint', wall, [wide, high + FOOT, deep], [0, (high - FOOT) / 2, 0]);
  put.box('paint', pick(paints.trims, random), [wide + 0.2, 0.3, deep + 0.2], [0, high, 0]);
  const count = Math.max(1, Math.round(wide / 4));
  for (let i = 0; i < count; i++) {
    const x = ((i + 0.5) / count - 0.5) * wide;
    put.box(
      'paint',
      pick(paints.shutters, random),
      [wide / count - 0.5, 2.6, 0.1],
      [x, 1.35, -deep / 2],
    );
    if (floors > 1) {
      put.box('window', '#ffffff', [wide / count - 1.4, 1.3, 0.1], [x, 4.7, -deep / 2]);
    }
  }
  put.add(
    'iron',
    sheet([
      at(wide / 2, 2.6, -deep / 2 - 1.9),
      at(-wide / 2, 2.6, -deep / 2 - 1.9),
      at(-wide / 2, 3.05, -deep / 2 + 0.02),
      at(wide / 2, 3.05, -deep / 2 + 0.02),
    ]),
    pick(paints.irons, random),
  );
  const cover = pick(paints.tiles, random);
  roof(
    put,
    'tiles',
    cover,
    { wide, deep, eaves: high + 0.1, fall: 0.5, over: 0.35, hipped: true },
    wall,
  );
}

/** A village mosque: a square hall with a deep porch, a dome with its finial, and a slim minaret. */
function mosque(put, { wide, deep, random }, paints) {
  const wall = pick(paints.mosques.walls, random);
  const dome = pick(paints.mosques.domes, random);
  const [high, radius] = [4.6, Math.min(wide, deep) * 0.24];
  put.box('paint', wall, [wide, high + FOOT, deep], [0, (high - FOOT) / 2, 0]);
  put.box('paint', dome, [wide + 0.7, 0.3, deep + 0.7], [0, high, 0]);
  const count = Math.max(3, Math.round(wide / 3));
  for (let i = 0; i < count; i++) {
    const x = ((i + 0.5) / count - 0.5) * wide;
    put.box('window', '#ffffff', [1.2, 2.7, 0.12], [x, 1.75, -deep / 2]);
    put.box('paint', dome, [0.22, high, 0.22], [x - wide / count / 2, high / 2, -deep / 2 - 0.08]);
  }
  const drum = new THREE.CylinderGeometry(radius, radius, 1.4, 24).translate(0, high + 0.7, 0);
  put.add('paint', drum, wall);
  const cap = new THREE.SphereGeometry(radius * 1.12, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.56);
  put.add('paint', cap.scale(1, 1.12, 1).translate(0, high + 1.75, 0), dome);
  put.box('paint', '#d9c36a', [0.09, 1.7, 0.09], [0, high + radius * 1.25 + 2.3, 0]);
  const [mx, mz] = [wide / 2 - 0.9, -deep / 2 + 0.9];
  const tower = (r, from, to) =>
    put.add(
      'paint',
      new THREE.CylinderGeometry(r, r * 1.08, to - from, 12).translate(mx, (from + to) / 2, mz),
      wall,
    );
  tower(0.85, 0, 12);
  tower(0.62, 12, 15);
  put.add('paint', new THREE.CylinderGeometry(1.2, 1.2, 0.25, 12).translate(mx, 12, mz), dome);
  put.add(
    'paint',
    new THREE.SphereGeometry(0.85, 14, 9).scale(1, 1.25, 1).translate(mx, 15.4, mz),
    dome,
  );
}

/** A school, a store or a workshop: long plain walls under a low iron roof. */
function hall(put, { wide, deep, tight, random }, paints) {
  const high = 3.6 + random() * 0.8;
  const wall = pick(paints.walls, random);
  put.box('paint', wall, [wide, high + FOOT, deep], [0, (high - FOOT) / 2, 0]);
  const shape = { wide, deep, eaves: high, over: tight ? 0.08 : 0.5, hipped: false };
  roof(
    put,
    'iron',
    pick(paints.irons, random),
    { ...shape, fall: Math.min(0.3, 3.2 / (deep / 2)) },
    wall,
  );
  const looks = {
    frame: pick(paints.trims, random),
    door: pick(paints.doors, random),
    curtain: wall,
  };
  openings(put, { wide, deep, sill: 1.2 }, looks, random);
}

const BUILDERS = { home, hut, shops, mosque, hall };

/** One building alone, for the validator. */
export function buildAlone(house, paints) {
  const square = new Square();
  BUILDERS[house.kind](square.put({ x: 0, z: 0, heading: 0, floor: 0 }), house, paints);
  const group = new THREE.Group();
  group.name = `a village ${house.kind}`;
  for (const shape of Object.values(square.shapes).flat()) {
    group.add(new THREE.Mesh(shape));
  }
  return group;
}

/** The floor lies a hand above the highest corner of the ground under a house. */
function floorOf(land, { x, z, heading, wide, deep }) {
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  const corners = [-1, 1].flatMap(a =>
    [-1, 1].map(b => {
      const [r, f] = [(a * wide) / 2, (b * deep) / 2];
      return land.height(x + cos * r + sin * f, z + sin * r - cos * f);
    }),
  );
  return Math.min(Math.max(...corners), Math.min(...corners) + FOOT - 0.3) + 0.12;
}

/** Around a house and before its door, feet and brooms keep the ground bare. */
function trodden(land, { x, z, heading, wide, deep }) {
  land.keepClear.push([x, z, Math.max(wide, deep) / 2 + 1.2, 'path']);
  const ahead = deep / 2 + 2.5;
  land.keepClear.push([x + Math.sin(heading) * ahead, z - Math.cos(heading) * ahead, 2.8, 'path']);
}

/** Returns the houses, each with its floor, for the validator. */
export function village(site, houses, paints) {
  const { scene, land } = site;
  const squares = new Map();
  for (const house of houses) {
    const key = `${Math.floor(house.x / SQUARE)},${Math.floor(house.z / SQUARE)}`;
    const square = squares.get(key) ?? squares.set(key, new Square()).get(key);
    house.floor = floorOf(land, house);
    BUILDERS[house.kind](square.put(house), house, paints);
    trodden(land, house);
  }
  const paint = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  const iron = site.m.roof.clone();
  iron.vertexColors = true;
  iron.color?.set('#ffffff');
  const materials = { paint, window: site.window, tiles: clayTiles(), iron };
  for (const { shapes } of squares.values()) {
    for (const [kind, list] of Object.entries(shapes)) {
      if (list.length) {
        const mesh = new THREE.Mesh(join(list), materials[kind]);
        mesh.name = 'a village';
        mesh.castShadow = kind !== 'window';
        mesh.receiveShadow = true;
        scene.add(mesh);
      }
    }
  }
  return houses;
}

/** A road on the ground. It ends before the rails: the crossing itself is a thing of its own. */
export function villageRoads(site, roads) {
  const { land, m, scene } = site;
  const tar = m.asphalt.clone();
  tar.color?.setRGB(1.35, 1.32, 1.28);
  for (const { kind, points } of roads) {
    const { half, lift, bare } = ROADS[kind];
    let rows = [];
    const lay = () => {
      if (rows.length > 1) {
        const mesh = new THREE.Mesh(ribbon(land, rows, half, lift, bare), bare ? m.ground : tar);
        mesh.name = 'a village road';
        mesh.receiveShadow = true;
        scene.add(mesh);
      }
      rows = [];
    };
    for (const [x, z, rx, rz, far] of placesOn(points)) {
      const near = land.nearest(x, z);
      if (near.distance < half + 4.2 || land.isWet(x, z)) {
        lay();
        continue;
      }
      rows.push([x, z, rx, rz, far]);
      land.keepClear.push([x, z, half + 0.3]);
    }
    lay();
  }
}

function placesOn(points) {
  const places = [];
  let far = 0;
  for (let i = 1; i < points.length; i++) {
    const [[ax, az], [bx, bz]] = [points[i - 1], points[i]];
    const long = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(1, Math.round(long / EVERY));
    for (let k = i === 1 ? 0 : 1; k <= steps; k++) {
      const t = k / steps;
      places.push([
        ax + (bx - ax) * t,
        az + (bz - az) * t,
        -(bz - az) / long,
        (bx - ax) / long,
        far + long * t,
      ]);
    }
    far += long;
  }
  return places;
}

function ribbon(land, rows, half, lift, bare) {
  const position = [];
  const uv = [];
  const colour = [];
  const index = [];
  const across = half > 2 ? [-1, -0.33, 0.33, 1] : [-1, 0, 1];
  rows.forEach(([x, z, rx, rz, far], i) => {
    across.forEach((a, c) => {
      const [px, pz] = [x + rx * half * a, z + rz * half * a];
      position.push(px, land.height(px, pz) + lift, pz);
      uv.push((half * a) / 2.4, far / 2.4);
      colour.push(0.5, bare ? 0.75 + 0.25 * (1 - Math.abs(a)) : 1, 1);
      if (i && c) {
        const n = i * across.length + c;
        const up = n - across.length;
        index.push(up - 1, n - 1, up, up, n - 1, n);
      }
    });
  });
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  shape.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (bare) {
    shape.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  }
  shape.setIndex(index);
  shape.computeVertexNormals();
  if (shape.attributes.normal.getY(0) < 0) {
    shape.setIndex(index.reverse());
    shape.computeVertexNormals();
  }
  return shape;
}
