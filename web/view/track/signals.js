// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Signals beside the track, with lights or with an arm, and what they show.

import * as THREE from 'three';
import { keepStill } from '../still-scene.js';
import { gather } from '../join.js';

const COLOURS = ['#ff2210', '#ff9a0c', '#12f08c'];

export class Signals {
  /** land: tells where other tracks are, and keeps plants away from the posts. */
  constructor(scene, signals, size, materials, land) {
    this.size = size;
    this.materials = {
      steel: materials.steel,
      white: materials.white,
      concrete: materials.concrete,
      hood: new THREE.MeshStandardMaterial({
        color: '#17181a',
        side: THREE.DoubleSide,
        roughness: 0.7,
      }),
    };
    this.land = land;
    this.signals = signals.map((signal, i) => this.#build(scene, signal, i));
  }

  /** Engine aspects run from 0, stop, to 7, clear. */
  show(aspects) {
    aspects.forEach((aspect, i) => {
      const lit = aspect <= 1 ? 0 : aspect <= 5 ? 1 : 2;
      const { lamps, arm } = this.signals[i] ?? {};
      lamps?.forEach((material, n) => {
        material.emissiveIntensity = n === lit ? 6 : 0;
      });
      if (arm) {
        arm.wanted = (-lit * Math.PI) / 4;
      }
    });
  }

  /** Moves the arms towards what they are to show. */
  move(elapsed) {
    for (const { arm } of this.signals) {
      if (arm) {
        arm.now += (arm.wanted - arm.now) * Math.min(1, elapsed * 4.5);
        arm.group.rotation.z = arm.now;
      }
    }
  }

  #build(scene, { at: [x, y, z], heading }, i) {
    const { small, k: scale, top } = this.size;
    const side = small ? 0.8 : 2.5;
    const group = new THREE.Group();
    group.name = 'signal';
    group.position.set(
      x - Math.cos(heading) * side,
      y + top - 0.42 * scale,
      z - Math.sin(heading) * side,
    );
    group.rotation.y = -heading;
    group.scale.setScalar(small ? 0.33 : 1);
    this.land.keepClear.push([group.position.x, group.position.z, small ? 0.35 : 1.4]);
    const lamps = COLOURS.map(
      colour =>
        new THREE.MeshStandardMaterial({
          color: '#0c0c0c',
          emissive: colour,
          emissiveIntensity: 0,
          roughness: 0.25,
        }),
    );
    addFootAndLadder(group, this.materials);
    // The arm points away from its own track, so between two tracks there is only room for lights.
    const tip = side + 0.5;
    const free = () =>
      this.land.nearest(x - Math.cos(heading) * tip, z - Math.sin(heading) * tip).distance >
      tip - 0.05;
    let arm = null;
    if (small && i % 2 === 0 && free()) {
      arm = { group: addArm(group, lamps, this.materials), now: 0, wanted: 0 };
    } else {
      addLights(group, lamps, this.materials);
    }
    if (arm) {
      gather(arm.group);
    }
    gather(group, [arm?.group]);
    scene.add(arm ? group : keepStill(group));
    return { lamps, arm };
  }
}

function put(parent, geometry, material, x, y, z) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

// A ladder up the back, as real ones have.
function addFootAndLadder(group, { concrete, steel }) {
  put(group, new THREE.BoxGeometry(0.6, 0.4, 0.6), concrete, 0, 0, 0);
  for (const s of [-0.13, 0.13]) {
    put(group, new THREE.BoxGeometry(0.03, 4.1, 0.03), steel, s, 2, -0.42).rotation.x = -0.07;
  }
  for (let r = 0; r < 12; r++) {
    const rung = new THREE.BoxGeometry(0.26, 0.02, 0.02);
    put(group, rung, steel, 0, 0.3 + r * 0.32, -0.42 + (r - 6) * -0.022);
  }
}

// Three-position upper quadrant: level is stop, half raised is caution, upright is clear.
function addArm(group, lamps, { white, steel }) {
  put(group, new THREE.CylinderGeometry(0.06, 0.09, 4.9, 12), white, 0, 2.4, 0);
  put(group, new THREE.ConeGeometry(0.1, 0.35, 12), steel, 0, 5.02, 0);
  const arm = new THREE.Group();
  arm.position.set(0, 4.35, 0.14);
  group.add(arm);
  const red = new THREE.MeshStandardMaterial({ color: '#c4281b', roughness: 0.45 });
  put(arm, new THREE.BoxGeometry(1.25, 0.24, 0.03), red, -0.76, 0, 0);
  put(arm, new THREE.BoxGeometry(0.13, 0.245, 0.034), white, -1.08, 0, 0);
  const pivot = new THREE.CylinderGeometry(0.12, 0.12, 0.03, 18).rotateX(Math.PI / 2);
  put(arm, pivot, steel, 0, 0, 0);
  lamps.forEach((lamp, n) => {
    const a = (n * Math.PI) / 4;
    const glass = new THREE.CircleGeometry(0.1, 20);
    put(arm, glass, lamp, Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.03);
  });
  return arm;
}

// Three lights above each other, each under a hood that keeps the sun off.
function addLights(group, lamps, { white, steel, hood }) {
  put(group, new THREE.CylinderGeometry(0.07, 0.085, 4.2, 12), white, 0, 1.9, 0);
  put(group, new THREE.BoxGeometry(0.46, 1.36, 0.16), steel, 0, 4.1, 0.05);
  put(group, new THREE.BoxGeometry(0.66, 1.62, 0.02), steel, 0, 4.1, -0.02);
  put(group, new THREE.BoxGeometry(0.36, 0.3, 0.04), white, 0, 2.55, 0.1);
  put(group, new THREE.BoxGeometry(0.5, 0.75, 0.36), steel, 0.05, 0.75, -0.3);
  lamps.forEach((lamp, n) => {
    const y = 3.7 + n * 0.4;
    put(group, new THREE.CircleGeometry(0.12, 24), lamp, 0, y, 0.14);
    const [from, around] = [-Math.PI * 0.62, Math.PI * 1.24];
    const shape = new THREE.CylinderGeometry(0.145, 0.145, 0.27, 16, 1, true, from, around);
    put(group, shape, hood, 0, y, 0.26).rotation.set(-Math.PI / 2, Math.PI, 0);
  });
}
