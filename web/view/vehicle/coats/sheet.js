// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// A surface as pictures, drawn by the page itself.

import * as THREE from 'three';

/** Three pictures of one surface: its colour, how high it stands, and how rough and how metallic it is. */
export class Sheet {
  constructor(size, units) {
    this.size = size;
    this.units = units;
    [this.colour, this.high, this.rough] = [0, 1, 2].map(() => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const c = canvas.getContext('2d', { willReadFrequently: true });
      c.scale(size / units, size / units);
      return c;
    });
  }
  /** Runs a drawing inside one place, with its corner at 0, 0. */
  at([x, y, w, h], draw) {
    const all = [this.colour, this.high, this.rough];
    for (const c of all) {
      c.save();
      c.beginPath();
      c.rect(x, y, w, h);
      c.clip();
      c.translate(x, y);
    }
    draw(...all, w, h);
    for (const c of all) {
      c.restore();
    }
  }

  textures(strength, repeat) {
    const { size } = this;
    const texture = (canvas, colour) => {
      const t = new THREE.CanvasTexture(canvas);
      if (colour) {
        t.colorSpace = THREE.SRGBColorSpace;
      }
      t.anisotropy = 8;
      if (repeat) {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
      }
      return t;
    };
    const normal = document.createElement('canvas');
    normal.width = normal.height = size;
    const n = normal.getContext('2d');
    const high = this.high.getImageData?.(0, 0, size, size).data;
    if (high?.length) {
      // The slope between the neighbours of each point becomes the direction in which it faces.
      const picture = n.createImageData(size, size);
      const out = picture.data;
      const k = (strength * size) / this.units / 255;
      const last = size - 1;
      for (let y = 0; y < size; y++) {
        const up = (y ? y - 1 : repeat ? last : 0) * size;
        const down = (y < last ? y + 1 : repeat ? 0 : last) * size;
        const row = y * size;
        for (let x = 0; x < size; x++) {
          const left = x ? x - 1 : repeat ? last : 0;
          const right = x < last ? x + 1 : repeat ? 0 : last;
          const dx = (high[(row + left) * 4] - high[(row + right) * 4]) * k;
          const dy = (high[(down + x) * 4] - high[(up + x) * 4]) * k;
          const long = 127 / Math.sqrt(dx * dx + dy * dy + 1);
          const i = (row + x) * 4;
          out[i] = 128 + dx * long;
          out[i + 1] = 128 + dy * long;
          out[i + 2] = 128 + long;
          out[i + 3] = 255;
        }
      }
      n.putImageData(picture, 0, 0);
    }
    const rough = texture(this.rough.canvas);
    return {
      map: texture(this.colour.canvas, true),
      normalMap: texture(normal),
      roughnessMap: rough,
      metalnessMap: rough,
    };
  }
}
