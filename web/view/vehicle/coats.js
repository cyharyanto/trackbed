// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Painted metal, drawn by the page itself. There are two sheets. "Worn" is plain paint that repeats: dust, streaks and
// chips. "Plates" holds doors, grilles, dented sheet and letters, each at its own place. Both are drawn in greys. The colour of
// the paint is kept in the corners of each shape, so one material serves every livery and a detailed vehicle stays a few things to draw.

import * as THREE from 'three';
import { drawPlates, placeOf, UNITS } from './coats/plates.js';
import { drawWorn } from './coats/worn.js';

// The plain paint repeats after this many metres.
const METRES = 2;

export class Coats {
  /** fine: use the large pictures. */
  constructor(fine = true) {
    const make = (maps, more) =>
      new THREE.MeshStandardMaterial({
        ...maps,
        vertexColors: true,
        roughness: 1,
        metalness: 1,
        envMapIntensity: 1.15,
        ...more,
      });
    this.worn = make(drawWorn(fine ? 1024 : 512));
    this.plates = make(drawPlates(fine ? 2048 : 1024), {
      alphaTest: 0.45,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    });
  }

  /** A paint to give to a kit in place of a material. dust: how much of the road's dirt it has taken, from 0 to 1. */
  paint(colour, dust = 0.5) {
    return { coat: this.worn, colour: new THREE.Color(colour), dust };
  }

  /** Gives a shape in its final place its colour, its share of dirt, and a picture that runs on over neighbouring shapes. */
  static dress(shape, { colour, dust }) {
    const s = shape.index ? shape.toNonIndexed() : shape;
    const { position: p, normal: n } = s.attributes;
    const uv = new Float32Array(p.count * 2);
    const tint = new Float32Array(p.count * 3);
    const dirt = new THREE.Color('#5d4f3f');
    const mixed = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const nx = Math.abs(n.getX(i));
      const ny = Math.abs(n.getY(i));
      const nz = Math.abs(n.getZ(i));
      if (nx >= ny && nx >= nz) {
        uv[i * 2] = z;
        uv[i * 2 + 1] = y;
      } else if (ny >= nz) {
        const over = nx > nz;
        uv[i * 2] = over ? z : x;
        uv[i * 2 + 1] = over ? x : z;
      } else {
        uv[i * 2] = x;
        uv[i * 2 + 1] = y;
      }
      uv[i * 2] /= METRES;
      uv[i * 2 + 1] /= METRES;
      const low = Math.min(1, Math.max(0, (2.4 - y) / 2));
      const top = n.getY(i) > 0.7 ? 0.4 : 0;
      mixed.copy(colour).lerp(dirt, dust * Math.min(0.85, low * low * 0.75 + top));
      mixed.toArray(tint, i * 3);
    }
    s.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    s.setAttribute('color', new THREE.BufferAttribute(tint, 3));
    return s;
  }

  /** A flat piece with one of the plates on it. It faces +z. A width below 0 turns the picture round. A place outside the list is taken as a letter. */
  plate(name, w, h, colour) {
    const [x, y, wide, tall] = placeOf(name);
    const shape = new THREE.PlaneGeometry(Math.abs(w), h).toNonIndexed();
    const { uv, position } = shape.attributes;
    const c = new THREE.Color(colour);
    const tint = new Float32Array(position.count * 3);
    const inset = 1.5;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(
        i,
        (x + inset + (w < 0 ? 1 - uv.getX(i) : uv.getX(i)) * (wide - inset * 2)) / UNITS,
        1 - (y + inset + (1 - uv.getY(i)) * (tall - inset * 2)) / UNITS,
      );
      c.toArray(tint, i * 3);
    }
    shape.setAttribute('color', new THREE.BufferAttribute(tint, 3));
    return shape;
  }
}
