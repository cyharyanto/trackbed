// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The workshop of the structures.

import * as THREE from 'three';
import { join } from '../join.js';
import { peopleMaterial } from '../people.js';

/** A material in another colour. Things that are drawn together share the material, and carry the colour in their points: see pour(). */
export function painted(material, colour) {
  const copy = material.clone();
  copy.color?.set(colour);
  copy.userData = { ...copy.userData, paintOf: material };
  return copy;
}

/** Writes one colour into every point of a shape. */
function tinted(shape, { r, g, b }) {
  const { count } = shape.attributes.position;
  const data = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    data.set([r, g, b], i * 3);
  }
  shape.setAttribute('color', new THREE.BufferAttribute(data, 3));
  return shape;
}

/** A copy of a thing that is drawn together with others, for the validator, which looks at each on its own. */
function apart(group, pieces) {
  const copy = group.clone();
  for (const [material, shapes] of pieces) {
    copy.add(new THREE.Mesh(join(shapes), material));
  }
  return copy;
}

/** What a builder of structures works with: the scene, the land, the materials and sizes, and a kit for each thing. */
export class Site {
  constructor(scene, materials, plants, land, size, night) {
    Object.assign(this, { scene, m: materials, plants, land, size, night });
    this.small = size.small;
    this.k = this.small ? 0.45 : 1;
    this.lit = new THREE.MeshStandardMaterial({
      color: '#fff1d0',
      emissive: '#ffd890',
      emissiveIntensity: night ? 5 : 0.35,
    });
    this.window = new THREE.MeshStandardMaterial({
      color: '#1b2226',
      roughness: 0.08,
      metalness: 0.3,
      emissive: '#ffb860',
      emissiveIntensity: night ? 1.4 : 0,
    });
    this.undercoats = new Map(); // by the material that is painted
    this.lamps = [];
    this.stands = []; // stands: the floor of each building, for the validator
    this.watchers = []; // everybody beside the track, for the validator
    this.making = '';
  }

  /** The material that all paints on another one share. The colour comes from the points of a shape. */
  undercoat(material) {
    const { undercoats } = this;
    if (!undercoats.has(material)) {
      const under = material.clone();
      under.vertexColors = true;
      under.color?.set('#ffffff');
      undercoats.set(material, under);
    }
    return undercoats.get(material);
  }

  /** The same workshop for things that are drawn together: call pour() when all are made. It joins them by material, whatever their colour. */
  together() {
    const shared = Object.create(this);
    shared.pool = new Map();
    return shared;
  }

  pour(name) {
    const bases = new Set([...this.pool.keys()].map(({ userData }) => userData?.paintOf));
    const joined = new Map();
    for (const [material, shapes] of this.pool) {
      const base = material.userData?.paintOf ?? (bases.has(material) ? material : null);
      const look = base?.color ? this.undercoat(base) : material;
      const all = joined.get(look) ?? joined.set(look, []).get(look);
      all.push(...(look === material ? shapes : shapes.map(s => tinted(s, material.color))));
    }
    for (const [material, shapes] of joined) {
      const mesh = new THREE.Mesh(join(shapes), material);
      mesh.name = name;
      mesh.castShadow = mesh.receiveShadow = true;
      this.scene.add(mesh);
    }
  }

  // Joins the pieces of one thing by material. Boxes get pictures at true size.
  kit(x, y, z, turn = 0) {
    const pieces = new Map();
    const group = new THREE.Group();
    group.name = this.making;
    group.position.set(x, y, z);
    group.rotation.y = turn;
    const add = (material, shape, px = 0, py = 0, pz = 0) => {
      shape.translate(px, py, pz);
      if (!pieces.has(material)) {
        pieces.set(material, []);
      }
      pieces.get(material).push(shape);
    };
    const box = (
      material,
      w,
      h,
      d,
      px,
      py,
      pz,
      { tile = this.small ? 1 : 2.4, turnZ = 0, turnX = 0 } = {},
    ) => {
      const shape = new THREE.BoxGeometry(w, h, d);
      const uv = shape.attributes.uv;
      const n = shape.attributes.normal;
      const p = shape.attributes.position;
      for (let i = 0; i < uv.count; i++) {
        Math.abs(n.getY(i)) > 0.5
          ? uv.setXY(i, p.getX(i) / tile, p.getZ(i) / tile)
          : Math.abs(n.getX(i)) > 0.5
            ? uv.setXY(i, p.getZ(i) / tile, p.getY(i) / tile)
            : uv.setXY(i, p.getX(i) / tile, p.getY(i) / tile);
      }
      if (turnZ) {
        shape.rotateZ(turnZ);
      }
      if (turnX) {
        shape.rotateX(turnX);
      }
      add(material, shape, px, py, pz);
    };
    const done = ({ shadow = true } = {}) => {
      if (this.pool) {
        group.updateMatrix();
        this.scene.userData.things?.push(apart(group, pieces));
        for (const [material, shapes] of pieces) {
          const all = this.pool.get(material) ?? this.pool.set(material, []).get(material);
          all.push(...shapes.map(shape => shape.applyMatrix4(group.matrix)));
        }
        return group;
      }
      for (const [material, shapes] of pieces) {
        const mesh = new THREE.Mesh(join(shapes), material);
        mesh.castShadow = shadow;
        mesh.receiveShadow = true;
        group.add(mesh);
      }
      this.scene.add(group);
      return group;
    };
    return { add, box, done, group };
  }

  /**
   * Joins people into the group's own colour-by-vertex shape. list: each as [shape, x, y, z, turn]. Turned by 0 a person looks along -z.
   * besideTrack: the track runs along the middle of the kit, at x = 0, and they are there to see the train.
   */
  crowd(kit, list, { besideTrack = false } = {}) {
    if (!list.length) {
      return;
    }
    if (besideTrack) {
      const { x, z } = kit.group.position;
      this.watchers.push(
        ...list.map(([, side, , , turn]) => ({ name: this.making, x, z, side, turn })),
      );
    }
    kit.add(
      peopleMaterial,
      join(list.map(([shape, x, y, z, turn]) => shape.rotateY(turn).translate(x, y, z))),
    );
  }
}
