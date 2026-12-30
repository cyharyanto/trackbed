// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Dials with moving needles, for cabs.

import * as THREE from 'three';

const START = -0.75 * Math.PI;
const SWEEP = 1.5 * Math.PI;

export class Gauge {
  // eslint-disable-next-line max-lines-per-function -- TODO: It draws the face and builds the needles. Move the face into a function of its own.
  constructor(radius, { label, unit, max, every, red = null, night = false, twin = false }) {
    this.max = max;
    this.value = 0;
    const canvas = document.createElement('canvas');
    const size = 384;
    canvas.width = canvas.height = size;
    const c = canvas.getContext('2d');
    const mid = size / 2;
    c.fillStyle = '#0e1112';
    c.beginPath();
    c.arc(mid, mid, mid, 0, 7);
    c.fill();
    const mark = (value, from, to, width, colour) => {
      const a = START + (value / max) * SWEEP - Math.PI / 2;
      c.strokeStyle = colour;
      c.lineWidth = width;
      c.beginPath();
      c.moveTo(mid + Math.cos(a) * from, mid + Math.sin(a) * from);
      c.lineTo(mid + Math.cos(a) * to, mid + Math.sin(a) * to);
      c.stroke();
    };
    if (red !== null) {
      c.strokeStyle = '#d6301f';
      c.lineWidth = 12;
      c.beginPath();
      c.arc(
        mid,
        mid,
        mid * 0.88,
        START + (red / max) * SWEEP - Math.PI / 2,
        START + SWEEP - Math.PI / 2,
      );
      c.stroke();
    }
    for (let v = 0; v <= max + 1e-6; v += every / 5) {
      mark(v, mid * 0.84, mid * 0.92, 3, '#dfe3df');
    }
    c.fillStyle = '#f1f3ee';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '600 34px "Gill Sans", "Trebuchet MS", sans-serif';
    for (let v = 0; v <= max + 1e-6; v += every) {
      mark(v, mid * 0.76, mid * 0.92, 7, '#f1f3ee');
      const a = START + (v / max) * SWEEP - Math.PI / 2;
      c.fillText(
        String(Math.round(v)),
        mid + Math.cos(a) * mid * 0.6,
        mid + Math.sin(a) * mid * 0.6,
      );
    }
    c.font = '600 27px "Gill Sans", "Trebuchet MS", sans-serif';
    c.fillText(label, mid, mid * 1.42);
    c.font = '25px "Gill Sans", "Trebuchet MS", sans-serif';
    c.fillText(unit, mid, mid * 1.6);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    this.group = new THREE.Group();
    const face = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 40),
      new THREE.MeshStandardMaterial({
        map,
        roughness: 0.45,
        emissive: '#fff',
        emissiveMap: map,
        emissiveIntensity: night ? 0.5 : 0.1,
      }),
    );
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(radius, radius * 0.075, 10, 40),
      new THREE.MeshStandardMaterial({ color: '#b98d43', metalness: 1, roughness: 0.28 }),
    );
    const needle = colour => {
      const shape = new THREE.BufferGeometry();
      shape.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(
          [-0.035, -0.2, 0, 0.035, -0.2, 0, 0, 0.84, 0].map(v => v * radius),
          3,
        ),
      );
      shape.setAttribute(
        'normal',
        new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3),
      );
      const mesh = new THREE.Mesh(
        shape,
        new THREE.MeshStandardMaterial({
          color: colour,
          emissive: colour,
          emissiveIntensity: 0.4,
          side: THREE.DoubleSide,
        }),
      );
      mesh.position.z = radius * 0.05;
      return mesh;
    };
    this.needles = [needle('#ffffff')];
    if (twin) {
      this.needles.push(needle('#ff4a2f'));
    }
    const boss = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.08, radius * 0.08, radius * 0.08, 16).rotateX(
        Math.PI / 2,
      ),
      rim.material,
    );
    boss.position.z = radius * 0.05;
    this.group.add(face, rim, boss, ...this.needles);
  }
  set(...values) {
    values.forEach((value, i) => {
      if (this.needles[i]) {
        this.needles[i].rotation.z = -(
          START +
          Math.min(1.04, Math.max(0, value / this.max)) * SWEEP
        );
      }
    });
  }
}
