// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Builds plots of rice: a bank of earth around each, still water or soil inside, and the plants, from young shoots in the water to stubble.
// Each stage says in the landscape file how it looks: the ground under it, and the colour and height of its plants.

import * as THREE from 'three';
import { join } from '../join.js';
import { seeded } from '../random.js';

const BANK = { wide: 0.7, high: 0.28 };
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

function banks(plot) {
  const { wide, deep } = plot;
  const foot = 1.4;
  const side = (w, d, u, v) =>
    placed(
      new THREE.BoxGeometry(w, BANK.high + foot, d).translate(u, (BANK.high - foot) / 2, v),
      plot,
    );
  return [-1, 1].flatMap(s => [
    side(wide + BANK.wide, BANK.wide, 0, (s * deep) / 2),
    side(BANK.wide, deep, (s * wide) / 2, 0),
  ]);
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

/** The plants of a few plots at a time, as { mesh, middle, radius, all }: the further away, the fewer are drawn. */
function plants(site, plots, stages) {
  const [shape, material] = [clump(), leaf()];
  const pieces = [];
  for (let from = 0; from < plots.length; from += PIECE) {
    const places = plots
      .slice(from, from + PIECE)
      .flatMap(plot => rowsOf(plot, stages[plot.stage].plants))
      .sort((a, b) => a.order - b.order); // by chance, because the last ones are left out first
    if (places.length) {
      pieces.push(standing(site.scene, shape, material, places));
    }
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
  scene.add(mesh);
  const { center: middle, radius } = mesh.boundingSphere;
  return { mesh, middle, radius, all: places.length };
}

/** Draws the rice around the eye: whole up to 90 m, then ever thinner, and none beyond half a kilometre. */
export function thinRice(pieces, eye) {
  for (const { mesh, middle, radius, all } of pieces) {
    const away = Math.max(0, middle.distanceTo(eye) - radius);
    mesh.visible = away < SEEN;
    mesh.count = Math.ceil(all * Math.min(1, (WHOLE / Math.max(1, away)) ** 1.3));
  }
}

/** Returns the pieces of the rice, for thinRice. stages: how each stage looks. ground: [dry, bare, light] as in ground-material.js. water: whether it stands under water. */
export function riceFields(site, plots, stages) {
  const { m, scene, land } = site;
  const grounds = { soil: [], water: [] };
  for (const plot of plots) {
    const { ground, water } = stages[plot.stage];
    const floor = new THREE.PlaneGeometry(plot.wide, plot.deep, 1, 1).rotateX(-Math.PI / 2);
    grounds.soil.push(...banks(plot).map(bank => soil(bank, [0.1, 0.12, 1.25])));
    grounds[water ? 'water' : 'soil'].push(placed(soil(floor, ground), plot));
    land.keepClear.push([plot.x, plot.z, Math.hypot(plot.wide, plot.deep) / 2 + 0.4]);
  }
  const muddy = m.water.clone();
  muddy.color?.set('#8a6a42');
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
