// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Heights of the real ground, from the Copernicus GLO-30 elevation model. Its tiles are public on AWS, one for each degree,
// as GeoTIFF files with tiles inside, packed with Deflate and the floating-point predictor. Only that kind is read here.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';

export const COPERNICUS = {
  name: 'Copernicus GLO-30',
  licence: 'free licence of the Copernicus programme',
  link: 'https://doi.org/10.5270/ESA-c5d3d65',
  notice:
    'Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.',
};

export class Elevation {
  constructor(cache) {
    this.cache = cache;
    this.tiles = new Map();
    mkdirSync(cache, { recursive: true });
  }

  async tile(south, west) {
    const key = `${south},${west}`;
    if (this.tiles.has(key)) {
      return this.tiles.get(key);
    }
    const two = (v, n) => String(Math.abs(v)).padStart(n, '0');
    const name = `Copernicus_DSM_COG_10_${south < 0 ? 'S' : 'N'}${two(south, 2)}_00_${west < 0 ? 'W' : 'E'}${two(west, 3)}_00_DEM`;
    const file = join(this.cache, `${name}.tif`);
    if (!existsSync(file)) {
      const reply = await fetch(`https://copernicus-dem-30m.s3.amazonaws.com/${name}/${name}.tif`);
      if (reply.status === 404) {
        this.tiles.set(key, null);
        return null;
      } // the sea has no tile
      if (!reply.ok) {
        throw new Error(`${name}: ${reply.status}`);
      }
      writeFileSync(file, Buffer.from(await reply.arrayBuffer()));
    }
    const tile = new Tile(readFileSync(file), south, west);
    this.tiles.set(key, tile);
    return tile;
  }

  /** Loads what is needed, after which at() answers without waiting. */
  async load(south, west, north, east) {
    for (let a = Math.floor(south); a <= Math.floor(north); a++) {
      for (let b = Math.floor(west); b <= Math.floor(east); b++) {
        await this.tile(a, b);
      }
    }
    return this;
  }

  /** Metres above the sea, between the four nearest measurements. */
  at(lat, lon) {
    const south = Math.floor(lat);
    const west = Math.floor(lon);
    const tile = this.tiles.get(`${south},${west}`);
    if (!tile) {
      return 0;
    }
    const u = (lon - west) * tile.width;
    const v = (1 - (lat - south)) * tile.height;
    const i = Math.min(tile.width - 2, Math.floor(u));
    const j = Math.min(tile.height - 2, Math.floor(v));
    const a = u - i;
    const b = v - j;
    return (
      (tile.value(i, j) * (1 - a) + tile.value(i + 1, j) * a) * (1 - b) +
      (tile.value(i, j + 1) * (1 - a) + tile.value(i + 1, j + 1) * a) * b
    );
  }
}

class Tile {
  constructor(data) {
    if (data.toString('latin1', 0, 2) !== 'II' || data.readUInt16LE(2) !== 42) {
      throw new Error('This is not a GeoTIFF of the expected kind');
    }
    const at = data.readUInt32LE(4);
    const tags = new Map();
    const sizes = { 1: 1, 2: 1, 3: 2, 4: 4, 12: 8 };
    for (let i = 0, n = data.readUInt16LE(at); i < n; i++) {
      const e = at + 2 + i * 12;
      const id = data.readUInt16LE(e);
      const type = data.readUInt16LE(e + 2);
      const count = data.readUInt32LE(e + 4);
      const from = (sizes[type] ?? 1) * count > 4 ? data.readUInt32LE(e + 8) : e + 8;
      if (type === 3 || type === 4) {
        tags.set(
          id,
          Array.from({ length: count }, (_, k) =>
            type === 3 ? data.readUInt16LE(from + k * 2) : data.readUInt32LE(from + k * 4),
          ),
        );
      }
    }
    const one = id => tags.get(id)?.[0];
    Object.assign(this, {
      data,
      width: one(256),
      height: one(257),
      across: one(322),
      down: one(323),
      offsets: tags.get(324),
      lengths: tags.get(325),
      blocks: new Map(),
    });
    if (one(258) !== 32 || one(339) !== 3 || ![8, 32946].includes(one(259)) || one(317) !== 3) {
      throw new Error(
        `Unexpected GeoTIFF: bits ${one(258)}, format ${one(339)}, packing ${one(259)}, predictor ${one(317)}`,
      );
    }
    this.columns = Math.ceil(this.width / this.across);
  }

  block(n) {
    let block = this.blocks.get(n);
    if (block) {
      return block;
    }
    const { across: w, down: h } = this;
    const raw = inflateSync(this.data.subarray(this.offsets[n], this.offsets[n] + this.lengths[n]));
    const bytes = Buffer.alloc(4);
    block = new Float32Array(w * h);
    // Each row holds the first bytes of all numbers, then the second bytes, and so on, each stored as a difference from the one before.
    for (let y = 0; y < h; y++) {
      const row = raw.subarray(y * w * 4, (y + 1) * w * 4);
      for (let i = 1; i < row.length; i++) {
        row[i] = (row[i] + row[i - 1]) & 255;
      }
      for (let x = 0; x < w; x++) {
        for (let k = 0; k < 4; k++) {
          bytes[k] = row[x + k * w];
        }
        block[y * w + x] = bytes.readFloatBE(0);
      }
    }
    this.blocks.set(n, block);
    return block;
  }

  value(x, y) {
    return this.block(Math.floor(y / this.down) * this.columns + Math.floor(x / this.across))[
      (y % this.down) * this.across + (x % this.across)
    ];
  }
}
