#!/usr/bin/env node
// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Fetches textures, plants and skies from Poly Haven (https://polyhaven.com), all CC0, through its public API.
//
//   node tools/fetch-assets.mjs                  the standard set, into web/assets/
//   node tools/fetch-assets.mjs --quality high   2K and 4K, into web/assets-high/, which Git ignores
//   node tools/fetch-assets.mjs --quality ultra  4K, for a graphics card with 8 GB or more. Several hundred megabytes
//
// The page uses assets-high when it is there. Every file is checked against the size and hash the API gives.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const quality = process.argv.includes('--quality')
  ? process.argv[process.argv.indexOf('--quality') + 1]
  : 'standard';
const step = { standard: 0, high: 1, ultra: 2 }[quality];
if (step === undefined) {
  console.error('Quality must be standard, high or ultra.');
  process.exit(2);
}
const out = join(root, 'web', step ? 'assets-high' : 'assets');
const agent = 'Trackbed/0.1 (open-source railway simulator; tools/fetch-assets.mjs)';

// Our name: [Poly Haven name, resolutions for standard, high, ultra].
const surfaces = {
  ballast: ['bicolour_gravel', '1k', '4k', '4k'],
  grass: ['forrest_ground_01', '1k', '4k', '4k'],
  dry: ['leafy_grass', '1k', '2k', '4k'],
  dirt: ['grass_path_3', '1k', '2k', '4k'],
  sleeper: ['weathered_brown_planks', '1k', '2k', '4k'],
  rust: ['rust_coarse_01', '1k', '2k', '4k'],
  bark: ['bark_willow_02', '1k', '2k', '4k'],
  brick: ['red_brick', '1k', '2k', '4k'],
  stone: ['stone_brick_wall_001', '1k', '2k', '4k'],
  roof: ['corrugated_iron_02', '1k', '2k', '4k'],
  boards: ['green_rough_planks', '1k', '2k', '4k'],
  asphalt: ['asphalt_02', '1k', '2k', '4k'],
};
const models = {
  tallgrass: ['grass_medium_02', '1k', '2k', '4k'],
  fern: ['fern_02', '1k', '2k', '4k'],
  shrub: ['shrub_02', '1k', '2k', '4k'],
  dandelion: ['dandelion_01', '1k', '2k', '4k'],
  rocks: ['rock_moss_set_01', '1k', '2k', '4k'],
  stump: ['tree_stump_01', '1k', '2k', '4k'],
  log: ['dead_tree_trunk_02', '1k', '2k', '4k'],
  table: ['wooden_picnic_table', '1k', '2k', '4k'],
  barrel: ['Barrel_01', '1k', '2k', '4k'],
};
// Leaf pictures from whole trees whose shapes are too heavy to draw by the hundred.
const leaves = { jacaranda: ['jacaranda_tree', '1k', '2k', '4k', 'leaves_diff', 'leaves_alpha'] };
const skies = {
  day: ['kloofendal_48d_partly_cloudy_puresky', '2k', '4k', '4k'],
  evening: ['belfast_sunset_puresky', '1k', '4k', '4k'],
  night: ['qwantani_night_puresky', '1k', '4k', '4k'],
  overcast: ['kloofendal_overcast_puresky', '1k', '4k', '4k'],
};

async function ask(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const reply = await fetch(url, { headers: { 'User-Agent': agent } });
      if (!reply.ok) {
        throw new Error(`${url}: ${reply.status}`);
      }
      return reply;
    } catch (error) {
      if (attempt === 4) {
        throw error;
      }
      await new Promise(done => setTimeout(done, 1500 * attempt));
    }
  }
}
const listings = new Map();
const listing = name =>
  listings.get(name) ??
  listings
    .set(
      name,
      ask(`https://api.polyhaven.com/files/${name}`).then(r => r.json()),
    )
    .get(name);

const record = [];
let total = 0;
async function save(entry, path, source) {
  const file = join(out, path);
  if (
    existsSync(file) &&
    createHash('md5').update(readFileSync(file)).digest('hex') === entry.md5
  ) {
    total += entry.size;
    record.push({ path, source, md5: entry.md5 });
    return;
  }
  const data = Buffer.from(await (await ask(entry.url)).arrayBuffer());
  if (data.length !== entry.size || createHash('md5').update(data).digest('hex') !== entry.md5) {
    throw new Error(`${entry.url} arrived damaged`);
  }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, data);
  total += data.length;
  record.push({ path, source, md5: entry.md5 });
}

const jobs = [];
const pick = (files, key, size) =>
  (files[key] ?? files[key[0].toUpperCase() + key.slice(1)])?.[size];
for (const [name, [id, ...sizes]] of Object.entries(surfaces)) {
  jobs.push(async () => {
    const files = await listing(id);
    await save(pick(files, 'Diffuse', sizes[step]).jpg, `surfaces/${name}.jpg`, id);
    await save(pick(files, 'nor_gl', sizes[step]).jpg, `surfaces/${name}-normal.jpg`, id);
    await save(
      pick(files, 'Rough', step ? sizes[step - 1] : '1k').jpg,
      `surfaces/${name}-rough.jpg`,
      id,
    );
  });
}
for (const [name, [id, ...sizes]] of Object.entries(models)) {
  jobs.push(async () => {
    const files = await listing(id);
    const { gltf } = files.gltf[sizes[step]];
    await save(gltf, `models/${name}/${id}.gltf`, id);
    for (const [path, entry] of Object.entries(gltf.include)) {
      await save(entry, `models/${name}/${path}`, id);
    }
    const alpha = pick(files, 'Alpha', sizes[step]);
    if (alpha) {
      await save(alpha.jpg ?? alpha.png, `models/${name}/alpha.${alpha.jpg ? 'jpg' : 'png'}`, id);
    }
  });
}
for (const [name, [id, a, b, c, ...keys]] of Object.entries(leaves)) {
  jobs.push(async () => {
    const files = await listing(id);
    for (const key of keys) {
      const entry = files[key][[a, b, c][step]];
      await save(
        entry.jpg ?? entry.png,
        `leaves/${name}-${key.split('_')[1]}.${entry.jpg ? 'jpg' : 'png'}`,
        id,
      );
    }
  });
}
for (const [name, [id, ...sizes]] of Object.entries(skies)) {
  jobs.push(async () => {
    await save((await listing(id)).hdri[sizes[step]].hdr, `skies/${name}.hdr`, id);
  });
}

if (step) {
  rmSync(join(out, 'assets.json'), { force: true });
}
console.log(`Fetching the ${quality} set from Poly Haven...`);
await Promise.all(
  Array.from({ length: 6 }, async () => {
    while (jobs.length) {
      await jobs.shift()();
    }
  }),
);
record.sort((a, b) => a.path.localeCompare(b.path));
writeFileSync(
  join(out, 'assets.json'),
  JSON.stringify(
    { quality, from: 'https://polyhaven.com', licence: 'CC0-1.0', files: record },
    null,
    1,
  ) + '\n',
);
console.log(
  `${record.length} files, ${(total / 1e6).toFixed(1)} MB, in ${step ? 'web/assets-high' : 'web/assets'}`,
);
