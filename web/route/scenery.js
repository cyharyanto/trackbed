// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Everything a route's world files stand on the ground. A thing seen in a thousand places is drawn once, with a list of places.

import * as THREE from 'three';
import { Decals } from './decals.js';

const near = new THREE.Matrix4();
const ray = new THREE.Ray();
const hit = new THREE.Vector3();
const start = new THREE.Vector3();
const end = new THREE.Vector3();
const line = new THREE.Line3();

/** The space a shape fills, over its finest level. */
function boxOf(shape) {
  if (!shape.box) {
    shape.box = new THREE.Box3();
    for (const { geometry } of shape.levels[0].parts) {
      if (!geometry.boundingBox) {
        geometry.computeBoundingBox();
      }
      shape.box.union(geometry.boundingBox);
    }
  }
  return shape.box;
}

export class RouteScenery {
  tiles = new Map();
  #batches = new Map();
  #at = new THREE.Vector3(1e9, 0, 0);

  constructor(scene, content, ground, reach, far) {
    Object.assign(this, { scene, content, ground, reach, far, group: new THREE.Group() });
    scene.add(this.group);
    this.decals = new Decals(scene, content, ground);
  }

  async load(x, z) {
    const key = `${x},${z}`;
    if (this.tiles.has(key)) {
      return;
    }
    const tile = { things: [], decals: [] };
    this.tiles.set(key, tile);
    let things = [];
    try {
      things = await this.content.ask('world', { x, z });
    } catch (error) {
      this.content.missing.add(`world ${key}: ${error.message.slice(0, 120)}`);
    }
    const [mx, mz] = this.ground.middle(x, z);
    tile.things = (
      await Promise.all(
        things
          .filter(thing => thing.shape)
          .map(async thing => {
            const shape = await this.content.shape(thing.shape, true);
            if (!shape) {
              return null;
            }
            const m = thing.place;
            const size = Math.hypot(m[0], m[1], m[2]) || 1;
            return {
              shape,
              matrix: m,
              x: mx + m[12],
              y: m[13],
              z: mz + m[14],
              radius: shape.radius * size,
            };
          }),
      )
    ).filter(Boolean);
    const decals = await Promise.all(
      things
        .filter(({ kind }) => kind === 'transfer')
        .map(thing => this.decals.lay(thing, x, z, mx, mz)),
    );
    tile.decals = decals.filter(Boolean);
    if (!this.tiles.has(key)) {
      this.drop(tile); // the train has gone on in the meantime
    }
    this.dirty = true;
  }

  drop({ decals }) {
    decals.forEach(decal => this.decals.take(decal));
    decals.length = 0;
  }

  async around(x, z, progress) {
    const [cx, cz] = this.ground.tileAt(x, z);
    const { reach } = this;
    const wanted = [];
    for (let dz = -reach; dz <= reach; dz++) {
      for (let dx = -reach; dx <= reach; dx++) {
        wanted.push([cx + dx, cz + dz]);
      }
    }
    let done = 0;
    await Promise.all(
      wanted.map(async ([a, b]) => {
        await this.load(a, b);
        progress?.(++done, wanted.length);
      }),
    );
    for (const key of this.tiles.keys()) {
      const [a, b] = key.split(',').map(Number);
      if (Math.max(Math.abs(a - cx), Math.abs(b - cz)) > reach + 1) {
        this.drop(this.tiles.get(key));
        this.tiles.delete(key);
        this.dirty = true;
      }
    }
  }

  /** Whether something taller than a rail stands between two points, or around the first. */
  between(from, to) {
    line.set(from, to);
    for (const { things } of this.tiles.values()) {
      for (const thing of things) {
        hit.set(thing.x, thing.y, thing.z);
        line.closestPointToPoint(hit, true, start);
        if (start.distanceTo(hit) > thing.radius) {
          continue;
        }
        const box = boxOf(thing.shape);
        if (box.max.y - box.min.y < 1) {
          continue;
        }
        near.fromArray(thing.matrix).setPosition(thing.x, thing.y, thing.z).invert();
        start.copy(from).applyMatrix4(near);
        if (box.distanceToPoint(start) < 1.5) {
          return true;
        }
        end.copy(to).applyMatrix4(near);
        const length = end.sub(start).length();
        ray.set(start, end.normalize());
        if (ray.intersectBox(box, hit) && hit.distanceTo(start) < length - 3) {
          return true;
        }
      }
    }
    return false;
  }

  /** Chooses, for every thing, how fine to draw it from here. */
  follow(eye) {
    if (!this.dirty && this.#at.distanceTo(eye) < 20) {
      return;
    }
    this.dirty = false;
    this.#at.copy(eye);
    const lists = new Map();
    for (const { things } of this.tiles.values()) {
      for (const thing of things) {
        const away = Math.hypot(thing.x - eye.x, thing.y - eye.y, thing.z - eye.z) - thing.radius;
        if (away > this.far) {
          continue;
        }
        // The distances were chosen for small screens. Ours show more, so each kind is kept for longer.
        const levels = thing.shape.levels;
        const level =
          levels.find(l => away < l.distance * 1.6) ??
          (levels.at(-1).distance >= 1500 ? levels.at(-1) : null);
        if (!level) {
          continue;
        }
        let list = lists.get(level);
        if (!list) {
          lists.set(level, (list = []));
        }
        list.push(thing);
      }
    }
    for (const [level, batch] of this.#batches) {
      if (!lists.has(level)) {
        for (const mesh of batch.meshes) {
          mesh.count = 0;
        }
      }
    }
    this.shown = 0;
    for (const [level, list] of lists) {
      let batch = this.#batches.get(level);
      this.shown += list.length;
      if (!batch || batch.room < list.length) {
        if (batch) {
          for (const mesh of batch.meshes) {
            this.group.remove(mesh);
            mesh.dispose();
          }
        }
        const room = Math.ceil(list.length * 1.4) + 4;
        const places = new THREE.InstancedBufferAttribute(new Float32Array(room * 16), 16).setUsage(
          THREE.DynamicDrawUsage,
        );
        batch = {
          room,
          places,
          meshes: level.parts.map(({ geometry, material }) => {
            const mesh = new THREE.InstancedMesh(geometry, material, 0);
            mesh.instanceMatrix = places;
            mesh.frustumCulled = false;
            mesh.castShadow = !material.transparent;
            mesh.receiveShadow = !material.userData.plant;
            if (material.transparent) {
              mesh.renderOrder = 1;
            }
            this.group.add(mesh);
            return mesh;
          }),
        };
        this.#batches.set(level, batch);
      }
      // Places are kept from where the eye is, so that they stay exact a hundred kilometres from the start.
      list.forEach((thing, i) => {
        batch.places.array.set(thing.matrix, i * 16);
        batch.places.array[i * 16 + 12] = thing.x - eye.x;
        batch.places.array[i * 16 + 13] = thing.y - eye.y;
        batch.places.array[i * 16 + 14] = thing.z - eye.z;
      });
      batch.places.needsUpdate = true;
      for (const mesh of batch.meshes) {
        mesh.count = list.length;
      }
    }
    this.group.position.copy(eye);
  }
}
