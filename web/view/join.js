// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Joins simple shapes into one, because each mesh is a separate order to the graphics card.

// @ts-check

import * as THREE from 'three';

/**
 * Joins simple shapes that share the same attributes into one.
 * @param {THREE.BufferGeometry[]} shapes
 */
export function join(shapes) {
  const parts = shapes.map(shape => (shape.index ? shape.toNonIndexed() : shape));
  const result = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv', 'color']) {
    if (!parts[0].attributes[name]) {
      continue;
    }
    const width = parts[0].attributes[name].itemSize;
    const data = new Float32Array(
      parts.reduce((sum, p) => sum + p.attributes[name].array.length, 0),
    );
    let at = 0;
    for (const part of parts) {
      data.set(part.attributes[name].array, at);
      at += part.attributes[name].array.length;
    }
    result.setAttribute(name, new THREE.BufferAttribute(data, width));
  }
  return result;
}

/**
 * Joins shapes that all have an index, and keeps it: points that triangles share stay shared, which saves most of the memory of a long rail.
 * @param {THREE.BufferGeometry[]} shapes
 */
export function joinIndexed(shapes) {
  const result = new THREE.BufferGeometry();
  for (const name of Object.keys(shapes[0].attributes)) {
    const parts = shapes.map(({ attributes }) => attributes[name].array);
    const data = new Float32Array(parts.reduce((sum, part) => sum + part.length, 0));
    let at = 0;
    for (const part of parts) {
      data.set(part, at);
      at += part.length;
    }
    const { itemSize } = shapes[0].attributes[name];
    result.setAttribute(name, new THREE.BufferAttribute(data, itemSize));
  }
  // Each has one: that is what this function is for.
  const corners = shapes.map(({ index }) => /** @type {THREE.BufferAttribute} */ (index).array);
  const index = new Uint32Array(corners.reduce((sum, part) => sum + part.length, 0));
  let first = 0;
  let at = 0;
  shapes.forEach((shape, n) => {
    for (const corner of corners[n]) {
      index[at++] = first + corner;
    }
    first += shape.attributes.position.count;
  });
  result.setIndex(new THREE.BufferAttribute(index, 1));
  return result;
}

/**
 * All attributes that two shapes need to share before join() can take both.
 * @param {THREE.BufferGeometry} shape
 */
const kindOf = ({ attributes, index }) => `${Object.keys(attributes).sort()} ${!!index}`;

/**
 * Makes one mesh for each material out of the many in a group, and leaves out of it what moves. The parts keep their places. Use it on a thing that
 * was put together from single meshes: a ladder with twelve rungs is then one order to the graphics card, and not fourteen.
 * @template {THREE.Object3D} Thing
 * @param {Thing} group
 * @param {(THREE.Object3D | undefined)[]} moving
 */
export function gather(group, moving = []) {
  group.updateMatrixWorld(true);
  const home = group.matrixWorld.clone().invert();
  /** @type {Map<string, THREE.Mesh[]>} */
  const found = new Map();
  const visit = (/** @type {THREE.Object3D} */ thing) => {
    if (moving.includes(thing)) {
      return;
    }
    if (
      thing instanceof THREE.Mesh &&
      !(thing instanceof THREE.InstancedMesh) &&
      !thing.morphTargetInfluences
    ) {
      const key = `${thing.material.uuid} ${kindOf(thing.geometry)} ${thing.castShadow} ${thing.receiveShadow}`;
      found.set(key, [...(found.get(key) ?? []), thing]);
    }
    thing.children.forEach(visit);
  };
  group.children.forEach(visit);
  for (const parts of found.values()) {
    if (parts.length < 2) {
      continue;
    }
    const shapes = parts.map(part =>
      part.geometry.clone().applyMatrix4(part.matrixWorld.clone().premultiply(home)),
    );
    const whole = shapes[0].index ? joinIndexed(shapes) : join(shapes);
    const mesh = new THREE.Mesh(whole, parts[0].material);
    mesh.castShadow = parts[0].castShadow;
    mesh.receiveShadow = parts[0].receiveShadow;
    for (const part of parts) {
      part.removeFromParent();
      part.geometry.dispose();
    }
    group.add(mesh);
  }
  return group;
}
