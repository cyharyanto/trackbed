// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Loose stones, rail fastenings and joints. They are too many for the whole line, so they are drawn only near the eye.

import * as THREE from 'three';
import { hash, seeded, step } from '../random.js';
import { frameAt, pointAt } from './path.js';

// The most of each that is drawn at once.
const ROOM = { stones: 5200, clips: 1600, plates: 80 };

export class CloseDetail {
  /** share: how many stones the level of quality allows. High has 1. */
  constructor(scene, paths, size, rails, materials, share) {
    const { k, small, sleeper } = size;
    this.size = size;
    this.reach = small ? 5 : 20;
    this.each = Math.round((small ? 40 : 58) * share);
    /** What was made for each sleeper that the eye has been near. */
    this.made = new Map();
    this.tracks = paths.map((path, part) => measureTrack(path, part, sleeper.every));
    const room = Math.round(ROOM.stones * share);
    const stones = new THREE.InstancedMesh(
      stoneShape(),
      new THREE.MeshStandardMaterial({ map: materials.ballast.map, roughness: 0.95 }),
      room,
    );
    stones.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(room * 3).fill(1),
      3,
    );
    const clips = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.11 * k, 0.05 * k, 0.09 * k),
      materials.steel,
      ROOM.clips,
    );
    const plates = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.03 * k, 0.085 * k, 0.6 * k),
      rails.materials[0],
      ROOM.plates,
    );
    this.meshes = [stones, clips, plates];
    for (const mesh of this.meshes) {
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      scene.add(mesh);
    }
    stones.castShadow = true;
  }

  /** Takes everything away, as when the level of quality changes. */
  remove() {
    for (const mesh of this.meshes) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.dispose();
    }
    this.meshes[0].material.dispose();
  }

  /** Fills the surroundings of the eye, once it has moved a few steps. */
  follow(x, z) {
    const stepBy = this.size.small ? 0.8 : 4;
    const key = `${Math.round(x / stepBy)},${Math.round(z / stepBy)}`;
    if (key === this.key) {
      return;
    }
    this.key = key;
    const [stones, clips, plates] = this.meshes;
    for (const mesh of this.meshes) {
      mesh.count = 0;
    }
    const used = new Set();
    for (const { sleeper, made, distance } of this.#near(x, z)) {
      used.add(sleeper);
      append(stones, made.stones, 1 - step(this.reach * 0.45, this.reach, distance));
      append(clips, made.clips);
      if (made.plates) {
        append(plates, made.plates);
      }
    }
    this.#forget(used);
    this.meshes.forEach(upload);
  }

  // Every sleeper within reach, with what lies around it.
  *#near(x, z) {
    for (const { part, path, total, count, middle, radius } of this.tracks) {
      if (Math.hypot(middle.x - x, middle.z - z) > radius + this.reach) {
        continue;
      }
      for (let i = 0; i < count; i++) {
        const p = pointAt(path, ((i + 0.5) * total) / count);
        const distance = Math.hypot(p.x - x, p.z - z);
        if (distance > this.reach) {
          continue;
        }
        const sleeper = part * 1e5 + i;
        let made = this.made.get(sleeper);
        if (!made) {
          made = this.#aroundSleeper(part, path, p, i);
          this.made.set(sleeper, made);
        }
        yield { sleeper, made, distance };
      }
    }
  }

  #forget(used) {
    if (this.made.size <= used.size + 400) {
      return;
    }
    for (const sleeper of this.made.keys()) {
      if (!used.has(sleeper)) {
        this.made.delete(sleeper);
      }
    }
  }

  // The loose stones, clips and rail joints around one sleeper. Made once, then only copied.
  #aroundSleeper(part, path, p, i) {
    const { small, k, half, top, railHeight: h, sleeper } = this.size;
    const base = top - h;
    const crest = sleeper.length / 2 + 0.26 * k;
    const matrix = new THREE.Matrix4();
    const turn = new THREE.Quaternion();
    const frame = frameAt(path, p);
    const random = seeded(hash(part, i, 5));
    const put = (across, up, along) =>
      new THREE.Vector3(across, up, along)
        .applyMatrix4(frame)
        .add(new THREE.Vector3(p.x, p.y, p.z));
    const stones = [];
    const shades = [];
    const clips = [];
    const plates = [];
    const keep = list => list.push(...matrix.elements);
    const pack = (places, tints) => ({
      places: new Float32Array(places),
      tints: tints && new Float32Array(tints),
    });
    for (const rail of [-1, 1]) {
      for (const side of [-1, 1]) {
        matrix
          .copy(frame)
          .setPosition(put(rail * (half + 0.035 * k) + side * 0.105 * k, base + 0.02 * k, 0));
        keep(clips);
      }
    }
    for (let n = 0; n < this.each; n++) {
      const across = (random() * 2 - 1) * (crest + 0.35 * k);
      const along = (random() - 0.5) * sleeper.every;
      const size = (0.022 + random() * 0.024) * (small ? 0.34 : 1);
      const onSleeper =
        Math.abs(along) < sleeper.width / 2 && Math.abs(across) < sleeper.length / 2;
      if (
        (onSleeper && random() < 0.93) ||
        Math.abs(Math.abs(across) - half - 0.035 * k) < 0.075 * k
      ) {
        continue;
      }
      const slope = Math.max(0, Math.abs(across) - crest) * 0.75;
      const shade = 0.75 + random() * 0.65;
      turn.setFromEuler(new THREE.Euler(random() * 6, random() * 6, random() * 6));
      matrix.compose(
        put(
          across,
          base -
            sleeper.height * 0.22 -
            slope +
            size * 0.35 +
            (onSleeper ? sleeper.height * 0.22 : 0),
          along,
        ),
        turn,
        new THREE.Vector3(size, size, size),
      );
      keep(stones);
      shades.push(shade, shade, shade);
    }
    if (i % Math.round((small ? 3 : 13.7) / sleeper.every) === 0) {
      for (const rail of [-1, 1]) {
        for (const side of [-1, 1]) {
          matrix
            .copy(frame)
            .setPosition(
              put(rail * (half + 0.035 * k) + side * 0.022 * k, base + h * 0.46, sleeper.every / 2),
            );
          keep(plates);
        }
      }
    }
    return {
      stones: pack(stones, shades),
      clips: pack(clips),
      plates: plates.length ? pack(plates) : null,
    };
  }
}

function measureTrack(path, part, every) {
  const middle = path[path.length >> 1];
  const total = path.at(-1).s;
  const away = p => Math.hypot(p.x - middle.x, p.z - middle.z);
  return {
    part,
    path,
    total,
    count: Math.max(1, Math.round(total / every)),
    middle,
    radius: path.reduce((most, p) => Math.max(most, away(p)), 0),
  };
}

// A lump with flattened, uneven sides.
function stoneShape() {
  const stone = new THREE.IcosahedronGeometry(1, 0);
  const p = stone.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const at = hash(Math.round(p.getX(i) * 50), Math.round(p.getY(i) * 50 + p.getZ(i) * 90));
    const j = 0.72 + (at % 100) / 180;
    p.setXYZ(i, p.getX(i) * j, p.getY(i) * j * 0.75, p.getZ(i) * j);
  }
  stone.computeVertexNormals();
  return stone;
}

// Copies ready-made places into a mesh, or the first share of them, as far as there is room.
function append(mesh, { places, tints }, share = 1) {
  const wanted = Math.round((places.length / 16) * share);
  const n = Math.min(wanted, mesh.instanceMatrix.count - mesh.count);
  if (n <= 0) {
    return;
  }
  mesh.instanceMatrix.array.set(places.subarray(0, n * 16), mesh.count * 16);
  if (tints) {
    mesh.instanceColor.array.set(tints.subarray(0, n * 3), mesh.count * 3);
  }
  mesh.count += n;
}

// Sends only the used part to the graphics card.
function upload(mesh) {
  for (const attribute of [mesh.instanceMatrix, mesh.instanceColor]) {
    if (attribute) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, mesh.count * attribute.itemSize);
      attribute.needsUpdate = true;
    }
  }
}
