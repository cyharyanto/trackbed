// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Shapes ground to fit the track, in cuttings and on banks, under bridges and over tunnels, then plants it.
// Nothing here affects the simulation. Ground is made in squares around the camera and dropped again afterwards.

import * as THREE from 'three';
import { CloseGrass } from './land/close-grass.js';
import { Earth } from './land/earth.js';
import { FarGrass } from './land/far-grass.js';
import { FarShade } from './land/far-shade.js';
import { LandBlocks, TRUNKS } from './land/land-blocks.js';
import { farOf } from './quality.js';
import { Hills } from './land/hills.js';
import { GroundSquares } from './land/ground-squares.js';
import { NearPlants } from './land/near-plants.js';
import { Planting } from './land/planting.js';
import { plantMesh } from './land/plant-mesh.js';
import { treeShapes } from './land/tree-shapes.js';

const FIRST = 6; // the first picture waits for this many squares in each direction

/** The land as it is drawn: the earth, with squares of ground, plants and hills around the eye. */
// TODO: Land follows the eye and Earth is the shape of the ground, so Land should hold an Earth and not be one. Callers ask Land for heights: change those first.
export class Land extends Earth {
  constructor(scene, materials, plants, railway, scenery, seed, quality) {
    super(railway, scenery, seed);
    Object.assign(this, { scene, materials, plants, quality });
    const tones = materials.ground?.userData?.tones;
    if (tones) {
      tones.grassTone.setRGB(...this.climate.ground.grass);
      tones.dryTone.setRGB(...this.climate.ground.straw);
      tones.dirtTone.setRGB(...this.climate.ground.soil);
    }
    this.square = this.small ? 48 : 256;
    this.detail = 32;
    this.finest = this.detail * (this.small ? 4 : (quality.ground ?? 8)); // points along a square near the track
    this.idle = 0;
    this.squares = new Map();
    this.queue = [];
    this.middle = [0, 0];
    this.ground = new GroundSquares(this);
    this.planting = new Planting(this, this.climate, treeShapes(materials, this.climate.trees));
    this.nearPlants = new NearPlants(this);
    this.blocks = new LandBlocks(scene);
    this.hills = new Hills(scene, this);
    this.closeGrass = new CloseGrass(scene, this, plants, quality);
    this.farGrass = new FarGrass(scene, this, plants, quality);
  }

  /** sun: the direction to it, or null when it casts no shadow. Say this before any land is made. */
  shadeFrom(sun) {
    this.sun = sun;
    const seen = this.square * this.quality.reach * 0.6;
    this.shade = sun && new FarShade(sun, farOf(this.quality, this.small).shadow, seen);
  }

  setQuality(quality) {
    this.quality = quality;
    this.shadeFrom(this.sun);
    for (const group of this.squares.values()) {
      this.drops(group);
    }
    this.squares.clear();
    this.centre = null;
    this.nearPlants.filledAt = null;
    this.closeGrass.setQuality(quality);
    this.farGrass.setQuality(quality);
  }

  /** Whether nothing solid stands at the eye or between it and a thing: trees, buildings and hills. */
  clearView(eye, thing) {
    const dx = thing.x - eye.x;
    const dy = thing.y - eye.y;
    const dz = thing.z - eye.z;
    const long = Math.hypot(dx, dy, dz);
    const spare = this.small ? 0.25 : 0.9;
    // The last part of the way belongs to the train and to the cutting it runs in.
    for (let i = 0; i <= 10; i++) {
      const t = (i / 10) * 0.8;
      if (i && eye.y + dy * t < this.height(eye.x + dx * t, eye.z + dz * t) + 0.05) {
        return false;
      }
    }
    for (const p of this.level) {
      for (let i = 0; i <= 12; i++) {
        const t = (i / 12) * 0.94;
        const x = eye.x + dx * t - p.x;
        const y = eye.y + dy * t - p.y;
        const z = eye.z + dz * t - p.z;
        if (y > (this.small ? 3.9 : 7) + spare) {
          continue;
        }
        if (
          Math.abs(x * p.ux + z * p.uz) < p.solid.long + spare &&
          Math.abs(z * p.ux - x * p.uz - p.solid.off) < p.solid.wide + spare
        ) {
          return false;
        }
      }
    }
    for (const group of this.squares.values()) {
      const [cx, cz] = group.userData.at;
      const far = long + 10;
      if (
        cx * this.square > eye.x + far ||
        (cx + 1) * this.square < eye.x - far ||
        cz * this.square > eye.z + far ||
        (cz + 1) * this.square < eye.z - far
      ) {
        continue;
      }
      for (const { crown, places } of group.userData.plants) {
        if (crown) {
          for (const {
            matrix: { elements: e },
          } of places) {
            const size = Math.hypot(e[0], e[1], e[2]);
            const x = e[12] - eye.x;
            const y = e[13] + crown.high * size - eye.y;
            const z = e[14] - eye.z;
            const r = crown.reach * size + spare;
            if (x * x + z * z > (long + r) ** 2) {
              continue;
            }
            const t = Math.min(0.94, Math.max(0, (x * dx + y * dy + z * dz) / (long * long)));
            const flat = Math.hypot(x - dx * t, z - dz * t);
            if (
              Math.hypot(flat, (y - dy * t) * 0.8) < r ||
              (flat < 0.5 * size + spare && eye.y + dy * t < e[13] + crown.high * size)
            ) {
              return false;
            }
          }
        }
      }
    }
    return true;
  }

  /** One of everything that the land will draw. Seen once before the drive, so that the graphics card has all its programs ready. */
  samples() {
    const { materials, plants, planting, shade } = this;
    const list = [];
    const add = (shape, material, casts = false) => {
      const mesh = new THREE.InstancedMesh(shape, material, 1);
      mesh.setMatrixAt(0, new THREE.Matrix4());
      mesh.setColorAt(0, new THREE.Color(1, 1, 1));
      mesh.receiveShadow = true;
      mesh.castShadow = casts;
      list.push(mesh);
    };
    for (const parts of Object.values(planting.trees)) {
      for (const { shape, material, far, farMaterial } of parts) {
        add(shape, material, true);
        add(far, farMaterial);
      }
    }
    for (const { shapes, shape, material, far } of Object.values(plants)) {
      const first = shapes?.[0] ?? shape;
      if (first && material) {
        add(first, material, true);
      }
      if (far?.shapes) {
        add(far.shapes[0], far.material);
      }
    }
    if (shade) {
      const patch = new THREE.InstancedMesh(shade.shape, shade.material, 1);
      list.push(patch);
    }
    const ground = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    ground.setAttribute('color', new THREE.Float32BufferAttribute(new Array(12).fill(0.3), 3));
    const square = new THREE.Mesh(ground, materials.ground);
    square.receiveShadow = true;
    list.push(square);
    return list;
  }

  *makeSquare(cx, cz) {
    const group = new THREE.Group();
    const shape = yield* this.ground.shape(cx, cz);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(shape.position, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(shape.normal, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(shape.colour, 3));
    geometry.setIndex(shape.index);
    const ground = new THREE.Mesh(geometry, this.materials.ground);
    ground.receiveShadow = true;
    ground.userData.own = true;
    group.add(ground);
    yield;
    group.userData = { at: [cx, cz], plants: yield* this.planting.grow(cx, cz) };
    for (const plants of group.userData.plants) {
      if (plants.far) {
        const mesh = plantMesh(plants, plants.far, plants.farMaterial);
        mesh.userData.trunk = plants.farMaterial === this.materials.barkFar;
        group.add(mesh);
      }
    }
    const shade = this.shade?.under(this, group.userData.plants);
    if (shade) {
      group.add(shade);
    }
    this.hideTrunks(group);
    return group;
  }

  // From almost a kilometre away only the crowns of a wood are seen.
  hideTrunks(group) {
    const [cx, cz] = group.userData.at;
    const [x, z] = this.middle;
    const seen = Math.hypot(cx - x, cz - z) * this.square < (this.small ? 300 : TRUNKS);
    for (const mesh of group.children) {
      if (mesh.userData.trunk && !mesh.userData.joined) {
        mesh.visible = seen;
      }
    }
  }

  drops(group) {
    this.blocks.drop(group.userData.at);
    this.scene.remove(group);
    for (const mesh of group.children) {
      if (mesh.userData.own) {
        mesh.geometry.dispose();
      }
      mesh.dispose?.();
    }
  }

  /** One block of distant trees for each picture. A miniature railway has few squares, and none far away. */
  joinFar(all) {
    if (this.unjoined) {
      const coming = this.queue.map(([name]) => name);
      this.unjoined = this.blocks.follow(this.squares, coming, this.middle, this.square, all);
    }
  }

  follow(x, z, all = false) {
    this.hills.follow(x, z, all);
    const { square } = this;
    const { reach } = this.quality;
    const cx = Math.floor(x / square);
    const cz = Math.floor(z / square);
    const key = `${cx},${cz}`;
    this.middle = [cx, cz];
    if (key !== this.centre) {
      this.centre = key;
      const wanted = new Map();
      for (let i = -reach; i <= reach; i++) {
        for (let j = -reach; j <= reach; j++) {
          if (i * i + j * j <= (reach + 0.5) ** 2) {
            wanted.set(`${cx + i},${cz + j}`, [cx + i, cz + j, i * i + j * j]);
          }
        }
      }
      for (const [name, group] of this.squares) {
        if (!wanted.has(name)) {
          this.drops(group);
          this.squares.delete(name);
        }
      }
      this.queue = [...wanted.entries()]
        .filter(([name]) => !this.squares.has(name))
        .sort((a, b) => a[1][2] - b[1][2]);
      this.unjoined = !this.small;
      this.joinFar(all);
      for (const group of this.squares.values()) {
        this.hideTrunks(group);
      }
    }
    // The hills stay out of the ring of squares that is complete.
    this.hills.finished.value.set(
      x,
      z,
      ((this.queue.length ? Math.sqrt(this.queue[0][1][2]) : reach + 0.5) - 1.3) * square,
    );
    let grown = false;
    const busy = this.making || this.queue.length;
    const far = !all && this.queue.length && this.queue[0][1][2] > 9 && this.idle++ % 2;
    // A few milliseconds of work for each picture keeps the drive smooth. The first picture waits for the nearer squares, and the others come on the way.
    for (
      const until = performance.now() + (far ? 0 : 3);
      (all ? this.making || this.queue[0]?.[1][2] <= FIRST ** 2 : performance.now() < until) &&
      (this.making || this.queue.length);
    ) {
      this.making ??= {
        name: this.queue[0][0],
        steps: this.makeSquare(this.queue[0][1][0], this.queue[0][1][1]),
      };
      if (this.making.name !== this.queue[0]?.[0]) {
        this.making = null;
        continue;
      }
      const { value, done } = this.making.steps.next();
      if (done) {
        this.queue.shift();
        this.squares.set(this.making.name, value);
        value.traverse(o => {
          o.updateMatrix();
          o.matrixAutoUpdate = false;
        });
        this.scene.add(value);
        this.making = null;
        this.unjoined = !this.small;
        grown = true;
        if (!all) {
          break;
        }
      }
    }
    this.joinFar(all);
    // Then the plants around the eye, one job for each picture.
    this.stale ||= grown;
    const { filledAt } = this.nearPlants;
    const moved = filledAt ? Math.hypot(x - filledAt[0], z - filledAt[1]) : Infinity;
    const step = this.small ? 2.5 : 8;
    if (all || moved > step * 2 || ((moved > step || this.stale) && !busy)) {
      this.nearPlants.fill(x, z);
      this.stale = false;
      if (!all && moved < this.closeGrass.reach) {
        return;
      }
    }
    this.closeGrass.follow(x, z, all);
    this.farGrass.follow(x, z, all);
  }
}
