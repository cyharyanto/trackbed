// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Plain things that stand in for a picture, a sky or a model that did not arrive.

import * as THREE from 'three';

const PLAIN = 64; // points across: leaves are cut out of some pictures, so there must be enough of it
/** A small picture of one colour, in the place of a picture that did not arrive. */
export function plainPicture(red, green, blue) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PLAIN;
  const pen = canvas.getContext('2d');
  pen.fillStyle = `rgb(${red}, ${green}, ${blue})`;
  pen.fillRect(0, 0, PLAIN, PLAIN);
  return new THREE.CanvasTexture(canvas);
}

/** A pale sky without clouds or sun, brighter above than below. */
export function plainSky() {
  const rows = [
    [0.18, 0.2, 0.17],
    [0.55, 0.6, 0.62],
    [0.75, 0.85, 0.95],
    [0.35, 0.55, 0.9],
  ];
  const texture = new THREE.DataTexture(
    new Float32Array(rows.flatMap(([r, g, b]) => [r, g, b, 1, r, g, b, 1])),
    2,
    rows.length,
    THREE.RGBAFormat,
    THREE.FloatType,
  );
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** Shapes too small to be seen, in the place of a plant or rock that did not arrive. */
export function plainModel() {
  const shape = new THREE.PlaneGeometry(0.001, 0.001);
  shape.computeBoundingSphere();
  const material = new THREE.MeshStandardMaterial({ map: plainPicture(120, 130, 100) });
  return { shapes: Array(MOST_SHAPES).fill(shape), material };
}
const MOST_SHAPES = 16; // no model has more
