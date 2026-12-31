// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Shapes ground to fit the track, in cuttings and on banks, under bridges and over tunnels, then plants it.
// Nothing here affects the simulation. Ground is made in squares around the camera and dropped again afterwards.

import * as THREE from 'three';
import { keepStill } from './still-scene.js';
import { CloseGrass } from './land/close-grass.js';
import { Earth } from './land/earth.js';
import { FarGrass } from './land/far-grass.js';
import { FarShade } from './land/far-shade.js';
import { LandBlocks, TRUNKS } from './land/land-blocks.js';
import { farOf } from './quality.js';
import { Hills } from './land/hills.js';
import { Grower } from './land/grower.js';
import { Helpers } from './land/helpers.js';
import { NearPlants } from './land/near-plants.js';
import { plantMesh } from './land/plant-mesh.js';
import { snapshotOf } from './land/snapshot.js';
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
    this.trees = treeShapes(materials, this.climate.trees);
    this.helpers = null; // workers that make the land: see callHelpers()
    this.asked = new Set(); // names of squares that they are at
    this.arrived = []; // squares that they have sent
    this.isOpen = false; // whether the first picture was asked for
    this.nearPlants = new NearPlants(this);
    this.blocks = new LandBlocks(scene);
    this.hills = new Hills(scene, this);
    this.closeGrass = new CloseGrass(scene, this, plants, quality);
    this.farGrass = new FarGrass(scene, this, plants, quality);
    this.closeGrass.grower = this.farGrass.grower = this.grower;
  }

  /** sun: the direction to it, or null when it casts no shadow. Say this before any land is made. */
  shadeFrom(sun) {
    this.sun = sun;
    const seen = this.square * this.quality.reach * 0.6;
    this.shade = sun && new FarShade(sun, farOf(this.quality, this.small).shadow, seen);
    this.startAnew();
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
    this.closeGrass.setQuality(quality, this.grower);
    this.farGrass.setQuality(quality, this.grower);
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
          const { matrices } = places;
          for (let i = 0; i < matrices.length; i += 16) {
            const e = matrices.subarray(i, i + 16);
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
    const { materials, plants, trees, shade } = this;
    const list = [];
    const add = (shape, material, casts = false) => {
      const mesh = new THREE.InstancedMesh(shape, material, 1);
      mesh.setMatrixAt(0, new THREE.Matrix4());
      mesh.setColorAt(0, new THREE.Color(1, 1, 1));
      mesh.receiveShadow = true;
      mesh.castShadow = casts;
      list.push(mesh);
    };
    for (const parts of Object.values(trees)) {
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

  /** What the makers of land need to know, here and in the workers: see LandSettings in types/messages.ts. */
  settings() {
    const { quality, plants, trees, shade } = this;
    const crowns = parts => parts.map(({ crown }) => ({ crown }));
    const shapesOf = model => model?.shapes?.length ?? 0;
    return {
      land: { square: this.square, detail: this.detail, finest: this.finest },
      trees: Object.fromEntries(
        Object.entries(trees).map(([name, parts]) => [name, crowns(parts)]),
      ),
      models: Object.fromEntries(
        Object.keys(this.climate.undergrowth).map(name => [name, shapesOf(plants[name])]),
      ),
      density: quality.plants,
      grass: quality.grass,
      size: this.closeGrass.size,
      stalks: shapesOf(plants.tallgrass),
      flowers: shapesOf(plants.dandelion),
      blades: shapesOf(plants.tufts),
      clumps: plants.meadow?.count ?? 0,
      shade: shade && { away: shade.away, stretch: shade.stretch },
    };
  }

  /** Works out the land in this thread. */
  get grower() {
    return (this.ownGrower ??= new Grower(this, this.settings()));
  }

  /** After a change of quality or light everything is made anew. */
  startAnew() {
    this.ownGrower = null;
    this.arrived = [];
    this.asked = new Set();
    if (this.helpers) {
      this.helpers.stop();
      this.callHelpers(this.onFault);
    }
  }

  /** Lets workers make the land, where the device has cores for them. Say it when all is built. onFault: told if they fail. The page then goes on alone. */
  callHelpers(onFault) {
    this.onFault = onFault;
    const dismiss = error => {
      this.useHelpers(null);
      onFault(error);
    };
    this.useHelpers(Helpers.for(snapshotOf(this), this.settings(), dismiss));
  }

  useHelpers(helpers) {
    this.helpers = this.closeGrass.helpers = this.farGrass.helpers = helpers;
  }

  /** Turns the numbers of the plants of a square into things that can be drawn. */
  dress(plants) {
    return plants.map(({ tree, model, k, places }) => {
      if (tree) {
        return { ...this.trees[tree][k], name: 'a tree', places };
      }
      const { shapes, material, far } = this.plants[model];
      const thin = far && { shape: far.shapes[k], material: far.material };
      return { shape: shapes[k], material, name: 'a plant', places, thin };
    });
  }

  /** The things to draw for a square that grower.square() has worked out. */
  build({ cx, cz, ground: made, plants: grown, shade }) {
    const group = new THREE.Group();
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(made.position, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(made.normal, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(made.colour, 3));
    geometry.setIndex(new THREE.BufferAttribute(made.index, 1));
    const ground = new THREE.Mesh(geometry, this.materials.ground);
    ground.receiveShadow = true;
    ground.userData.own = true;
    group.add(ground);
    group.userData = { at: [cx, cz], plants: this.dress(grown) };
    for (const plants of group.userData.plants) {
      if (plants.far) {
        const mesh = plantMesh(plants, plants.far, plants.farMaterial);
        mesh.userData.trunk = plants.farMaterial === this.materials.barkFar;
        group.add(mesh);
      }
    }
    if (shade && this.shade) {
      group.add(this.shade.meshOf(shade));
    }
    this.hideTrunks(group);
    return group;
  }

  /** Puts a finished square into the scene. */
  add(made) {
    const name = `${made.cx},${made.cz}`;
    this.queue = this.queue.filter(([waiting]) => waiting !== name);
    const group = this.build(made);
    this.squares.set(name, group);
    this.scene.add(keepStill(group));
    this.unjoined = !this.small;
  }

  /** Has the nearest squares made by the helpers, a few at a time. */
  askSquares() {
    const { helpers, asked } = this;
    for (const [name, [cx, cz]] of this.queue) {
      if (!helpers?.hasRoom('square')) {
        return;
      }
      if (asked.has(name)) {
        continue;
      }
      asked.add(name);
      helpers.ask('square', cx, cz).then(
        made => {
          // It stays on the list of what was asked for until it is in its place.
          if (asked === this.asked) {
            this.arrived.push(made);
            this.askSquares();
          }
        },
        () => asked.delete(name), // the page is told by the helpers, and makes it itself
      );
    }
  }

  /** Takes one square that has arrived. The others wait for the next pictures. Returns whether there was one. */
  takeSquare() {
    const made = this.arrived.shift();
    if (made) {
      this.asked.delete(`${made.cx},${made.cz}`);
    }
    const isWanted = made && this.queue.some(([name]) => name === `${made.cx},${made.cz}`);
    if (isWanted) {
      this.add(made);
    }
    return isWanted;
  }

  /** Makes squares in this thread: for a few milliseconds, or all that the first picture needs. Returns whether one was finished. */
  makeSquares(all) {
    const far = !all && this.queue.length && this.queue[0][1][2] > 9 && this.idle++ % 2;
    const until = performance.now() + (far ? 0 : 3);
    const isDue = () =>
      all ? this.making || this.queue[0]?.[1][2] <= FIRST ** 2 : performance.now() < until;
    let grown = false;
    while (isDue() && (this.making || this.queue.length)) {
      const [name, at] = this.queue[0] ?? [];
      this.making ??= { name, steps: this.grower.square(at[0], at[1]) };
      if (this.making.name !== name) {
        this.making = null;
        continue;
      }
      const { value, done } = this.making.steps.next();
      if (done) {
        this.making = null;
        this.add(value);
        grown = true;
        if (!all) {
          break;
        }
      }
    }
    return grown;
  }

  /** Whether all is there that the first picture needs. */
  get isReady() {
    const { queue, arrived, closeGrass, farGrass } = this;
    const isNear = queue[0]?.[1][2] <= FIRST ** 2;
    return (
      !isNear &&
      !arrived.length &&
      !closeGrass.asked.size &&
      !farGrass.asked.size &&
      !farGrass.due.length
    );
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
    this.isOpen ||= all;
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
    const busy = this.making || this.queue.length;
    let grown;
    if (this.helpers && !all) {
      this.askSquares();
      grown = this.takeSquare();
      while (!this.isOpen && this.takeSquare()) {
        // Before the first picture nobody waits for the next one, so all that has arrived is put in its place.
      }
    } else {
      // A few milliseconds of work for each picture keeps the drive smooth. The first picture waits for the nearer squares, and the others come on the way.
      grown = this.makeSquares(all);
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
