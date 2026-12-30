// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// A builder for each kind of part that a look file can list. format.js says which words each part has. To add a kind of part, add it there and here.
//
// Each builder gets c, what it works with: kit (gathers shapes), paint (the part's paint), p (a point of the file in its place on this copy of the part),
// s and e (-1 on the copy at the other side or the other end), face (turns the name of a face into a place), random, and the vehicle's materials.

import * as THREE from 'three';
import { noise } from '../random.js';
import { at, facing, loft, rounded, slab, profile } from './shapes.js';

/** The corners of a cab at each height, for a front of three faces. A ring is [height, half the width, half of the middle face, how far back the middle
 * face is from the front, how far back the corner is]. */
const cabRings = ({ rings, front, back }) =>
  rings.map(([y, half, face, nose, side]) => [
    at(half, y, back),
    at(half, y, front + side),
    at(face, y, front + nose),
    at(-face, y, front + nose),
    at(-half, y, front + side),
    at(-half, y, back),
  ]);

export const BUILD = {
  box: (c, { size, at: a, turn }) => {
    const q = c.p(a);
    c.kit.box(
      c.paint,
      ...size,
      q.x,
      q.y,
      q.z,
      turn && [turn[0] * c.e, turn[1] * c.s * c.e, turn[2] * c.s],
    );
  },
  tube: (c, { r, long, at: a, axis, sides = 16 }) => {
    const q = c.p(a);
    let [r1, r2] = [r, r].flat();
    if (Array.isArray(r)) {
      [r1, r2] = (axis === 'z' && c.e < 0) || (axis === 'x' && c.s < 0) ? [r[1], r[0]] : r;
    }
    c.kit.tube(c.paint, r1, r2, long, q.x, q.y, q.z, axis, sides);
  },
  rod: (c, { from, to, r }) => c.kit.rod(c.paint, c.p(from), c.p(to), r),
  hose: (c, { through, r, sides }) => c.kit.hose(c.paint, through.map(c.p), r, sides),
  handle: (c, { from, to, r, off }) => {
    const ends = [c.p(from), c.p(to)];
    const foot = c.way(off);
    c.kit.rod(c.paint, ...ends, r);
    for (const p of ends) {
      c.kit.rod(c.paint, p, p.clone().add(foot), r);
    }
  },
  ring: (c, { r, thick, at: a, axis = 'z' }) => {
    const shape = new THREE.TorusGeometry(r, thick, 5, 24);
    if (axis === 'x') {
      shape.rotateY(Math.PI / 2);
    }
    if (axis === 'y') {
      shape.rotateX(Math.PI / 2);
    }
    c.kit.put(c.paint, shape, ...c.p(a).toArray());
  },
  // An outline turned round an axis, as on a lathe: [how far from the axis, how far along it].
  turned: (c, { outline, at: a, axis = 'y', sides = 32 }) => {
    const way = axis === 'z' ? c.e : 1;
    const points = outline.map(([r, along]) => new THREE.Vector2(r, along * way));
    if (points[0].y > points.at(-1).y) {
      points.reverse();
    }
    const shape = new THREE.LatheGeometry(points, sides);
    if (axis === 'z') {
      shape.rotateX(Math.PI / 2);
    }
    c.kit.put(c.paint, shape, ...c.p(a).toArray());
  },
  // Rivets in a circle round the length of the vehicle.
  rivets: (c, { r, count, size, at: a }) => {
    const { x, y, z } = c.p(a);
    for (let i = 0; i < count; i++) {
      const turn = (i / count) * Math.PI * 2;
      c.kit.put(
        c.paint,
        new THREE.SphereGeometry(size, 6, 4),
        x + Math.cos(turn) * r,
        y + Math.sin(turn) * r,
        z,
      );
    }
  },
  // An outline across the train and up, drawn out along it.
  section: (c, { outline, from, to }) => {
    const a = c.p([0, 0, from]).z;
    const b = c.p([0, 0, to]).z;
    c.kit.put(
      c.paint,
      slab(
        outline.map(([x, y]) => [x * c.s, y]),
        Math.abs(b - a),
      ).translate(0, 0, (a + b) / 2),
    );
  },
  profile: (c, { outline, thick, x, bevel, holes = [] }) => {
    const flat = points =>
      points.map(([z, y]) => {
        const q = c.p([0, y, z]);
        return [q.z, q.y];
      });
    c.kit.put(c.paint, profile(flat(outline), thick, x * c.s, { bevel, holes: holes.map(flat) }));
  },
  // A pressed rib, wide at the metal and narrow outside: [width, height, how far it stands off].
  rib: (c, { size: [w, h, d], at: a, face = 'side' }) =>
    c.kit.put(
      c.paint,
      slab(
        [
          [-w / 2, 0],
          [-w * 0.3, d],
          [w * 0.3, d],
          [w / 2, 0],
        ],
        h,
      )
        .rotateX(Math.PI / 2)
        .applyMatrix4(c.face(face, a)),
    ),
  cab: (c, o) => c.kit.put(c.paint, loft(cabRings(o))),
  // A number below 0 for the width turns the picture round. A sheet is one of four, taken by chance.
  plate: (c, { name, size, at: a, face = 'side', out = 0.003 }) => {
    const sheet = name === 'sheet';
    const turn = sheet && c.random() < 0.5 ? -1 : 1;
    c.kit.put(
      c.coats.plates,
      c.coats
        .plate(
          sheet ? `sheet${Math.floor(c.random() * 4)}` : name,
          size[0] * turn,
          size[1],
          c.paint.colour,
        )
        .translate(0, 0, out)
        .applyMatrix4(c.face(face, a)),
    );
  },
  // aside: how far to the right of its place it is written, as its reader sees it, on either side of the vehicle.
  text: (c, { text, height, at: a, face = 'side', out = 0.003, aside = 0 }) => {
    const place = c.face(face, a);
    const letters = [...c.say(text)];
    letters.forEach((letter, i) => {
      if (letter !== ' ') {
        c.kit.put(
          c.coats.plates,
          c.coats
            .plate(letter, height * 0.8, height, c.paint.colour)
            .translate((i - (letters.length - 1) / 2) * height * 0.6 + aside, 0, out)
            .applyMatrix4(place),
        );
      }
    });
  },
  // Glass in a rubber seal that stands off the metal round it.
  pane: (c, { size: [w, h], at: a, round = 0.06, face = 'side' }) => {
    const place = c.face(face, a);
    const deep = depth => ({ depth, bevelEnabled: false, curveSegments: 4 });
    const seal = rounded(w, h, round, 0.045);
    seal.holes.push(rounded(w, h, round));
    c.kit.put(
      c.coats.paint('#141414', 0.1),
      new THREE.ExtrudeGeometry(seal, deep(0.035)).translate(0, 0, -0.005).applyMatrix4(place),
    );
    c.kit.put(
      c.materials.glass,
      new THREE.ExtrudeGeometry(rounded(w + 0.01, h + 0.01, round), deep(0.02))
        .translate(0, 0, -0.005)
        .applyMatrix4(place),
    );
  },
  // A carriage window. It shows one of the pictures of what is inside, taken by chance.
  saloon: (c, { size: [w, h], at: a }) => {
    const { x, y, z } = c.p(a);
    const shape = new THREE.BoxGeometry(0.034, h, w);
    const { uv } = shape.attributes;
    const n = Math.floor(c.random() * c.materials.seats);
    for (let k = 0; k < uv.count; k++) {
      uv.setX(k, (uv.getX(k) + n) / c.materials.seats);
    }
    c.kit.put(c.materials.saloon, shape, x, y, z);
  },
  // lit: front means only at the front of the engine that leads. glow: a coloured lens, which stays dark.
  lamp: (c, { r, at: a, lit, glow }) => {
    const q = c.p(a);
    const out = c.e * Math.sign(a[2]);
    const on = lit === 'always' || (lit !== 'never' && c.leads && q.z < 0);
    c.kit.tube(
      glow ? c.coats.paint('#141414', 0.3) : c.materials.bright,
      r * 1.27,
      r * 1.27,
      0.05,
      q.x,
      q.y,
      q.z,
      'z',
      20,
    );
    c.kit.tube(
      glow ? c.coats.paint(glow, 0) : on ? c.materials.lamp : c.materials.darkLamp,
      r,
      r,
      0.02,
      q.x,
      q.y,
      q.z + out * 0.028,
      'z',
      20,
    );
  },
  // A coupler with its pocket, a lever to open it, and air hoses. The head has a turning knuckle on one side and a guard arm on the other.
  coupler: (c, { at: a, hoses = 1 }) => {
    const { kit } = c;
    const { x: x0, y, z } = c.p(a);
    const way = Math.sign(z);
    const iron = c.coats.paint('#4b4641', 0.7);
    const cast = c.coats.paint('#5b4c40', 0.6);
    const paint = (colour, dust) => c.coats.paint(colour, dust);
    kit.box(iron, 0.24, 0.26, 0.5, x0, y, z - way * 0.12);
    kit.box(cast, 0.16, 0.17, 0.24, x0, y, z + way * 0.13);
    const head = slab(
      [
        [-0.15, -0.09],
        [0.12, -0.09],
        [0.15, 0.03],
        [0.1, 0.1],
        [-0.02, 0.08],
        [-0.09, 0.15],
        [-0.14, 0.27],
        [-0.2, 0.25],
        [-0.19, 0.06],
      ],
      0.24,
      { bevel: 0.02 },
    ).rotateX(Math.PI / 2);
    if (way < 0) {
      head.rotateY(Math.PI);
    }
    kit.put(cast, head, x0, y, z + way * 0.3);
    kit.tube(cast, 0.062, 0.062, 0.3, x0 + way * 0.1, y, z + way * 0.37, 'y', 12);
    kit.box(cast, 0.13, 0.27, 0.07, x0 + way * 0.045, y, z + way * 0.43, [0, -way * 0.35, 0]);
    kit.tube(paint('#8a7f72', 0.2), 0.022, 0.022, 0.36, x0 + way * 0.1, y, z + way * 0.37, 'y', 8);
    const lever = [
      at(x0 - 0.02, y + 0.12, z + way * 0.12),
      at(x0 - 0.02, y + 0.3, z - way * 0.05),
      at(x0 - 1.05, y + 0.26, z - way * 0.12),
      at(x0 - 1.05, y - 0.02, z - way * 0.04),
    ];
    for (let i = 1; i < 4; i++) {
      kit.rod(iron, lever[i - 1], lever[i], 0.012);
    }
    for (let i = 0; i < hoses; i++) {
      const x = way * (0.42 + i * 0.13);
      kit.hose(
        paint('#141414', 0.5),
        [
          at(x, y - 0.06, z - way * 0.12),
          at(x, y - 0.1, z + way * 0.08),
          at(x * 0.92, y - 0.36, z + way * 0.2),
          at(x * 0.7, y - 0.5, z + way * 0.32),
        ],
        0.024,
      );
      kit.box(paint(i ? '#30506e' : '#b3271c', 0.3), 0.05, 0.05, 0.1, x, y - 0.06, z - way * 0.1);
      kit.rod(iron, at(x, y - 0.06, z - way * 0.1), at(x, y - 0.06, z - way * 0.45), 0.018);
      kit.tube(paint('#8a8a86', 0.3), 0.035, 0.035, 0.07, x * 0.7, y - 0.5, z + way * 0.33, 'z', 8);
    }
  },
  // A load of coal: a heap, highest in the middle, with lumps on it.
  heap: (c, { size: [w, l], at: a, rise = 0.4 }) => {
    const shape = new THREE.PlaneGeometry(w, l, 14, 64).rotateX(-Math.PI / 2);
    const pos = shape.attributes.position;
    const uv = shape.attributes.uv;
    const { random } = c;
    const seed = Math.floor(random() * 1e6);
    const base = c.p(a);
    for (let i = 0; i < pos.count; i++) {
      const q = pos.getX(i) / (w / 2);
      const z = pos.getZ(i);
      const edge = Math.min(1, (1 - Math.abs(q)) * 1.7) * Math.min(1, (l / 2 - Math.abs(z)) * 0.8);
      pos.setY(
        i,
        edge * (rise + 0.14 * Math.sin(z * 1.15 + seed) + noise(q * 3, z * 1.6, seed) * 0.12) +
          noise(q * 9, z * 5.5, seed + 1) * 0.035,
      );
      uv.setXY(i, (uv.getX(i) * w) / 1.1, (uv.getY(i) * l) / 1.1);
    }
    shape.computeVertexNormals();
    const spots = Array.from({ length: 90 }, () => {
      const n = Math.floor(random() * pos.count);
      return [pos.getX(n), pos.getY(n), pos.getZ(n)];
    });
    c.kit.put(c.materials.coal, shape, ...base.toArray());
    for (const [x, y, z] of spots) {
      c.kit.put(
        c.materials.coal,
        new THREE.IcosahedronGeometry(0.035 + random() ** 3 * 0.11, 0)
          .scale(1, 0.6 + random() * 0.4, 0.8 + random() * 0.6)
          .rotateY(random() * 6)
          .rotateX(random()),
        base.x + x,
        base.y + y,
        base.z + z,
      );
    }
  },
  // What stays in an empty wagon.
  crumbs: (c, { size: [w, l], at: a, count = 9 }) => {
    const base = c.p(a);
    const { random } = c;
    c.kit.box(c.materials.coal, w, 0.03, l, base.x, base.y, base.z);
    for (let i = 0; i < count; i++) {
      c.kit.put(
        c.materials.coal,
        new THREE.IcosahedronGeometry(0.2 + random() * 0.5, 1).scale(1, 0.14, 1.4),
        base.x + (random() - 0.5) * (w - 1),
        base.y + 0.02,
        base.z + (random() - 0.5) * (l - 2),
      );
    }
  },
};

/** The place of a named face for a copy of a part. Letters on it are never mirrored. */
export function faceOf(face, origin, s, e) {
  if (face === 'side') {
    return facing(origin, at(0, 0, -Math.sign(origin.x || 1)));
  }
  if (face === 'top') {
    return facing(origin, at(1, 0, 0), at(0, 0, -1));
  }
  if (face === 'front' || face === 'back') {
    return facing(origin, at((face === 'front' ? -1 : 1) * e, 0, 0));
  }
  const {
    right: [x, y, z],
    up,
  } = face;
  return facing(origin, at(x * s, y, z * e).multiplyScalar(s * e), at(up[0] * s, up[1], up[2] * e));
}
