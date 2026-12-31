// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Builds a railway's ground, track and structures with the page's own code, but without a screen, so that tools can
// measure what a player would see. Plants stand as boxes of their own size. Trees have their real shapes.

import { readFileSync, readdirSync } from 'node:fs';
import { register } from 'node:module';
import { join } from 'node:path';
import { root } from './engine.mjs';

register('./scene-hooks.mjs', import.meta.url);
const painter = new Proxy(() => painter, {
  get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : painter),
  set: () => true,
  apply: () => painter,
});
globalThis.document ??= {
  createElement: () => ({ width: 0, height: 0, getContext: () => painter }),
};

export const THREE = await import('three');
export const { plantMesh } = await import('../../web/view/land/plant-mesh.js');
const [
  { Land },
  { Line },
  { LEVELS },
  { seedOf },
  { Structures },
  { placeScenery },
  { Trains },
  { moveRods },
  { sizes },
  { bedSection },
  { frameOf },
  { hideOf },
  { Site },
  { church, hall, hotel, shop },
  { car },
  { FOOT, buildAlone },
  { treeShapes },
  { join: joinShapes },
] = await Promise.all(
  [
    'land',
    'line',
    'quality',
    'random',
    'structures',
    'scenery',
    'trains',
    'vehicle/steam',
    'track/sizes',
    'track/track-bed',
    'animals',
    'animals/hide',
    'structures/site',
    'structures/town-buildings',
    'structures/ute',
    'structures/village',
    'land/tree-shapes',
    'join',
  ].map(name => import(`../../web/view/${name}.js`)),
);

/** Everything about a railway that stays the same, as engine-worker.js gives it to the page. */
export {
  LEVELS,
  Land,
  bedSection,
  frameOf,
  hideOf,
  joinShapes,
  treeShapes,
  Trains,
  moveRods,
  placeScenery,
  seedOf,
};

export async function describe(session, scenery) {
  const railway = await session.json('Railway');
  railway.track = [];
  railway.trackIndex = {};
  for (let i = 0; i < railway.trackParts; i++) {
    const points = await session.call('TrackPart', i);
    if (points.length) {
      railway.trackIndex[i] = railway.track.length;
      railway.track.push(points);
    }
  }
  railway.scenery = scenery;
  return railway;
}

function plant(folder) {
  const path = join(root, 'web', 'assets', 'models', folder);
  const gltf = JSON.parse(
    readFileSync(
      join(
        path,
        readdirSync(path).find(name => name.endsWith('.gltf')),
      ),
      'utf8',
    ),
  );
  const shapes = [];
  for (const mesh of gltf.meshes) {
    for (const part of mesh.primitives) {
      const { min, max } = gltf.accessors[part.attributes.POSITION];
      const w = max[0] - min[0];
      const h = max[1] - min[1];
      const l = max[2] - min[2];
      shapes.push(new THREE.BoxGeometry(w, h, l).translate(0, h / 2 + Math.min(0, min[1]), 0));
    }
  }
  return { shapes, material: new THREE.MeshStandardMaterial() };
}

/** Materials without pictures, made when they are asked for by name. */
const plainMaterials = () =>
  new Proxy(
    {},
    {
      get: (known, name) =>
        (known[name] ??= new THREE.MeshStandardMaterial({ name: String(name) })),
    },
  );

export { FOOT };

/** Some houses of each kind in the villages of a railway, each on its own, to look for parts in the air. */
export function sampleHouses({ villages, climate }) {
  const kinds = new Map();
  for (const house of villages) {
    const list = kinds.get(house.kind) ?? kinds.set(house.kind, []).get(house.kind);
    if (list.length < 12) {
      list.push(house);
    }
  }
  return [...kinds.values()].flat().map(house => buildAlone(house, climate.village));
}

/** Each building of a town on its own, on even ground, to look for parts in the air. */
export function buildTownThings(change) {
  const land = { small: false, height: () => 0, keepClear: [] };
  const paints = new Proxy(plainMaterials(), {});
  const place = { x: 0, z: 0, heading: 0, floor: 0 };
  const makers = [
    site => hotel(site, place, paints),
    site => hall(site, place, paints),
    site => church(site, place, paints),
    ...[0, 1, 2, 3].map(
      i => site => shop(site, { ...place, wide: 7, deep: 14, high: 4.2, isCorner: !i }, paints, i),
    ),
    site => car(site, [0, 0], 0, paints.wall),
  ];
  return makers.map(make => {
    const scene = new THREE.Scene();
    make(new Site(scene, plainMaterials(), {}, land, { small: false }, false));
    const [thing] = scene.children;
    change?.(thing);
    return thing;
  });
}

/** Only the farms, on land of one's own making, to try a check on. */
export function buildFarms(land, railway) {
  const scene = new THREE.Scene();
  scene.userData.things = [];
  const farm = Object.create(Structures.prototype);
  farm.site = new Site(scene, plainMaterials(), {}, land, { small: false }, false);
  farm.farm(railway, land);
  return { scene, land, animals: farm.animals, farmland: farm.farmland };
}

export function buildScene(railway, level = 'high') {
  const scene = new THREE.Scene();
  scene.userData.things = []; // what is drawn together, each thing on its own
  const quality = LEVELS[level];
  const scenery = placeScenery(railway);
  const materials = plainMaterials();
  const plants = Object.fromEntries(
    ['tallgrass', 'dandelion', 'fern', 'shrub', 'rocks', 'stump', 'log', 'table', 'barrel'].map(
      name => [name, plant(name)],
    ),
  );
  const land = new Land(scene, materials, plants, railway, scenery, seedOf(railway.name), quality);
  const line = new Line(scene, materials, railway, land, quality);
  const structures = new Structures(
    scene,
    materials,
    plants,
    railway,
    scenery,
    land,
    sizes(railway),
    false,
  );
  return { scene, land, line, structures, size: sizes(railway) };
}

/** Runs a generator to its end. */
export function finish(steps) {
  for (;;) {
    const { value, done } = steps.next();
    if (done) {
      return value;
    }
  }
}
