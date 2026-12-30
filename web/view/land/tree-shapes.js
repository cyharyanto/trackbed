// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The shapes of trees, grown from a few sizes. Each tree is a list of parts: near shape and material, far shape and material,
// and for the leaves the crown, which the cameras look round.

import * as THREE from 'three';
import { join } from '../join.js';
import { seeded } from '../random.js';

/** The shapes of every tree of a climate, by name. Sizes are in metres. */
export const treeShapes = (materials, trees) =>
  Object.fromEntries(
    Object.entries(trees).map(([name, { form, seed, ...sizes }]) => [
      name,
      FORMS[form](materials, seed, sizes),
    ]),
  );

// Gums grow in stages: a pale trunk, a few climbing limbs, thinner branches, then hanging sprays of leaves.
// eslint-disable-next-line max-lines-per-function -- TODO: It grows the trunk, the branches and the leaves together. Make each a function that takes the tree so far.
function gumTree(materials, kind, { height, limbs, reach, spray, sprays, leaves, trunk, droop }) {
  const random = seeded(kind * 977 + 5);
  const wood = [];
  const leaf = [];
  const farWood = [];
  const farLeaf = [];
  const up = new THREE.Vector3(0, 1, 0);
  const limb = (points, r1, r2, sides) => {
    const curve = new THREE.CatmullRomCurve3(points);
    const isTrunk = r1 > 0.15;
    const rows = points.length * (isTrunk ? 5 : 2);
    const shape = new THREE.TubeGeometry(curve, rows, 1, sides, false);
    const p = shape.attributes.position;
    const uv = shape.attributes.uv;
    const long = curve.getLength();
    for (let i = 0; i <= rows; i++) {
      const centre = curve.getPointAt(i / rows);
      // A trunk spreads where it meets the ground.
      const foot =
        isTrunk && points[0].y < 0 ? r1 * 0.75 * Math.exp(-Math.max(0, centre.y) / 0.38) : 0;
      const r = r1 + (r2 - r1) * (i / rows) ** 0.8 + foot;
      for (let j = 0; j <= sides; j++) {
        const k = i * (sides + 1) + j;
        p.setXYZ(
          k,
          centre.x + (p.getX(k) - centre.x) * r,
          centre.y + (p.getY(k) - centre.y) * r,
          centre.z + (p.getZ(k) - centre.z) * r,
        );
        uv.setXY(k, (j / sides) * Math.max(1, Math.round(r1 * 5)), ((i / rows) * long) / 1.6);
      }
    }
    wood.push(shape);
    if (r1 > trunk * 0.3) {
      farWood.push(
        new THREE.CylinderGeometry(r2, r1, 1, 4, 1, true)
          .translate(0, 0.5, 0)
          .applyMatrix4(
            new THREE.Matrix4().compose(
              points[0],
              new THREE.Quaternion().setFromUnitVectors(
                up,
                points.at(-1).clone().sub(points[0]).normalize(),
              ),
              new THREE.Vector3(1, points[0].distanceTo(points.at(-1)), 1),
            ),
          ),
      );
    }
  };
  const tuft = (at, size, count, middle) => {
    cards(leaf, at, size, count, middle, spray, random);
    cards(farLeaf, at, size * 0.8, Math.ceil(count / 6), middle, spray * 1.75, rough);
  };
  const rough = seeded(kind * 31 + 7);
  const cards = (leaf, at, size, count, middle, spray, random) => {
    for (let i = 0; i < count; i++) {
      const away = new THREE.Vector3(
        random() - 0.5,
        (random() - 0.4) * 0.7,
        random() - 0.5,
      ).normalize();
      const place = at.clone().addScaledVector(away, size * (0.25 + random() * 0.6));
      const card = new THREE.PlaneGeometry(spray, spray, 1, 1);
      card.translate(0, droop ? -spray * 0.42 : 0, 0);
      card.applyQuaternion(
        new THREE.Quaternion().setFromEuler(
          droop
            ? new THREE.Euler((random() - 0.5) * 1.1, random() * 6.283, (random() - 0.5) * 0.9)
            : new THREE.Euler(-Math.PI / 2 + (random() - 0.5) * 1.3, random() * 6.283, 0, 'YXZ'),
        ),
      );
      card.translate(place.x, place.y, place.z);
      // Light each clump as one rounded mass.
      const out = place.clone().sub(middle).normalize();
      const n = card.attributes.normal;
      for (let v = 0; v < 4; v++) {
        n.setXYZ(v, out.x * 0.8, Math.abs(out.y) * 0.6 + 0.55, out.z * 0.8);
      }
      leaf.push(card);
    }
  };
  const lean = () => (random() - 0.5) * height * 0.09;
  const top = new THREE.Vector3(lean(), height * 0.52, lean());
  const middle = new THREE.Vector3(top.x, height * 0.72, top.z);
  const stem = [
    new THREE.Vector3(0, -0.8, 0),
    new THREE.Vector3(lean() * 0.4, height * 0.16, lean() * 0.4),
    new THREE.Vector3(top.x * 0.7 + lean() * 0.3, height * 0.36, top.z * 0.7),
    top,
  ];
  limb(stem, trunk, trunk * 0.62, 9);
  const bole = new THREE.CatmullRomCurve3(stem);
  for (let i = 0; i < limbs; i++) {
    const around = (i / limbs) * 6.283 + random() * 0.8;
    const out = reach * (0.6 + random() * 0.5);
    const rise = height * (0.18 + random() * 0.28);
    const start = i ? atHeight(bole, height * (0.3 + random() * 0.2)) : bole.getPoint(0.94);
    const tip = new THREE.Vector3(
      top.x + Math.cos(around) * out,
      top.y + rise,
      top.z + Math.sin(around) * out,
    );
    const elbow = start
      .clone()
      .lerp(tip, 0.5)
      .add(new THREE.Vector3(lean() * 0.3, -height * 0.04, lean() * 0.3));
    // The first one goes on where the stem ends, as wide as that.
    limb([start, elbow, tip], trunk * (i ? 0.42 : 0.62), trunk * 0.12, i ? 6 : 9);
    const branch = new THREE.CatmullRomCurve3([start, elbow, tip]);
    tuft(tip, spray * 0.85, sprays, middle);
    for (let j = 0; j < 3; j++) {
      const from = branch.getPoint(0.62 + j * 0.15);
      const end = from
        .clone()
        .add(
          new THREE.Vector3(
            (random() - 0.5) * reach * 0.9,
            height * (0.03 + random() * 0.11),
            (random() - 0.5) * reach * 0.9,
          ),
        );
      limb(
        [
          from,
          from
            .clone()
            .lerp(end, 0.5)
            .addScaledVector(up, height * 0.02),
          end,
        ],
        trunk * 0.13,
        trunk * 0.04,
        4,
      );
      tuft(end, spray * 0.7, Math.ceil(sprays * 0.7), middle);
    }
  }
  const m = materials;
  const crown = { high: height * 0.74, reach: reach * 1.15 + spray * 0.5 };
  return [
    {
      shape: join(wood),
      material: m.barkNear,
      far: join(farWood),
      farMaterial: m.barkFar,
      isBark: true,
    },
    {
      shape: join(leaf),
      material: m[leaves + 'Near'],
      far: join(farLeaf),
      farMaterial: m[leaves + 'Far'],
      crown,
    },
  ];
}

/** The place on a rising curve that is so high, so that what grows there grows from its middle. */
function atHeight(curve, y) {
  let [low, high] = [0, 1];
  for (let i = 0; i < 24; i++) {
    const t = (low + high) / 2;
    curve.getPoint(t).y < y ? (low = t) : (high = t);
  }
  return curve.getPoint(low);
}

// A stem with a crown of long fronds that rise, then hang. rise is the angle of the innermost ones, droop how far they bend.
function palmTree(
  materials,
  kind,
  { height, fronds, long, wide, trunk, lean, rise, droop, leaves },
) {
  const random = seeded(kind * 977 + 5);
  const top = new THREE.Vector3(lean, height, lean * 0.4);
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.6, 0),
    new THREE.Vector3(lean * 0.25, height * 0.35, lean * 0.1),
    top,
  ]);
  const frond = (list, parts, around, up, size, breadth) => {
    const position = [];
    const normal = [];
    const uv = [];
    const index = [];
    const sin = Math.sin(around);
    const cos = Math.cos(around);
    let out = 0;
    let y = 0;
    for (let i = 0; i <= parts; i++) {
      const t = i / parts;
      const angle = up - droop * t ** 1.3;
      if (i) {
        out += (Math.cos(angle) * size) / parts;
        y += (Math.sin(angle) * size) / parts;
      }
      for (const s of [-1, 0, 1]) {
        position.push(
          top.x + cos * out - (sin * s * breadth) / 2,
          top.y + y - Math.abs(s) * breadth * 0.17,
          top.z + sin * out + (cos * s * breadth) / 2,
        );
        normal.push(cos * 0.45 - sin * s * 0.25, 0.85, sin * 0.45 + cos * s * 0.25);
        uv.push(0.5 + s * 0.5, 1 - t);
      }
    }
    for (let i = 0; i < parts; i++) {
      for (const s of [0, 1]) {
        const a = i * 3 + s;
        index.push(a, a + 1, a + 3, a + 1, a + 4, a + 3);
      }
    }
    const shape = new THREE.BufferGeometry();
    for (const [name, data, n] of [
      ['position', position, 3],
      ['normal', normal, 3],
      ['uv', uv, 2],
    ]) {
      shape.setAttribute(name, new THREE.Float32BufferAttribute(data, n));
    }
    shape.setIndex(index);
    list.push(shape);
  };
  const near = [];
  const far = [];
  const few = Math.ceil(fronds * 0.45);
  for (let i = 0; i < fronds; i++) {
    const age = i / fronds;
    frond(
      near,
      6,
      i * 2.4 + random() * 0.3,
      rise - age * (rise + 0.25),
      long * (0.85 + random() * 0.25) * (0.75 + age * 0.25),
      wide,
    );
  }
  for (let i = 0; i < few; i++) {
    const age = i / few;
    frond(far, 2, i * 2.4, rise - age * (rise + 0.25), long * 0.95, wide * 1.35);
  }
  const stem = new THREE.TubeGeometry(curve, 8, trunk, 9, false);
  const pole = new THREE.CylinderGeometry(trunk, trunk, height, 4, 1, true).translate(
    lean * 0.5,
    height / 2,
    lean * 0.2,
  );
  const m = materials;
  {
    const uv = stem.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getY(i) * 2, (uv.getX(i) * height) / 1.6);
    }
  }
  return [
    { shape: stem, material: m.barkNear, far: pole, farMaterial: m.barkFar },
    {
      shape: join(near),
      material: m[leaves + 'Near'],
      far: join(far),
      farMaterial: m[leaves + 'Far'],
      crown: { high: height, reach: long * 0.8 },
    },
  ];
}

const FORMS = { limbs: gumTree, palm: palmTree };
