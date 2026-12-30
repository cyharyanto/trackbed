// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The materials that all vehicles share: lamps, windows, coal, fire and a few paints.

import * as THREE from 'three';
import { seeded } from '../random.js';

/** How many pictures of the inside of a carriage lie side by side on the material saloon. */
export const SEATS = 6;

const FINE = 3; // picture points for each unit that the inside of a carriage is painted in: a passenger looks at it from arm's length

const gloss = (color, roughness = 0.28) =>
  new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness: 0.1,
    clearcoat: 0.7,
    clearcoatRoughness: 0.18,
  });

// What shows through a carriage window: panelling, a luggage rack, seat backs, the window opposite, and some of the passengers.
function saloonPicture(night) {
  const canvas = document.createElement('canvas');
  const w = 256;
  const h = 176;
  const random = seeded(83);
  canvas.width = w * SEATS * FINE;
  canvas.height = h * FINE;
  const c = canvas.getContext('2d');
  c.scale(FINE, FINE);
  const shade = night ? 1 : 0.42;
  const tone = (r, g, b) => `rgb(${(r * shade) | 0},${(g * shade) | 0},${(b * shade) | 0})`;
  for (let n = 0; n < SEATS; n++) {
    c.save();
    c.beginPath();
    c.rect(n * w, 0, w, h);
    c.clip();
    c.translate(n * w, 0);
    c.fillStyle = tone(236, 206, 150);
    c.fillRect(0, 0, w, h);
    c.fillStyle = tone(122, 76, 42);
    c.fillRect(0, h * 0.62, w, h);
    c.fillStyle = night ? '#0a0e16' : '#8fa3a8';
    c.fillRect(w * 0.24, h * 0.2, w * 0.52, h * 0.44);
    c.strokeStyle = tone(96, 60, 34);
    c.lineWidth = 7;
    c.strokeRect(w * 0.24, h * 0.2, w * 0.52, h * 0.44);
    c.strokeStyle = tone(170, 130, 70);
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(0, h * 0.1);
    c.lineTo(w, h * 0.1);
    c.stroke();
    if (random() < 0.7) {
      c.fillStyle = tone(110, 62, 38);
      c.fillRect(w * (0.1 + random() * 0.5), h * 0.01, 58, 14);
    }
    for (const x of [-0.06, 0.86]) {
      c.fillStyle = tone(126, 38, 34);
      c.beginPath();
      c.roundRect(w * x, h * 0.42, w * 0.2, h * 0.7, 14);
      c.fill();
    }
    for (const x of [0.2, 0.8]) {
      if (random() < 0.55) {
        const skin = [
          [224, 178, 140],
          [170, 118, 82],
          [118, 76, 52],
        ][Math.floor(random() * 3)];
        const top = [
          [64, 92, 140],
          [160, 60, 48],
          [86, 120, 84],
          [190, 176, 150],
        ][Math.floor(random() * 4)];
        const y = h * (0.36 + random() * 0.05);
        c.fillStyle = tone(...top);
        c.beginPath();
        c.ellipse(w * x, y + 82, 36, 58, 0, 0, 7);
        c.fill();
        c.fillStyle = tone(...skin);
        c.beginPath();
        c.ellipse(w * x, y, 17, 22, 0, 0, 7);
        c.fill();
        c.fillStyle = tone(52, 34, 24);
        c.beginPath();
        c.ellipse(w * x, y - 9, 19, 16, 0, Math.PI, 0);
        c.fill();
      }
    }
    for (const x of [0, 0.93]) {
      c.fillStyle = tone(150, 52, 44);
      c.fillRect(w * x, 0, w * 0.07, h);
    }
    c.restore();
  }
  // Old glass and the distance to the far wall soften everything inside.
  const soft = document.createElement('canvas');
  soft.width = canvas.width;
  soft.height = canvas.height;
  const s = soft.getContext('2d');
  s.filter = 'blur(3.5px) saturate(0.75)';
  s.drawImage(canvas, 0, 0);
  const map = new THREE.CanvasTexture(soft);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

/** surfaces: the materials that vehicles share with the rest of the picture, such as ballast, which coal is made from. */
export function vehicleMaterials(surfaces, night) {
  const picture = saloonPicture(night);
  return {
    black: gloss('#141517', 0.38),
    red: gloss('#a8241b'),
    seat: new THREE.MeshStandardMaterial({ color: '#6b241d', roughness: 0.7 }),
    lamp: new THREE.MeshStandardMaterial({
      color: '#fff',
      emissive: '#fff0c8',
      emissiveIntensity: night ? 14 : 4,
    }),
    darkLamp: new THREE.MeshStandardMaterial({
      color: '#aeb6b8',
      roughness: 0.12,
      metalness: 0.6,
    }),
    tail: new THREE.MeshStandardMaterial({
      color: '#400',
      emissive: '#ff1a0c',
      emissiveIntensity: night ? 6 : 2,
    }),
    room: new THREE.MeshStandardMaterial({
      color: '#1a2226',
      roughness: 0.06,
      metalness: 0.35,
      emissive: '#ffcf8a',
      emissiveIntensity: night ? 1.1 : 0,
      envMapIntensity: 1.5,
    }),
    saloon: new THREE.MeshPhysicalMaterial({
      map: picture,
      emissiveMap: picture,
      roughness: 0.04,
      metalness: 0,
      ior: 2.1,
      envMapIntensity: 1.5,
      emissive: '#ffffff',
      emissiveIntensity: night ? 0.7 : 0.12,
    }),
    coal: new THREE.MeshStandardMaterial({
      color: '#17171a',
      roughness: 0.62,
      metalness: 0.15,
      normalMap: surfaces.ballast.normalMap ?? null,
      normalScale: new THREE.Vector2(2.2, 2.2),
      map: surfaces.ballast.map,
    }),
    fire: new THREE.MeshStandardMaterial({
      color: '#200',
      emissive: '#ff6a1a',
      emissiveIntensity: 5,
    }),
  };
}
