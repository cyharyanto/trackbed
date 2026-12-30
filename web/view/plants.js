// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The models of plants, stones and picnic tables that stand on generated land.

import { meadow, tufts } from './materials/grass-shapes.js';
import { thinned } from './materials/thinned-plant.js';

const LOW = { cutout: true, fade: 'low' };
const GRASS = { cutout: true, fade: 'grass' };
const MOST_CORNERS = 12000; // of one dandelion

export async function loadPlants(assets) {
  const [tallgrass, dandelion, fern, shrub, rocks, stump, log, table] = await Promise.all([
    assets.model('tallgrass', 'grass_medium_02', { ...GRASS, sway: 0.35, up: 0.7 }),
    assets.model('dandelion', 'dandelion_01', { ...GRASS, up: 0.6 }),
    assets.model('fern', 'fern_02', { ...LOW, sway: 0.05, up: 0.4 }),
    assets.model('shrub', 'shrub_02', { ...LOW, sway: 0.02, up: 0.25 }),
    assets.model('rocks', 'rock_moss_set_01', { fade: 'low' }),
    assets.model('stump', 'tree_stump_01', { fade: 'low' }),
    assets.model('log', 'dead_tree_trunk_02', { fade: 'low' }),
    assets.model('table', 'wooden_picnic_table'),
  ]);
  // The two finest dandelions have tens of thousands of faces each. The rest look the same from a train.
  dandelion.shapes = dandelion.shapes.filter(shape => shape.index.count < MOST_CORNERS);
  fern.far = thinned(assets, fern, 8, 'bush', 'low');
  shrub.far = thinned(assets, shrub, 16, 'bush', 'low');
  return {
    tufts: tufts(assets),
    meadow: meadow(assets, 3600),
    tallgrass,
    dandelion,
    fern,
    shrub,
    rocks,
    stump,
    log,
    table,
  };
}
