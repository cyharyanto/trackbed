// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The land around the farms: the water in the dams, the fence that keeps stock off the railway, and the fences between paddocks.

import * as THREE from 'three';
import { closestTrack } from '../land/farms.js';
import { shoreOf } from '../land/dams.js';
import { hasRoom, longestOf, placesAlong } from './beside.js';
import { stringFence } from './fences.js';

const POSTS = 4; // metres between posts
const PIECE = 240; // metres of fence that are drawn as one thing
const PADDOCK = 420; // metres of line between the fences that run away from it
const OUT = 500; // metres that these run into the land
const SAME = 2.5; // metres within which two posts would be one

/** Still, muddy water. Its edge lies under the bank. */
export function water(site, { x, z, level, ...dam }) {
  const around = 48;
  const position = [0, 0, 0];
  const index = [];
  for (let i = 0; i < around; i++) {
    const angle = (i / around) * 2 * Math.PI;
    const r = shoreOf(dam, angle) + 0.8;
    position.push(Math.cos(angle) * r, 0, Math.sin(angle) * r);
    index.push(0, ((i + 1) % around) + 1, i + 1);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  shape.setAttribute(
    'uv',
    new THREE.Float32BufferAttribute(new Array((around + 1) * 2).fill(0), 2),
  );
  shape.setIndex(index);
  shape.computeVertexNormals();
  site.muddy ??= Object.assign(site.m.water.clone(), { opacity: 0.96 });
  site.muddy.color?.set('#5d5138');
  const mesh = new THREE.Mesh(shape, site.muddy);
  mesh.name = 'the water of a dam';
  mesh.position.set(x, level, z);
  mesh.receiveShadow = true;
  site.scene.add(mesh);
  // Trampled bare by the stock that comes to drink.
  site.land.keepClear.push([x, z, dam.size + 5, 'path']);
}

/** Both sides of every track. Where tracks run side by side, the outer ones carry the fence. */
function besideRailway({ land }, track, off) {
  const known = new Set();
  const cell = (x, z) => `${Math.round(x / SAME)},${Math.round(z / SAME)}`;
  const runs = [];
  for (const points of track) {
    for (const side of [-1, 1]) {
      let run = [];
      for (const [px, pz, rx, rz] of placesAlong(points, POSTS)) {
        const [x, z] = [px + rx * side * off, pz + rz * side * off];
        const fits = !known.has(cell(x, z)) && hasRoom(land, x, z, off);
        if (fits) {
          run.push([x, z]);
        }
        if ((!fits && run.length) || run.length > PIECE / POSTS) {
          runs.push(run);
          run = fits ? [[x, z]] : [];
        }
      }
      runs.push(run);
      runs.flat().forEach(place => known.add(cell(...place)));
    }
  }
  return runs.filter(run => run.length > 1);
}

/** A straight way out from the track that passes herds, houses, sheds and dams with room to spare, or null. */
function wayOut({ x, z, rx, rz }, track, things, off) {
  const run = [];
  for (let s = off + POSTS; s < OUT; s += POSTS) {
    const place = [x + rx * s, z + rz * s];
    if (things.some(thing => Math.hypot(thing.x - place[0], thing.z - place[1]) < thing.room)) {
      return null;
    }
    run.push(place);
  }
  // Where the line curves back, the fence ends before it reaches the track again.
  const end = run.findIndex(([px, pz], i) => {
    const near = closestTrack(track, px, pz);
    return i % 5 === 0 && i > 5 && Math.hypot(near[0] - px, near[2] - pz) < 40;
  });
  return end > 0 ? run.slice(0, end) : run;
}

function betweenPaddocks(track, off, towns, { homes, sheds, dams, herds }) {
  const things = [
    ...towns.map(({ x, z, room }) => ({ x, z, room })),
    ...homes.map(({ x, z }) => ({ x, z, room: 34 })),
    ...[...sheds, ...homes.flatMap(home => home.sheds)].map(({ x, z }) => ({ x, z, room: 16 })),
    ...dams.map(({ x, z, size }) => ({ x, z, room: size + 9 })),
    ...herds.map(({ x, z, spread }) => ({ x, z, room: spread + 2 })),
  ];
  const places = placesAlong(longestOf(track), POSTS);
  const runs = [];
  for (const side of [-1, 1]) {
    for (let i = side > 0 ? 40 : 90; i < places.length; i += PADDOCK / POSTS) {
      for (const shift of [0, 10, -10, 20, -20, 30, -30, 40, -40]) {
        const [x, z, rx, rz] = places[i + shift] ?? [];
        const run = rx && wayOut({ x, z, rx: rx * side, rz: rz * side }, track, things, off);
        if (run) {
          runs.push(run);
          break;
        }
      }
    }
  }
  return runs.flatMap(run => [run.slice(0, PIECE / POSTS + 1), run.slice(PIECE / POSTS)]);
}

/** off: metres from the track to the railway's fence. Returns the pieces of fence, each with what is drawn of it. */
export function paddocks(site, farmland, track, off) {
  farmland.dams.forEach(dam => water(site, dam));
  return [
    ...besideRailway(site, track, off),
    ...betweenPaddocks(track, off, site.land.towns, farmland),
  ].map(run => stringFence(site, [run]));
}
