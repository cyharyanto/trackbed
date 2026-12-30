// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Shapes that vehicles are made of, and the kit that gathers them. Nothing here knows any vehicle.

import * as THREE from 'three';
import { join } from '../join.js';
import { Coats } from './coats.js';

export const at = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = at(0, 1, 0);

/** Gathers pieces by material and joins them, so a detailed vehicle is still only a few things to draw. scale: how large the whole becomes. A paint may stand in place of a material: see coats.js. */
export function makeKit(scale = 1) {
  const pieces = new Map();
  const put = (material, shape, x = 0, y = 0, z = 0) => {
    shape.translate(x, y, z);
    if (material.coat) {
      shape = Coats.dress(shape, material);
      material = material.coat;
    }
    if (!pieces.has(material)) {
      pieces.set(material, []);
    }
    pieces.get(material).push(shape);
  };
  return {
    put,
    box: (material, w, h, l, x, y, z, turn) => {
      const shape = new THREE.BoxGeometry(w, h, l);
      if (turn) {
        shape.rotateX(turn[0]).rotateY(turn[1]).rotateZ(turn[2]);
      }
      put(material, shape, x, y, z);
    },
    tube: (material, r1, r2, l, x, y, z, axis = 'z', sides = 28) => {
      const shape = new THREE.CylinderGeometry(r1, r2, l, sides);
      if (axis === 'z') {
        shape.rotateX(Math.PI / 2);
      }
      if (axis === 'x') {
        shape.rotateZ(Math.PI / 2);
      }
      put(material, shape, x, y, z);
    },
    rod: (material, from, to, r) => {
      const way = to.clone().sub(from);
      const shape = new THREE.CylinderGeometry(r, r, way.length(), 8);
      shape.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, way.normalize()));
      const c = from.clone().add(to).multiplyScalar(0.5);
      put(material, shape, c.x, c.y, c.z);
    },
    hose: (material, points, r, sides = 6) =>
      put(
        material,
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3(points),
          Math.max(4, points.length * 3),
          r,
          sides,
        ),
      ),
    done: group => {
      for (const [material, shapes] of pieces) {
        const whole = join(shapes);
        if (scale !== 1) {
          whole.scale(scale, scale, scale);
        }
        const mesh = new THREE.Mesh(whole, material);
        mesh.castShadow = mesh.receiveShadow = true;
        group.add(mesh);
      }
      return group;
    },
  };
}

/** A solid through rings of points, one above the other, with flat faces. Every ring has the same number of points. */
export function loft(rings) {
  const middle = rings
    .flat()
    .reduce((sum, p) => sum.add(p), at(0, 0, 0))
    .divideScalar(rings.flat().length);
  const out = [];
  const count = rings[0].length;
  const face = (a, b, c) => {
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    if (n.lengthSq() < 1e-12) {
      return;
    }
    if (n.dot(a.clone().add(b).add(c).divideScalar(3).sub(middle)) < 0) {
      [b, c] = [c, b];
    }
    out.push(...a.toArray(), ...b.toArray(), ...c.toArray());
  };
  for (let r = 1; r < rings.length; r++) {
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      const [a, b, c, d] = [rings[r - 1][i], rings[r - 1][j], rings[r][j], rings[r][i]];
      face(a, b, c);
      face(a, c, d);
    }
  }
  for (const ring of [rings[0], rings.at(-1)]) {
    for (let i = 1; i < count - 1; i++) {
      face(ring[0], ring[i], ring[i + 1]);
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  shape.setAttribute(
    'uv',
    new THREE.Float32BufferAttribute(new Float32Array((out.length / 3) * 2), 2),
  );
  shape.computeVertexNormals();
  return shape;
}

/** The place of a flat face. right: the direction that is to the right for someone who looks at it from outside. */
export const facing = (origin, right, up = UP) => {
  const x = right.clone().normalize();
  const z = x.clone().cross(up).normalize();
  const y = z.clone().cross(x);
  return new THREE.Matrix4().makeBasis(x, y, z).setPosition(origin);
};

export function rounded(w, h, r, grow = 0) {
  const s = new THREE.Shape();
  const x = w / 2 + grow;
  const y = h / 2 + grow;
  const q = r + grow;
  s.moveTo(-x + q, -y);
  s.lineTo(x - q, -y);
  s.quadraticCurveTo(x, -y, x, -y + q);
  s.lineTo(x, y - q);
  s.quadraticCurveTo(x, y, x - q, y);
  s.lineTo(-x + q, y);
  s.quadraticCurveTo(-x, y, -x, y - q);
  s.lineTo(-x, -y + q);
  s.quadraticCurveTo(-x, -y, -x + q, -y);
  return s;
}

/** A flat outline with a thickness, in the middle of z = 0. */
export function slab(points, depth, { holes = [], bevel = 0 } = {}) {
  const flat = p => new THREE.Vector2(p[0], p[1]);
  const s = new THREE.Shape(points.map(flat));
  for (const hole of holes) {
    s.holes.push(new THREE.Path(hole.map(flat)));
  }
  return new THREE.ExtrudeGeometry(s, {
    depth: depth - bevel * 2,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 1,
    curveSegments: 5,
  }).translate(0, 0, -depth / 2 + bevel);
}
/** An outline drawn along the train and up, with its thickness across. */
export const profile = (points, thick, x, more) =>
  slab(points, thick, more)
    .rotateY(-Math.PI / 2)
    .translate(x, 0, 0);

/** A coil spring as one turned shape. */
export function spring(r, low, high, turns) {
  const points = [];
  const rise = (high - low) / turns;
  for (let i = 0; i <= turns * 2; i++) {
    points.push(new THREE.Vector2(i % 2 ? r : r * 0.74, low + (i * rise) / 2));
  }
  return new THREE.LatheGeometry(
    [new THREE.Vector2(0.001, low), ...points, new THREE.Vector2(0.001, high)],
    9,
  );
}
