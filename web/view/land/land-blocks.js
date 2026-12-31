// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Draws distant squares of land together. A square has its ground and two things to draw for each kind of tree, and hundreds of squares are in sight. Out there one
// block of squares does as well as a single one: a block that is half in the picture sends some trees for nothing, and saves many orders.

import * as THREE from 'three';
import { joinIndexed } from '../join.js';

const SIDE = 4; // squares along the side of a block
const NEAREST = 2; // squares between the eye and a block at least. Nearer ones change too often

const COARSE = 2000; // corners of a square of ground. Those near a track have many more, and stay alone
export const TRUNKS = 900; // metres from which only the crowns of a wood are seen

const blockOf = ([cx, cz]) => [Math.floor(cx / SIDE), Math.floor(cz / SIDE)];

/** One mesh in the place of many with the same shape and material. */
function together(meshes) {
  const count = meshes.reduce((sum, mesh) => sum + mesh.count, 0);
  const mesh = new THREE.InstancedMesh(meshes[0].geometry, meshes[0].material, count);
  const isTinted = !!meshes[0].instanceColor;
  if (isTinted) {
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
  }
  let at = 0;
  for (const part of meshes) {
    mesh.instanceMatrix.array.set(part.instanceMatrix.array.subarray(0, part.count * 16), at * 16);
    if (isTinted) {
      mesh.instanceColor.array.set(part.instanceColor.array.subarray(0, part.count * 3), at * 3);
    }
    at += part.count;
  }
  mesh.boundingSphere = meshes
    .slice(1)
    .reduce((ball, part) => ball.union(part.boundingSphere), meshes[0].boundingSphere.clone());
  mesh.receiveShadow = meshes[0].receiveShadow;
  mesh.renderOrder = meshes[0].renderOrder;
  mesh.name = meshes[0].name;
  mesh.userData.trunk = meshes[0].userData.trunk;
  mesh.matrixAutoUpdate = false;
  return mesh;
}

/** One piece of ground in the place of many. */
function groundOf(meshes) {
  const mesh = new THREE.Mesh(
    joinIndexed(meshes.map(({ geometry }) => geometry)),
    meshes[0].material,
  );
  mesh.receiveShadow = true;
  mesh.userData.own = true;
  mesh.matrixAutoUpdate = false;
  return mesh;
}

export class LandBlocks {
  constructor(scene) {
    this.scene = scene;
    this.blocks = new Map();
  }

  /** Takes a block apart, when its squares come near or one of them goes. Say it before a square is dropped. */
  #open(name) {
    const { meshes, parts } = this.blocks.get(name);
    this.blocks.delete(name);
    for (const mesh of meshes) {
      this.scene.remove(mesh);
      if (mesh.userData.own) {
        mesh.geometry.dispose();
      }
      mesh.dispose?.();
    }
    for (const part of parts) {
      part.visible = true;
      part.userData.joined = false;
    }
  }

  drop(at) {
    const name = blockOf(at).join();
    if (this.blocks.has(name)) {
      this.#open(name);
    }
  }

  /**
   * Joins at most one block in each picture, or all of them. Returns whether there may be more to join. squares: those that are there, by name.
   * coming: the names of those that are still to be made. middle: the square of the eye. size: metres of a square.
   */
  follow(squares, coming, [mx, mz], size, all = false) {
    const away = (bx, bz) => {
      const gap = (from, at) => Math.max(from * SIDE - at, 0, at - (from + 1) * SIDE + 1);
      return Math.hypot(gap(bx, mx), gap(bz, mz));
    };
    for (const [name, { at, meshes }] of this.blocks) {
      if (away(...at) < NEAREST) {
        this.#open(name);
        continue;
      }
      for (const mesh of meshes) {
        mesh.visible = !mesh.userData.trunk || away(...at) * size < TRUNKS;
      }
    }
    const unfinished = new Set(coming.map(name => blockOf(name.split(',').map(Number)).join()));
    const loose = new Map();
    for (const group of squares.values()) {
      const at = blockOf(group.userData.at);
      const name = at.join();
      if (!this.blocks.has(name) && !unfinished.has(name) && away(...at) >= NEAREST) {
        (loose.get(name) ?? loose.set(name, { at, groups: [] }).get(name)).groups.push(group);
      }
    }
    for (const [name, { at, groups }] of loose) {
      this.#join(name, at, groups);
      if (!all) {
        return true;
      }
    }
    return false;
  }

  #join(name, at, groups) {
    const kinds = new Map();
    for (const part of groups.flatMap(({ children }) => children)) {
      const isGround = part.userData.own && part.geometry.attributes.position.count <= COARSE;
      if (isGround || (part.isInstancedMesh && part.boundingSphere)) {
        const key = isGround ? 'ground' : `${part.geometry.uuid} ${part.material.uuid}`;
        (kinds.get(key) ?? kinds.set(key, []).get(key)).push(part);
      }
    }
    const parts = [];
    const meshes = [];
    for (const same of kinds.values()) {
      if (same.length > 1) {
        const mesh = same[0].isInstancedMesh ? together(same) : groundOf(same);
        meshes.push(mesh);
        parts.push(...same);
        this.scene.add(mesh);
      }
    }
    for (const part of parts) {
      part.visible = false;
      part.userData.joined = true;
    }
    this.blocks.set(name, { at, meshes, parts });
  }
}
