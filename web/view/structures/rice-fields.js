// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Builds plots of rice: a bank of earth around each, still water or soil inside, and the plants, from young shoots in the water to stubble.
// Each stage says in the landscape file how it looks: the ground under it, and the colour and height of its plants.

import * as THREE from 'three';
import { keepStill } from '../still-scene.js';
import { join } from '../join.js';
import { seeded } from '../random.js';

const BANK = { top: 0.2, high: 0.22 }; // metres: half the width of its top, and its height above the plot
const SLOPE = 1.1; // metres outwards for each metre down
const OUTSIDE = 0.7; // metres that a bank goes down where no plot is beside it
const CLUMPS = 0.8; // metres between clumps of plants
const PIECE = 12; // plots whose plants are drawn together
const GROUND = 200; // shapes of ground that are drawn together
const WHOLE = 90; // metres
const SEEN = 500;

const inPlot = ({ x, z, heading }, u, v) => [
  x + u * Math.cos(heading) - v * Math.sin(heading),
  z + u * Math.sin(heading) + v * Math.cos(heading),
];

/** Turns a shape made around the middle of a plot to its place. */
const placed = (shape, { x, z, heading, floor }) =>
  shape.applyMatrix4(new THREE.Matrix4().makeRotationY(-heading).setPosition(x, floor, z));

const soil = (shape, [dry, bare, light]) => {
  const { count } = shape.attributes.position;
  const data = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    data.set([dry, bare, light], i * 3);
  }
  shape.setAttribute('color', new THREE.BufferAttribute(data, 3));
  return shape;
};

/** Grass on a bank is lit by the sky from above, also on its shaded side. */
function lifted(shape) {
  const { normal } = shape.attributes;
  const way = new THREE.Vector3();
  for (let i = 0; i < normal.count; i++) {
    way.fromBufferAttribute(normal, i).multiplyScalar(0.45);
    way.y += 1;
    normal.setXYZ(i, ...way.normalize());
  }
  return shape;
}

/**
 * One bank along a side of a plot, with slopes that grass can hold. s runs outwards from the edge. The ends grow with s, so that two banks meet
 * at a corner as the parts of a picture frame do. drop: how far the ground outside lies below the plot.
 */
function bank({ long, out }, [across, along], drop) {
  const fall = drop + 0.15;
  const profile = [
    [-BANK.top - BANK.high * 1.2, -0.1],
    [-BANK.top, BANK.high],
    [BANK.top, BANK.high],
    [BANK.top + (BANK.high + fall) * SLOPE, -fall],
  ];
  const position = [];
  const index = [];
  profile.forEach(([s, y], n) => {
    for (const end of [-1, 1]) {
      const a = end * (long / 2 + s);
      const b = out / 2 + s;
      position.push(across * b - along * a, y, along * b + across * a);
    }
    if (n) {
      const at = n * 2;
      index.push(at - 2, at - 1, at, at, at - 1, at + 1);
    }
  });
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  shape.setAttribute(
    'uv',
    new THREE.Float32BufferAttribute(new Array(profile.length * 4).fill(0), 2),
  );
  shape.setIndex(index);
  shape.computeVertexNormals();
  if (shape.attributes.normal.getY(2) < 0) {
    shape.setIndex(index.reverse());
    shape.computeVertexNormals();
  }
  return shape;
}

/** The banks of a plot. Between two plots stands one bank, and it belongs to the higher one. */
function banks(plot, terraces) {
  const { wide, deep, floor, i, j } = plot;
  const sides = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  return sides.flatMap(side => {
    const next = terraces.beside(plot, side);
    const isLower =
      next && (next.floor > floor || (next.floor === floor && next.i + next.j > i + j));
    const [long, out] = side[0] ? [deep, wide] : [wide, deep];
    const drop = next ? floor - next.floor : OUTSIDE;
    return isLower ? [] : [placed(bank({ long, out }, side, drop), plot)];
  });
}

/** A clump of rice: narrow blades that bend outwards. One metre high, so that a plot can say how high it stands. */
function clump() {
  const random = seeded(131);
  const position = [];
  const colour = [];
  for (let i = 0; i < 9; i++) {
    const around = (i / 9) * 6.283 + random() * 0.5;
    const [sin, cos] = [Math.sin(around), Math.cos(around)];
    const out = 0.05 + random() * 0.3;
    const reach = out + 0.1 + random() * 0.16;
    const wide = 0.022 + random() * 0.014;
    const tall = 0.75 + random() * 0.25;
    for (const [r, side, y] of [
      [out, -wide, 0],
      [out, wide, 0],
      [reach, 0, tall],
    ]) {
      position.push(sin * r + cos * side, y, cos * r - sin * side);
      colour.push(...Array(3).fill(y ? 1.15 : 0.6));
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  shape.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  shape.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(
      position.map((_, n) => (n % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  return shape;
}

/** Leaves let light through, so both sides of a blade are lit as the field is, from above. */
function leaf() {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 1,
  });
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      'vec3 normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); vec3 nonPerturbedNormal = normal;',
    );
  };
  return material;
}

/** The plants of a few plots at a time. They are planted when the eye comes near, and drawn ever thinner the further away they are. */
class Piece {
  constructor(site, plots, stages, shape, material) {
    Object.assign(this, { site, plots, stages, shape, material, mesh: null });
    const middle = axis => plots.reduce((sum, plot) => sum + plot[axis], 0) / plots.length;
    this.middle = new THREE.Vector3(middle('x'), middle('floor'), middle('z'));
    this.radius =
      Math.max(...plots.map(({ x, z }) => Math.hypot(x - this.middle.x, z - this.middle.z))) + 20;
  }

  plant() {
    const places = this.plots
      .flatMap(plot => rowsOf(plot, this.stages[plot.stage].plants))
      .sort((a, b) => a.order - b.order); // by chance, because the last ones are left out first
    this.all = places.length;
    this.mesh = standing(this.site.scene, this.shape, this.material, places);
  }

  /** Answers whether it had to be planted now, which takes a few milliseconds. */
  follow(eye, mayPlant) {
    const away = Math.max(0, this.middle.distanceTo(eye) - this.radius);
    const isNew = !this.mesh && away < SEEN && mayPlant;
    if (isNew) {
      this.plant();
    }
    if (this.mesh) {
      this.mesh.visible = away < SEEN;
      this.mesh.count = Math.ceil(this.all * Math.min(1, (WHOLE / Math.max(1, away)) ** 1.3));
    }
    return isNew;
  }
}

function plants(site, plots, stages) {
  const [shape, material] = [clump(), leaf()];
  const pieces = [];
  const planted = plots.filter(plot => stages[plot.stage].plants);
  for (let from = 0; from < planted.length; from += PIECE) {
    pieces.push(new Piece(site, planted.slice(from, from + PIECE), stages, shape, material));
  }
  return pieces;
}

function rowsOf(plot, look) {
  const places = [];
  const { wide, deep, random, floor } = plot;
  for (let u = -wide / 2 + 0.7; look && u < wide / 2 - 0.5; u += CLUMPS) {
    for (let v = -deep / 2 + 0.7; v < deep / 2 - 0.5; v += CLUMPS) {
      const [x, z] = inPlot(plot, u + random() * 0.25, v + random() * 0.25);
      places.push({ x, y: floor, z, look, shade: 0.85 + random() * 0.3, order: random() });
    }
  }
  return places;
}

function standing(scene, shape, material, places) {
  const mesh = new THREE.InstancedMesh(shape, material, places.length);
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const colour = new THREE.Color();
  places.forEach(({ x, y, z, look, shade, order }, i) => {
    matrix.compose(
      new THREE.Vector3(x, y, z),
      turn.setFromAxisAngle(up, order * 6.283),
      new THREE.Vector3(1.25, look.high * shade, 1.25),
    );
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, colour.setHSL(look.hue, look.saturation, look.light * shade));
  });
  mesh.computeBoundingSphere();
  mesh.receiveShadow = true;
  mesh.name = 'rice';
  scene.add(keepStill(mesh));
  return mesh;
}

/** Draws the rice around the eye. all: plant everything near at once, as for the first picture, and not one piece at a time. */
export function followRice(pieces, eye, all) {
  let planted = false;
  for (const piece of pieces) {
    planted = piece.follow(eye, all || !planted) || planted;
  }
}

/** Returns the pieces of the rice, for followRice. stages: how each stage looks. ground: [dry, bare, light] as in ground-material.js. water: whether it stands under water. */
export function riceFields(site, plots, stages) {
  const { m, scene, land } = site;
  const grounds = { soil: [], water: [] };
  for (const plot of plots) {
    const { ground, water } = stages[plot.stage];
    const floor = new THREE.PlaneGeometry(plot.wide, plot.deep, 1, 1).rotateX(-Math.PI / 2);
    grounds.soil.push(
      ...banks(plot, land.terraces).map(bank => soil(lifted(bank), [0.1, 0.2, 0.85])),
    );
    grounds[water ? 'water' : 'soil'].push(placed(soil(floor, ground), plot));
    land.keepClear.push([plot.x, plot.z, Math.hypot(plot.wide, plot.deep) / 2 + 0.4]);
  }
  const muddy = m.water.clone();
  muddy.color?.set('#75602f');
  muddy.opacity = 1;
  for (const [kind, shapes] of Object.entries(grounds)) {
    for (let from = 0; from < shapes.length; from += GROUND) {
      const mesh = new THREE.Mesh(
        join(shapes.slice(from, from + GROUND)),
        kind === 'water' ? muddy : m.ground,
      );
      mesh.name = 'a rice field';
      mesh.receiveShadow = true;
      scene.add(mesh);
    }
  }
  return plants(site, plots, stages);
}
