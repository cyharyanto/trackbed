// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Herds beside the line. Each animal grazes, looks up, walks on or rests in its own time, and some lift their heads when a train comes near.
// The landscape file gives the sizes and colours of a kind. animals/ holds its body, its skin and the bending of its joints.

import * as THREE from 'three';
import { NECK_REST, grazingOf, jointsOf } from './animals/anatomy.js';
import { bends, strideOf } from './animals/bending.js';
import { hideOf } from './animals/hide.js';
import { hash, seeded } from './random.js';

const NEAR = 90; // metres within which the fine skin is drawn
const CELLS = { near: 0.028, far: 0.058 }; // the size of the skin's cells, as a part of the height

const DOING = {
  graze: { lasts: [14, 50], next: { step: 6, look: 2, rest: 0.25 } },
  step: { lasts: [2, 6], next: { graze: 6, look: 1 } },
  look: { lasts: [3, 10], next: { graze: 4, step: 1 } },
  rest: { lasts: [60, 180], next: { look: 1 } },
};

/** One animal: what it does now, where it stands, and how its neck and legs are held. */
class Animal {
  constructor(herd, frame, kind, seed) {
    this.random = seeded(seed);
    Object.assign(this, { herd, frame, kind, neck: 0, head: 0, stride: 0, down: 0 });
    Object.assign(this, frame.held.graze);
    const place = this.somewhere();
    Object.assign(this, { x: place[0], z: place[1], heading: this.random() * 6.28 });
    this.size = 0.9 + this.random() * 0.18;
    this.pace = kind.height * (0.55 + this.random() * 0.25);
    this.curious = this.random() < 0.5;
    this.does('graze');
    this.left *= this.random();
    if (this.random() < 0.18) {
      this.does('rest');
      this.down = 1;
    }
  }

  /** A place in the herd's land: more of them near its middle. */
  somewhere() {
    const { x, z, spread, free } = this.herd;
    for (let i = 0; i < 12; i++) {
      const a = this.random() * 6.283;
      const r = spread * this.random() ** 0.7;
      const place = [x + Math.sin(a) * r, z + Math.cos(a) * r];
      if (free(...place)) {
        return place;
      }
    }
    return [x, z];
  }

  does(what) {
    const [least, most] = DOING[what].lasts;
    this.doing = what;
    this.left = least + this.random() * (most - least);
    if (what === 'step') {
      const [x, z] = this.somewhere();
      this.goal = Math.atan2(x - this.x, -(z - this.z));
    }
  }

  decide() {
    const next = Object.entries(DOING[this.doing].next);
    let draw = this.random() * next.reduce((sum, [, weight]) => sum + weight, 0);
    this.does(next.find(([, weight]) => (draw -= weight) < 0)?.[0] ?? next[0][0]);
  }

  /** train: how near one that moves is, in metres. */
  live(elapsed, train) {
    this.left -= elapsed;
    if (this.left < 0) {
      this.decide();
    }
    if (this.curious && train < 90 && this.doing === 'graze') {
      this.does('look');
    }
    const ease = rate => 1 - Math.exp(-elapsed * rate);
    const { neck, head } = this.frame.held[this.doing];
    const bite = this.doing === 'graze' ? Math.sin(this.left * 2.3) * 0.05 : 0;
    this.neck += (neck + bite - this.neck) * ease(1.6);
    this.head += (head - this.head) * ease(1.6);
    this.down += ((this.doing === 'rest' ? 1 : 0) - this.down) * ease(0.9);
    if (this.doing === 'step' && this.down < 0.05) {
      this.walk(elapsed, ease);
    }
  }

  walk(elapsed, ease) {
    const turn = this.goal - this.heading;
    this.heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * ease(1.2);
    const far = this.pace * elapsed;
    const x = this.x + Math.sin(this.heading) * far;
    const z = this.z - Math.cos(this.heading) * far;
    if (!this.herd.free(x, z)) {
      this.does('graze');
      return;
    }
    this.x = x;
    this.z = z;
    this.stride = (this.stride + far / (this.frame.stride * this.size)) % 1;
  }
}

/** What the skeleton of a kind can do: how neck and head are held for each thing it does, and how far a stride goes. */
export function frameOf(kind) {
  const grazing = grazingOf(kind);
  const { fore } = jointsOf(kind);
  const held = (neck, head) => ({ neck: neck - NECK_REST, head });
  return {
    held: {
      graze: { neck: grazing.neck, head: grazing.head },
      look: held(kind.lift, 0.1 - kind.lift * 0.5),
      step: held(kind.lift * 0.4, 0),
      rest: held(kind.lift * 0.8, -0.1),
    },
    mouth: grazing.mouth,
    stride: strideOf(fore.hip[0]),
  };
}

/** All herds of one kind. */
class Kind {
  constructor(scene, kind, herds, land) {
    this.frame = frameOf(kind);
    this.kind = kind;
    this.land = land;
    this.herds = herds.map((herd, n) => ({
      ...herd,
      animals: Array.from(
        { length: herd.count },
        (_, i) => new Animal(herd, this.frame, kind, hash(i, n, Math.round(herd.x))),
      ),
    }));
    const most = herds.reduce((sum, { count }) => sum + count, 0);
    const joints = jointsOf(kind);
    this.meshes = Object.fromEntries(
      Object.entries(CELLS).map(([name, cell]) => [
        name,
        this.mesh(scene, hideOf(kind, cell * kind.height), joints, most),
      ]),
    );
  }

  mesh(scene, shape, joints, most) {
    const held = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4);
    held.setUsage(THREE.DynamicDrawUsage);
    shape.setAttribute('held', held);
    const coat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: this.kind.wool ? 1 : 0.78,
    });
    const mesh = new THREE.InstancedMesh(shape, bends(coat, joints, 'coat'), most);
    mesh.customDepthMaterial = bends(
      new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }),
      joints,
      'shadow',
    );
    Object.assign(mesh, {
      name: 'an animal',
      frustumCulled: false,
      castShadow: true,
      receiveShadow: true,
      count: 0,
    });
    scene.add(mesh);
    return mesh;
  }

  follow(eye, elapsed, train, reach) {
    const { near, far } = this.meshes;
    near.count = far.count = 0;
    for (const { x, z, spread, animals } of this.herds) {
      if (Math.hypot(eye.x - x, eye.z - z) > reach + spread) {
        continue;
      }
      for (const animal of animals) {
        animal.live(elapsed, train ? Math.hypot(train.x - animal.x, train.z - animal.z) : Infinity);
        const close = Math.hypot(eye.x - animal.x, eye.z - animal.z) < NEAR;
        this.pose(animal, close ? near : far);
      }
    }
    for (const mesh of [near, far]) {
      mesh.instanceMatrix.needsUpdate = mesh.geometry.attributes.held.needsUpdate = true;
    }
  }

  /** The slope under the hooves of an animal: its height, and how it leans forward and sideways. */
  slope({ x, z, heading, size }) {
    const { kind, land } = this;
    const ahead = kind.long * 0.33 * size;
    const side = kind.wide * 0.25 * size;
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    const height = (f, s) => land.height(x + sin * f + cos * s, z - cos * f + sin * s);
    const [front, back] = [height(ahead, 0), height(-ahead, 0)];
    return {
      y: (front + back) / 2,
      pitch: Math.atan2(front - back, 2 * ahead),
      roll: Math.atan2(height(0, side) - height(0, -side), 2 * side),
      at: x + z * 7 + heading * 13, // changes as soon as the animal moves or turns
    };
  }

  pose(animal, mesh) {
    const { kind } = this;
    const { x, z, heading, size, down } = animal;
    if (animal.slope?.at !== x + z * 7 + heading * 13) {
      animal.slope = this.slope(animal);
    }
    const { y, pitch, roll } = animal.slope;
    // Lying down, the belly comes to the ground.
    const lower = down * kind.height * kind.leg * 0.9 * size;
    turned.set(pitch, -heading, roll, 'YXZ');
    whole.compose(spot.set(x, y - lower, z), way.setFromEuler(turned), large.setScalar(size));
    const n = mesh.count++;
    mesh.setMatrixAt(n, whole);
    const walks = animal.doing === 'step' && down < 0.05;
    mesh.geometry.attributes.held.setXYZW(
      n,
      animal.neck,
      animal.head,
      walks ? animal.stride : -1,
      down,
    );
  }
}
const whole = new THREE.Matrix4();
const turned = new THREE.Euler();
const way = new THREE.Quaternion();
const spot = new THREE.Vector3();
const large = new THREE.Vector3();

export class Animals {
  /** herds: { animal, x, z, spread, count }. kinds: the sizes and colours of each animal, by name. */
  constructor(scene, land, herds, kinds) {
    const free = (x, z) =>
      land.nearest(x, z).distance > land.climate.verge.fence + 1.5 &&
      land.isClear(x, z, 0.6) &&
      !land.isWet(x, z);
    const placed = herds.map(herd => ({ ...herd, free }));
    this.kinds = [...new Set(herds.map(({ animal }) => animal))].map(
      name =>
        new Kind(
          scene,
          kinds[name],
          placed.filter(h => h.animal === name),
          land,
        ),
    );
  }

  /** train: where the player's train is, or null while it stands. */
  follow(eye, elapsed, train, reach) {
    this.kinds.forEach(kind => kind.follow(eye, elapsed, train, reach));
  }
}
