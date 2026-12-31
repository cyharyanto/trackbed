// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Checks that a vehicle, as the page draws it, is one connected thing that stands on the rails. Its shapes are taken apart into
// solid pieces, and two pieces hold together only where their surfaces meet or one lies inside the other.

import { THREE, Trains, moveRods } from './scene.mjs';

const V = THREE.Vector3;
const clamp = x => Math.max(0, Math.min(1, x));

/** The solid pieces of everything under a group that is drawn from outside. Each is { box, triangles: [[a, b, c, box], ...] }. */
function pieces(group) {
  const found = [];
  group.updateMatrixWorld(true);
  const home = group.matrixWorld.clone().invert();
  group.traverseVisible(mesh => {
    if (!mesh.isMesh) {
      return;
    }
    const matrix = home.clone().multiply(mesh.matrixWorld);
    const pos = mesh.geometry.attributes.position;
    const index = mesh.geometry.index;
    const count = index ? index.count : pos.count;
    const parent = [];
    const known = new Map();
    const points = [];
    const ids = [];
    const find = i => {
      while (parent[i] !== i) {
        i = parent[i] = parent[parent[i]];
      }
      return i;
    };
    for (let i = 0; i < pos.count; i++) {
      const p = new V().fromBufferAttribute(pos, i).applyMatrix4(matrix);
      const key = `${Math.round(p.x * 2e4)},${Math.round(p.y * 2e4)},${Math.round(p.z * 2e4)}`;
      if (!known.has(key)) {
        known.set(key, points.length);
        parent.push(points.length);
        points.push(p);
      }
      ids.push(known.get(key));
    }
    const corners = [];
    for (let i = 0; i < count; i += 3) {
      const t = [0, 1, 2].map(k => ids[index ? index.getX(i + k) : i + k]);
      if (new Set(t).size < 3) {
        continue;
      }
      corners.push(t);
      parent[find(t[0])] = find(t[1]);
      parent[find(t[1])] = find(t[2]);
    }
    const own = new Map();
    for (const t of corners) {
      const root = find(t[0]);
      if (!own.has(root)) {
        own.set(root, { box: new THREE.Box3(), triangles: [] });
        found.push(own.get(root));
      }
      const piece = own.get(root);
      const [a, b, c] = t.map(i => points[i]);
      const box = new THREE.Box3().setFromPoints([a, b, c]);
      piece.triangles.push([a, b, c, box]);
      piece.box.union(box);
    }
  });
  return found;
}

const plane = new THREE.Triangle();
const near = new V();
const toTriangle = (p, t) => {
  plane.set(t[0], t[1], t[2]);
  return plane.closestPointToPoint(p, near).distanceTo(p);
};
function betweenEdges(p, p2, q, q2) {
  const d = p2.clone().sub(p);
  const e = q2.clone().sub(q);
  const r = p.clone().sub(q);
  const a = d.dot(d);
  const b = d.dot(e);
  const c = d.dot(r);
  const f = e.dot(r);
  const g = e.dot(e);
  const n = a * g - b * b;
  let s = n > 1e-14 ? clamp((b * f - c * g) / n) : 0;
  let t = (b * s + f) / g;
  if (t < 0) {
    t = 0;
    s = clamp(-c / a);
  } else if (t > 1) {
    t = 1;
    s = clamp((b - c) / a);
  }
  return r.addScaledVector(d, s).addScaledVector(e, -t).length();
}
const ray = new THREE.Ray();
const hit = new V();
const cuts = (p, q, t) => {
  const way = q.clone().sub(p);
  const long = way.length();
  ray.set(p, way.divideScalar(long));
  return ray.intersectTriangle(t[0], t[1], t[2], false, hit) !== null && hit.distanceTo(p) <= long;
};
function apart(s, t) {
  let least = Infinity;
  for (let i = 0; i < 3; i++) {
    if (cuts(s[i], s[(i + 1) % 3], t) || cuts(t[i], t[(i + 1) % 3], s)) {
      return 0;
    }
    least = Math.min(least, toTriangle(s[i], t), toTriangle(t[i], s));
    for (let j = 0; j < 3; j++) {
      least = Math.min(least, betweenEdges(s[i], s[(i + 1) % 3], t[j], t[(j + 1) % 3]));
    }
  }
  return least;
}
const ways = [
  new V(0.312, 0.871, 0.379),
  new V(-0.733, 0.281, 0.619),
  new V(0.447, -0.523, 0.726),
].map(v => v.normalize());
const inside = (p, piece) =>
  piece.box.containsPoint(p) &&
  ways.filter(way => {
    ray.set(p, way);
    let n = 0;
    for (const t of piece.triangles) {
      if (ray.intersectTriangle(t[0], t[1], t[2], false, hit)) {
        n++;
      }
    }
    return n % 2;
  }).length >= 2;

function touch(a, b, reach) {
  const wide = a.box.clone().expandByScalar(reach);
  if (!wide.intersectsBox(b.box)) {
    return false;
  }
  const other = b.box.clone().expandByScalar(reach);
  const mine = a.triangles.filter(t => t[3].intersectsBox(other));
  const theirs = b.triangles.filter(t => t[3].intersectsBox(wide));
  for (const s of mine) {
    const box = s[3].clone().expandByScalar(reach);
    for (const t of theirs) {
      if (box.intersectsBox(t[3]) && apart(s, t) <= reach) {
        return true;
      }
    }
  }
  return inside(a.triangles[0][0], b) || inside(b.triangles[0][0], a);
}

/** The smallest space between two sets of pieces. */
function gapBetween(some, rest) {
  let least = Infinity;
  const space = (a, b) =>
    Math.hypot(...['x', 'y', 'z'].map(k => Math.max(0, a.min[k] - b.max[k], b.min[k] - a.max[k])));
  for (const a of some) {
    for (const b of rest) {
      if (space(a.box, b.box) < least) {
        for (const s of a.triangles) {
          if (space(s[3], b.box) < least) {
            for (const t of b.triangles) {
              if (space(s[3], t[3]) < least) {
                least = Math.min(least, apart(s, t));
              }
            }
          }
        }
      }
    }
  }
  return least;
}

/** Pieces of a thing that touch nothing else of it. width: of the thing, which decides how small a gap still counts. */
export function looseParts(group, name, width, all = pieces(group)) {
  const reach = width * 0.0015;
  const parent = all.map((_, i) => i);
  const find = i => {
    while (parent[i] !== i) {
      i = parent[i] = parent[parent[i]];
    }
    return i;
  };
  const faults = [];
  for (let i = 0; i < all.length; i++) {
    for (let j = 0; j < i; j++) {
      if (find(i) !== find(j) && touch(all[i], all[j], reach)) {
        parent[find(i)] = find(j);
      }
    }
  }
  const sets = new Map();
  all.forEach((piece, i) => {
    const root = find(i);
    if (!sets.has(root)) {
      sets.set(root, []);
    }
    sets.get(root).push(piece);
  });
  const boxOf = set => set.reduce((box, p) => box.union(p.box), new THREE.Box3());
  const size = set => {
    const s = boxOf(set).getSize(new V());
    return s.x * s.y * s.z;
  };
  const loose = [...sets.values()].sort((a, b) => size(b) - size(a)).slice(1); // all but the vehicle itself
  const same = new Map();
  const n = x => x.toFixed(width < 1 ? 3 : 2); // the same part on both sides or on each bogie is named once
  for (const set of loose) {
    const box = boxOf(set);
    const s = box.getSize(new V());
    const c = box.getCenter(new V());
    const key = [s.x, s.y, s.z, c.y].map(x => x.toFixed(2)).join();
    if (same.has(key)) {
      same.get(key).count++;
    } else {
      same.set(key, { count: 1, set, s, c });
    }
  }
  for (const { count, set, s, c } of same.values()) {
    faults.push({
      check: 'loose part',
      text: `${name}: ${count > 1 ? `${count} parts` : 'a part'} of ${n(s.x)} x ${n(s.y)} x ${n(s.z)} m, ${(
        gapBetween(
          set,
          all.filter(p => !set.includes(p)),
        ) * 1000
      ).toFixed(0)} mm from anything else, at ${n(c.x)} across, ${n(c.y)} up, ${n(c.z)} along`,
      size: size(set),
    });
  }
  return faults;
}

export function checkVehicle(group, name, width, wheel) {
  const all = pieces(group);
  const faults = looseParts(group, name, width, all);
  const low = Math.min(...all.map(p => p.box.min.y));
  if (low > 0.001 || low < -wheel * 0.12) {
    faults.push({
      check: 'loose part',
      text: `${name}: its lowest point is ${(low * 1000).toFixed(0)} mm from the top of the rail`,
    });
  }
  return faults;
}

/** Every different vehicle of some trains, built by the page's own code. */
export function buildVehicles(rosters, gauge) {
  const plain = {};
  const materials = new Proxy(plain, {
    get: (known, name) => (known[name] ??= new THREE.MeshStandardMaterial({ name: String(name) })),
  });
  const trains = new Trains(new THREE.Scene(), materials, gauge, false);
  const seen = new Map();
  for (const roster of rosters) {
    trains.setRoster(roster);
    trains.vehicles.forEach((v, i) => {
      const last = roster[i + 1]?.train !== roster[i].train;
      const key = `${v.name}${last ? ', last of its train' : ''}`;
      if (!seen.has(key)) {
        seen.set(key, v);
      }
    });
  }
  return { trains, seen };
}

/** An engine with rods is looked at in four positions of its wheels. */
export function checkVehicles(rosters, gauge) {
  const { seen } = buildVehicles(rosters, gauge);
  const faults = new Map();
  for (const [name, v] of seen) {
    for (const turn of v.rods ? [0, 0.25, 0.5, 0.75] : [0]) {
      if (v.rods) {
        moveRods(v, turn * Math.PI * 2);
      }
      for (const f of checkVehicle(v.group, name, v.width, v.wheelRadius).sort(
        (a, b) => b.size - a.size,
      )) {
        if (!faults.has(f.text)) {
          faults.set(f.text, f);
        }
      }
    }
  }
  return [...faults.values()];
}
