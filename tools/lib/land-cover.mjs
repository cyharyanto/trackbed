// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// What covers the ground, from ESA WorldCover: a map of the world in squares of 10 m, made from satellite pictures. A tile is a GeoTIFF of
// three degrees each way with many blocks inside. Only the blocks that are needed are fetched, and kept.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';

export const WORLD_COVER = {
  name: 'ESA WorldCover 10 m 2021 v200',
  licence: 'CC BY 4.0',
  link: 'https://doi.org/10.5281/zenodo.7254221',
  notice:
    '© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium',
};

/** The letter for each number of the map: trees, shrubs, grass, fields, buildings, bare ground, water, wetland. */
const LETTERS = { 10: 't', 20: 's', 30: 'g', 40: 'f', 50: 'b', 60: 'o', 80: 'w', 90: 'm', 95: 'm' };
const DEGREES = 3;
const HEAD = 262144; // bytes at the start of a tile, with the list of its blocks

const pad = (v, n) => String(Math.abs(v)).padStart(n, '0');

class CoverTile {
  constructor(cache, south, west) {
    const name = `${south < 0 ? 'S' : 'N'}${pad(south, 2)}${west < 0 ? 'W' : 'E'}${pad(west, 3)}`;
    this.url = `https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_${name}_Map.tif`;
    Object.assign(this, { cache, name, north: south + DEGREES, west, blocks: new Map() });
  }

  async part(label, from, length) {
    const file = join(this.cache, `${this.name}-${label}.bin`);
    if (!existsSync(file)) {
      const reply = await fetch(this.url, {
        headers: { Range: `bytes=${from}-${from + length - 1}` },
      });
      if (reply.status !== 206) {
        throw new Error(`${this.url}: ${reply.status}`);
      }
      writeFileSync(file, Buffer.from(await reply.arrayBuffer()));
    }
    return readFileSync(file);
  }

  async open() {
    const head = await this.part('head', 0, HEAD);
    if (head.toString('latin1', 0, 2) !== 'II' || head.readUInt16LE(2) !== 42) {
      throw new Error(`${this.name} is not a GeoTIFF of the expected kind`);
    }
    const at = head.readUInt32LE(4);
    const tags = {};
    for (let i = 0, n = head.readUInt16LE(at); i < n; i++) {
      const e = at + 2 + i * 12;
      const [type, count] = [head.readUInt16LE(e + 2), head.readUInt32LE(e + 4)];
      const isShort = type === 3 && count === 1;
      tags[head.readUInt16LE(e)] = {
        count,
        value: isShort ? head.readUInt16LE(e + 8) : head.readUInt32LE(e + 8),
      };
    }
    const list = ({ count, value }) =>
      Array.from({ length: count }, (_, i) => head.readUInt32LE(value + i * 4));
    if (tags[259].value !== 8 || tags[258].value !== 8 || (tags[317]?.value ?? 1) !== 1) {
      throw new Error(`${this.name} is packed in a way that is not read here`);
    }
    this.width = tags[256].value;
    this.block = tags[322].value;
    this.offsets = list(tags[324]);
    this.lengths = list(tags[325]);
    return this;
  }

  place(lat, lon) {
    const scale = this.width / DEGREES;
    return [Math.floor((lon - this.west) * scale), Math.floor((this.north - lat) * scale)];
  }

  async load([south, west, north, east]) {
    const [x0, y0] = this.place(north, west).map(v => Math.floor(v / this.block));
    const [x1, y1] = this.place(south, east).map(v => Math.floor(v / this.block));
    const across = Math.ceil(this.width / this.block);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const n = y * across + x;
        const data = await this.part(n, this.offsets[n], this.lengths[n]);
        this.blocks.set(`${x},${y}`, inflateSync(data));
      }
    }
    return this;
  }

  at(lat, lon) {
    const [x, y] = this.place(lat, lon);
    const { block } = this;
    const data = this.blocks.get(`${Math.floor(x / block)},${Math.floor(y / block)}`);
    return LETTERS[data?.[(y % block) * block + (x % block)]] ?? 't';
  }
}

/** The cover of an area, [south, west, north, east], within one tile. Answers with at(lat, lon), a letter. */
export async function landCover(cache, area) {
  mkdirSync(cache, { recursive: true });
  const south = Math.floor(area[0] / DEGREES) * DEGREES;
  const west = Math.floor(area[1] / DEGREES) * DEGREES;
  if (area[2] > south + DEGREES || area[3] > west + DEGREES) {
    throw new Error('The place lies on more than one tile of the land cover');
  }
  const tile = await new CoverTile(cache, south, west).open();
  return tile.load(area);
}
