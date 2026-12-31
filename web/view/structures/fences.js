// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Post and wire fences.

import * as THREE from 'three';
import { wayAlong } from './sweep.js';

const MINIATURE = { high: 1.05, thick: 0.045, lines: [0.28, 0.5, 0.72, 0.92] };
const AROUND_A_HOUSE = { high: 1.25, thick: 0.05, lines: [0.16, 0.36, 0.56, 0.76, 0.95] };
// Thin posts of steel, with a stout one of timber now and then that takes the pull of the wires.
const FULL_SIZE = { high: 1.6, thick: 0.085, lines: [0.2, 0.42, 0.64, 0.88, 1.12], timber: 7 };
const STEEL = { high: 1.35, thick: 0.02 };

// Post and wire along both sides, wherever there is room for it.
export function fences(site, track, features) {
  // Tracks that part at a switch run side by side for a while. Only one of them brings its fence.
  const taken = [];
  const posts = [];
  const wires = [];
  const out = site.small ? 2.35 : 9;
  const every = site.small ? 1.9 : 4;
  const blocked = (x, z) =>
    site.land.nearest(x, z).distance < out * 0.9 ||
    !site.land.isClear(x, z, 0.4) ||
    site.land.isWet(x, z) ||
    features.some(
      f =>
        ['tunnel', 'bridge', 'viaduct', 'shed', 'signalbox'].includes(f.type) &&
        f.points.some(p => Math.hypot(p[0] - x, p[2] - z) < (f.type === 'tunnel' ? 6 : 4)),
    );
  for (const points of track) {
    for (const s of [-1, 1]) {
      const run = wayAlong(
        points.reduce((list, v, i) => {
          if (i % 3 === 0) {
            list.push([v, points[i + 1], points[i + 2]]);
          }
          return list;
        }, []),
        0.5,
      );
      let last = null;
      let next = 0;
      for (const p of run) {
        if (p.s < next) {
          continue;
        }
        next = p.s + every;
        const x = p.x + p.rx * s * out;
        const z = p.z + p.rz * s * out;
        if (
          blocked(x, z) ||
          taken.some(
            ([part, tx, tz]) => part !== points && Math.hypot(tx - x, tz - z) < every * 0.7,
          )
        ) {
          last = null;
          continue;
        }
        taken.push([points, x, z]);
        const at = new THREE.Vector3(x, site.land.height(x, z), z);
        posts.push(at);
        if (last) {
          wires.push([last, at]);
        }
        last = at;
      }
    }
  }
  drawFence(site, posts, wires, MINIATURE);
}

/** Post and wire along runs of places [x, z], one post at each. It stops wherever there is no room for it, and returns what it drew. low: the fence of a house, which stands on cleared ground. */
export function stringFence(site, runs, { low = false } = {}) {
  const { land } = site;
  const posts = [];
  const wires = [];
  for (const run of runs) {
    let last = null;
    for (const [x, z] of run) {
      const near = land.nearest(x, z);
      if (near.distance < 9 || (!low && !land.isClear(x, z, 0.3)) || land.isWet(x, z)) {
        last = null;
        continue;
      }
      const at = new THREE.Vector3(x, land.height(x, z, near), z);
      posts.push(at);
      if (last) {
        wires.push([last, at]);
      }
      last = at;
    }
  }
  return drawFence(site, posts, wires, low ? AROUND_A_HOUSE : FULL_SIZE);
}

function standPosts(places, { high, thick }, sides, material) {
  const post = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(thick * 0.78, thick, high, sides).translate(0, high * 0.43, 0),
    material,
    Math.max(1, places.length),
  );
  const matrix = new THREE.Matrix4();
  places.forEach((p, i) => post.setMatrixAt(i, matrix.makeTranslation(p.x, p.y, p.z)));
  post.count = places.length;
  post.castShadow = true;
  return post;
}

/** timber: every so many posts one is of timber, and the others are of steel. Without it all are of timber. */
function drawFence(site, posts, wires, { high, thick, lines, timber = 1 }) {
  const isTimber = i => i % timber === 0 || i === posts.length - 1;
  const post = standPosts(
    posts.filter((_, i) => isTimber(i)),
    { high, thick },
    7,
    site.m.sleeper,
  );
  const steel = standPosts(
    posts.filter((_, i) => !isTimber(i)),
    STEEL,
    4,
    site.m.steel,
  );
  const matrix = new THREE.Matrix4();
  const wire = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.004, 0.004, 1, 3, 1, true),
    site.m.wire,
    Math.max(1, wires.length * lines.length),
  );
  const up = new THREE.Vector3(0, 1, 0);
  let n = 0;
  for (const [a, b] of wires) {
    for (const h of lines) {
      const way = b.clone().sub(a);
      const length = way.length();
      matrix.compose(
        a
          .clone()
          .lerp(b, 0.5)
          .add(new THREE.Vector3(0, h, 0)),
        new THREE.Quaternion().setFromUnitVectors(up, way.normalize()),
        new THREE.Vector3(1, length, 1),
      );
      wire.setMatrixAt(n++, matrix);
    }
  }
  wire.count = n;
  for (const mesh of [post, steel, wire]) {
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    site.scene.add(mesh);
  }
  const { center: middle, radius } = post.boundingSphere;
  return { posts: [post, steel], wire, middle, radius };
}
