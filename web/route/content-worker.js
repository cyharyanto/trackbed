// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Reads what a route on the user's device looks like. The engine's own file readers do most of it, in a runtime apart
// from the one that drives the train, so that loading a hillside never holds up a train.

import { readPicture } from './pictures.js';

let bridge;
let route = '';
const worlds = new Map();
let compressed = true;
let seasons = [];
const files = new Map(); // lower-case path -> File

const bytes = path => new Uint8Array(new FileReaderSync().readAsArrayBuffer(files.get(path)));
const tidy = path => {
  const out = [];
  for (const part of path.replaceAll('/', '\\').toLowerCase().split('\\')) {
    if (part === '..') {
      out.pop();
    } else if (part && part !== '.') {
      out.push(part);
    }
  }
  return out.join('\\');
};

const EMPTY_WORLD = 500; // bytes: a world file without anything in it is shorter than this

const jobs = {
  async open({ runtime, opened }) {
    for (const [path, file] of opened) {
      files.set(path.toLowerCase(), file);
    }
    const { dotnet } = await import(runtime);
    const { getAssemblyExports, getConfig, runMain, setModuleImports } = await dotnet.create();
    setModuleImports('trackbed', { readFile: path => bytes(path.toLowerCase()) });
    await runMain();
    bridge = (await getAssemblyExports(getConfig().mainAssemblyName)).Bridge;
    bridge.AddFiles([...files.keys()].filter(path => !/\.(ace|dds|wav)$/.test(path)));
    bridge.PrepareScenery();
    return JSON.parse(bridge.Offered());
  },

  runs({ name }) {
    return JSON.parse(bridge.Runs(name));
  },

  choose({ name, s3tc, season }) {
    route = name.toLowerCase();
    compressed = s3tc;
    seasons = season;
    const place = new RegExp(
      `^routes\\\\${route.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\\\world\\\\w([+-]\\d+)([+-]\\d+)\\.w$`,
    );
    for (const path of files.keys()) {
      const found = path.match(place);
      if (found) {
        worlds.set(`${Number(found[1])},${Number(found[2])}`, path);
      }
    }
    return { tiles: worlds.size };
  },

  /** One sound file, looked for beside the vehicle or route first and then among the sounds that all share: { path, about }, or null. */
  sound({ path }) {
    const name = path.slice(path.toLowerCase().lastIndexOf('\\sound\\') + 1);
    const found = [path, name].map(tidy).find(one => files.has(one));
    return found ? { path: found, about: JSON.parse(bridge.Sound(found)) } : null;
  },

  recording({ name, folders }) {
    const found = folders.map(folder => tidy(`${folder}\\${name}`)).find(one => files.has(one));
    if (!found) {
      throw new Error('it is not in the folder');
    }
    return bytes(found);
  },

  /** The names of the two sound files of the track, for inside and outside a vehicle. */
  trackSounds({ folder }) {
    const path = tidy(`${folder}\\ttype.dat`);
    return files.has(path) ? JSON.parse(bridge.TrackSounds(path)) : [];
  },

  world({ x, z }) {
    const path = worlds.get(`${x},${z}`);
    const things = path ? JSON.parse(bridge.World(route, path)).things : [];
    // Open Rails passes over what it does not understand. A long file that holds nothing is damaged.
    if (path && !things.length && files.get(path).size > EMPTY_WORLD) {
      throw new Error('nothing in it could be read');
    }
    return things;
  },

  /** The ground at a tile, which may be part of a larger piece. Null where the route has none. */
  ground({ x, z, sizes = [1, 2], folder = 'tiles' }) {
    for (const size of sizes) {
      const [tileX, tileZ, name] = bridge.GroundName(x, z, size).split(',');
      const path = `routes\\${route}\\${folder}\\${name}`.toLowerCase();
      if (!files.has(`${path}.t`) || !files.has(`${path}_y.raw`)) {
        continue;
      }
      const about = JSON.parse(bridge.Ground(`${path}.t`));
      const raw = bytes(`${path}_y.raw`);
      const heights = new Uint16Array(raw.buffer, 0, about.samples ** 2);
      const hidden = files.has(`${path}_f.raw`) ? bytes(`${path}_f.raw`) : null;
      return { ...about, tileX: Number(tileX), tileZ: Number(tileZ), size, heights, hidden };
    }
    return null;
  },

  shape({ path, still }) {
    const whole = files.has(tidy(path)) ? tidy(path) : null;
    if (!whole) {
      return null;
    }
    const packed = bridge.Shape(whole, still);
    const sizes = new DataView(packed.buffer, packed.byteOffset, 12);
    const text = sizes.getInt32(0, true);
    const many = sizes.getInt32(4, true);
    const corners = sizes.getInt32(8, true);
    const start = 12 + Math.ceil(text / 4) * 4;
    const buffer = packed.slice(start).buffer;
    return {
      ...JSON.parse(new TextDecoder().decode(packed.subarray(12, 12 + text))),
      vertices: new Float32Array(buffer, 0, many / 4),
      corners: new Uint32Array(buffer, many, corners / 4),
    };
  },

  /** A texture by the name a file gives it. DDS stands in for ACE, and the other way round, as in Open Rails. */
  async picture({ name, folders, plain = false }) {
    for (const folder of folders.flatMap(folder => [
      ...seasons.map(season => `${folder}\\${season}`),
      folder,
    ])) {
      const path = tidy(`${folder}\\${name}`);
      const stem = path.replace(/\.(ace|dds)$/, '');
      const found = [`${stem}.dds`, `${stem}.ace`].find(file => files.has(file));
      if (found) {
        return readPicture(bytes(found), found, compressed && !plain);
      }
    }
    return null;
  },
};

const carried = value =>
  value?.vertices
    ? [value.vertices.buffer]
    : value?.heights
      ? [value.heights.buffer, ...(value.hidden ? [value.hidden.buffer] : [])]
      : value?.levels?.[0]?.data
        ? [...new Set(value.levels.map(level => level.data.buffer))]
        : [];

addEventListener('message', async ({ data: { id, job, ...ask } }) => {
  if (!job) {
    return;
  }
  try {
    const value = await jobs[job](ask);
    postMessage({ id, value }, carried(value));
  } catch (error) {
    postMessage({ id, error: String(error?.message ?? error) });
  }
});
