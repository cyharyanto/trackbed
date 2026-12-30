// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Sprays of hanging leaves, put together from photographed ones, or drawn. They stand for whole twigs on a tree.

import * as THREE from 'three';
import { seeded } from '../random.js';

// A drawing as two pictures, one of its colours and one of its shape.
const pair = (draw, ground, anisotropy, size = 1024) =>
  [false, true].map(shape => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const c = canvas.getContext('2d');
    c.fillStyle = shape ? '#000' : ground;
    c.fillRect(0, 0, size, size);
    draw(c, size, shape);
    const texture = new THREE.CanvasTexture(canvas);
    if (!shape) {
      texture.colorSpace = THREE.SRGBColorSpace;
    }
    texture.anisotropy = anisotropy;
    return texture;
  });

// One leaf or frond, cut out by its shape picture, and kept as a small canvas.
const cut = (colour, shape, [x0, x1, y0, y1], white) => {
  const image = colour.image;
  const w = Math.round((x1 - x0) * image.width);
  const h = Math.round((y1 - y0) * image.height);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  const at = source => [
    source,
    x0 * source.width,
    y0 * source.height,
    (x1 - x0) * source.width,
    (y1 - y0) * source.height,
    0,
    0,
    w,
    h,
  ];
  c.drawImage(...at(shape.image));
  const mask = c.getImageData(0, 0, w, h);
  c.drawImage(...at(image));
  const out = c.getImageData(0, 0, w, h);
  for (let i = 0; i < out.data.length; i += 4) {
    out.data[i + 3] = mask.data[i];
    if (white) {
      out.data[i] = out.data[i + 1] = out.data[i + 2] = 255;
    }
  }
  c.putImageData(out, 0, 0);
  return canvas;
};
// Where single leaves are in the photograph: left, right, top and bottom, as shares of its size.
const LEAVES = [
  [0.52, 0.672, 0.324, 0.895],
  [0.828, 0.938, 0.379, 0.812],
  [0.684, 0.789, 0.41, 0.816],
  [0.336, 0.402, 0.418, 0.781],
];
// Long, narrow leaves that hang from bent twigs.
const gumSpray = (gum, gumShape) => (c, size, shape) => {
  const cuts = LEAVES.map(at => cut(gum, gumShape, at, shape));
  const random = seeded(71);
  c.lineCap = 'round';
  c.strokeStyle = shape ? '#fff' : '#8a6f55';
  for (let twig = 0; twig < 9; twig++) {
    const lean = (twig - 4) * 0.27 + (random() - 0.5) * 0.2;
    const bend = lean * 0.5 + (random() - 0.5) * 0.4;
    const length = size * (0.5 + random() * 0.3);
    const point = t => {
      const a = lean + (bend - lean) * t;
      return [size / 2 + Math.sin(a) * length * t, size * 0.05 + Math.cos(a) * length * t];
    };
    c.lineWidth = size * 0.006;
    c.beginPath();
    c.moveTo(...point(0));
    for (let t = 0.1; t <= 1; t += 0.1) {
      c.lineTo(...point(t));
    }
    c.stroke();
    for (let i = 0; i < 30; i++) {
      const [x, y] = point(0.1 + (i / 30) * 0.9);
      const leaf = cuts[Math.floor(random() * cuts.length)];
      const long = size * (0.1 + random() * 0.06);
      c.save();
      c.translate(x, y);
      c.rotate((random() - 0.5) * 1.7);
      c.scale(long / leaf.height, long / leaf.height);
      c.drawImage(leaf, -leaf.width / 2, 0);
      c.restore();
    }
  }
};
// Fronds of small leaves in a ring.
const fernSpray = (fern, fernShape) => (c, size, shape) => {
  const frond = cut(fern, fernShape, [0.16, 0.984, 0.051, 0.461], shape);
  const random = seeded(73);
  for (let i = 0; i < 9; i++) {
    const long = size * (0.42 + random() * 0.14);
    c.save();
    c.translate(size / 2, size / 2);
    c.rotate((i / 9) * 6.283 + random() * 0.4);
    c.scale(long / frond.width, long / frond.width);
    c.drawImage(frond, 0, -frond.height / 2);
    c.restore();
  }
};
// One frond of a palm, drawn from its stalk at the bottom to its tip: narrow leaflets on both sides, brighter to one edge.
const palmFrond = (c, size, shape) => {
  const random = seeded(79);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 74; i++) {
      const t = i / 74;
      const y = size * (0.04 + t * 0.9);
      const long =
        size * 0.47 * Math.sin(Math.PI * (0.12 + t * 0.84)) ** 0.7 * (0.85 + random() * 0.15);
      const rise = size * (0.07 + t * 0.1) * (0.8 + random() * 0.4);
      const wide = size * 0.0085;
      c.fillStyle = shape
        ? '#fff'
        : `hsl(${84 + random() * 14}, ${38 + random() * 12}%, ${23 + random() * 13}%)`;
      c.beginPath();
      c.moveTo(size / 2, y - wide);
      c.quadraticCurveTo(
        size / 2 + s * long * 0.6,
        y + rise * 0.4 - wide,
        size / 2 + s * long,
        y + rise,
      );
      c.quadraticCurveTo(size / 2 + s * long * 0.6, y + rise * 0.4 + wide, size / 2, y + wide);
      c.fill();
    }
  }
  c.fillStyle = shape ? '#fff' : '#8d8a4c';
  c.fillRect(size * 0.489, 0, size * 0.022, size * 0.96);
};
// A banana leaf: broad, torn along its veins, with a pale rib.
const bananaLeaf = (c, size, shape) => {
  const random = seeded(83);
  for (const s of [-1, 1]) {
    for (let y = 0.05; y < 0.97;) {
      const tall = 0.02 + random() * 0.06;
      const edge = t => size * 0.4 * Math.sin(Math.PI * Math.min(1, 0.06 + t * 0.92)) ** 0.55;
      c.fillStyle = shape
        ? '#fff'
        : `hsl(${82 + random() * 12}, ${46 + random() * 10}%, ${29 + random() * 9}%)`;
      c.beginPath();
      c.moveTo(size / 2, y * size);
      c.lineTo(size / 2 + s * edge(y), (y + 0.035) * size);
      c.lineTo(size / 2 + s * edge(y + tall), (y + tall + 0.028) * size);
      c.lineTo(size / 2, (y + tall) * size);
      c.fill();
      y += tall;
    }
  }
  c.fillStyle = shape ? '#fff' : '#b9c078';
  c.fillRect(size * 0.488, 0, size * 0.024, size * 0.97);
};

/** The leaves of each kind of tree as two materials, for near and for far trees. */
export async function sprays(assets) {
  const [gum, gumShape, fern, fernShape] = await Promise.all([
    assets.picture(`models/shrub/textures/shrub_02_diff_${assets.leafSize ?? '1k'}.jpg`),
    assets.picture('models/shrub/alpha.jpg', false),
    assets.picture('leaves/jacaranda-diff.jpg'),
    assets.picture('leaves/jacaranda-alpha.jpg', false),
  ]);
  const draw = (drawing, ground) => pair(drawing, ground, assets.quality.anisotropy);
  const make = ([map, alphaMap], colour) =>
    ['near', 'far'].map(part => {
      const material = new THREE.MeshStandardMaterial({
        map,
        alphaMap,
        alphaTest: 0.45,
        side: THREE.DoubleSide,
        roughness: 0.72,
        color: colour,
      });
      // The leaves of a far tree cast no shade on each other. They are darker instead, or a wood would turn pale where the full trees end.
      if (part === 'far') {
        material.color.multiplyScalar(0.62);
      }
      assets.animate(material, { sway: 0.0035, part });
      return material;
    });
  return {
    palm: make(draw(palmFrond, '#54662f'), '#ffffff'),
    banana: make(draw(bananaLeaf, '#5f7d33'), '#ffffff'),
    gum: make(draw(gumSpray(gum, gumShape), '#7d8a66'), '#c4d69a'),
    jacaranda: make(draw(fernSpray(fern, fernShape), '#5d6f36'), '#ffffff'),
  };
}
