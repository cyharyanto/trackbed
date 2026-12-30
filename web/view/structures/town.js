// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Builds the towns that towns.js plans: streets with footpaths, the buildings, parked cars, lamps and people. Everything of a town is drawn
// together, one mesh for each material, so that a street costs the graphics card little more than one house.

import * as THREE from 'three';
import { person } from '../people.js';
import { seeded } from '../random.js';
import { WIDTHS } from '../land/towns.js';
import { car } from './ute.js';
import { church, hall, hotel, shop } from './town-buildings.js';

const TAR = 0.05; // metres that a street lies above the ground
const EVERY = 4; // metres between the places where it follows the ground

/** A strip along a line in the plan, level across. off: metres to the right of the line. */
function strip(site, plan, { from, to }, off, half, lift, material, tile) {
  const [du, dv] = [to[0] - from[0], to[1] - from[1]];
  const long = Math.hypot(du, dv);
  const rows = Math.ceil(long / EVERY);
  const position = [];
  const uv = [];
  const index = [];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    for (const s of [-1, 1]) {
      const across = off + s * half;
      const [u, v] = [
        from[0] + du * t + (dv / long) * across,
        from[1] + dv * t - (du / long) * across,
      ];
      const [x, z] = plan.at(u, v);
      position.push(x, site.land.height(x, z) + lift, z);
      uv.push(across / tile, (t * long) / tile);
    }
    if (i) {
      const n = i * 2;
      index.push(n - 2, n - 1, n, n - 1, n + 1, n);
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  shape.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  shape.setIndex(index);
  shape.computeVertexNormals();
  if (shape.attributes.normal.getY(0) < 0) {
    shape.setIndex(index.reverse());
    shape.computeVertexNormals();
  }
  const kit = site.kit(0, 0, 0);
  kit.add(material, shape);
  kit.done();
}

function paveStreets(site, { plan, streets, yard }) {
  const { m, land } = site;
  site.making = 'a street';
  const tar = m.asphalt.clone(); // bleached by the sun
  tar.color?.setRGB(1.7, 1.66, 1.58);
  const path = m.asphalt.clone();
  path.color?.setRGB(3.1, 3, 2.8);
  streets.forEach(({ kind, from, to }, i) => {
    const half = WIDTHS[kind] / 2;
    strip(site, plan, { from, to }, 0, half, TAR + i * 0.004, tar, 2.2);
    if (kind === 'main') {
      for (const s of [-1, 1]) {
        strip(site, plan, { from: [0, from[1] + 6], to }, s * (half + 1.3), 1.3, 0.13, path, 3);
      }
    }
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    for (let s = 0; s <= long; s += 3) {
      const t = s / long;
      const place = plan.at(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t);
      land.keepClear.push([...place, half + 0.4]);
    }
  });
  const middle = (yard.from + yard.to) / 2;
  const forecourt = { from: [-yard.along, middle], to: [yard.along, middle] };
  strip(site, plan, forecourt, 0, (yard.to - yard.from) / 2, TAR - 0.01, tar, 2.2);
  for (let u = -yard.along; u <= yard.along; u += 4) {
    land.keepClear.push([...plan.at(u, middle), (yard.to - yard.from) / 2]);
  }
}

function lampPosts(site, { plan }) {
  const { m, land } = site;
  for (const v of [60, 92, 122, 150, 186]) {
    for (const s of [-1, 1]) {
      const [x, z] = plan.at(s * (WIDTHS.main / 2 + 0.4), v + s * 6);
      site.making = 'a street lamp';
      const kit = site.kit(x, land.height(x, z), z);
      kit.add(m.steel, new THREE.CylinderGeometry(0.05, 0.09, 5.4, 8), 0, 2.4, 0);
      kit.add(site.lit, new THREE.SphereGeometry(0.2, 12, 8), 0, 5.2, 0);
      kit.done();
      site.lamps.push([kit, 0, 5, 0]);
    }
  }
}

/** Walkers are one crowd, placed from the middle of the town. */
function walk(site, { x, z, walkers }) {
  const random = seeded(Math.round(x * 7 + z));
  site.making = 'people in the street';
  const kit = site.kit(x, 0, z);
  site.crowd(
    kit,
    walkers.map(w => [
      person(random),
      w.x - x,
      site.land.height(w.x, w.z) + 0.13,
      w.z - z,
      -w.heading,
    ]),
  );
  kit.done();
}

/** paints: makes the paints of one house or shop from a number. house: builds one, as on a farm. */
export function town(site, place, { paints, house }) {
  const { land } = site;
  const together = site.together();
  const sets = [0, 1, 2, 3, 4].map(paints);
  const grounded = thing => ({ ...thing, floor: land.height(thing.x, thing.z) + 0.05 });
  paveStreets(together, place);
  hotel(together, grounded(place.hotel), sets[0]);
  hall(together, grounded(place.hall), sets[1]);
  church(together, grounded(place.church), sets[2]);
  place.shops.forEach((s, i) => shop(together, grounded(s), sets[(i * 3) % 5], i));
  place.homes.forEach((home, i) => house(together, grounded(home), sets[i % 5]));
  const coats = ['#e6e6e2', '#8a9296', '#33383d', '#8c2f28', '#31506e', '#b9bcbd'].map(colour => {
    const coat = site.m.white.clone();
    coat.color?.set(colour);
    return coat;
  });
  place.cars.forEach((c, i) => car(together, [c.x, c.z], -c.heading, coats[(i * 7) % 6]));
  lampPosts(together, place);
  walk(together, place);
  together.pour('a town');
}
