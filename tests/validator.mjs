// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Proves that every check of tools/validate.mjs can fail. Each example is a sound railway with one thing broken on
// purpose. The check must name that fault at its place, and must be silent on the sound railway.
//
//   node tests/validator.mjs [words in an example's name]

import { dammed, isInDam } from '../web/view/land/dams.js';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  SpaceCheck,
  bedSpace,
  checkBed,
  checkBuildings,
  checkHouses,
  checkPlotsBesideTrack,
  checkTerraces,
  checkTownBuildings,
  checkVillages,
  checkTownPlan,
  checkDams,
  checkCredit,
  checkCrossings,
  checkFooting,
  checkGround,
  checkHerds,
  checkHides,
  checkSlopes,
  checkStanding,
  checkTrack,
  checkTrees,
  checkWatching,
  creditRailway,
  measureTrack,
  trainSpace,
} from '../tools/lib/checks.mjs';
import { EngineSession, root, together } from '../tools/lib/engine.mjs';
import {
  THREE,
  bedSection,
  buildFarms,
  FOOT,
  buildTownThings,
  sampleHouses,
  buildScene,
  describe,
  finish,
  joinShapes,
  treeShapes,
} from '../tools/lib/scene.mjs';
import { buildVehicles, checkVehicle } from '../tools/lib/vehicles.mjs';
import { levelPlaces, placeScenery } from '../web/view/scenery.js';
import { validate } from '../tools/validate.mjs';
import { inFull } from '../web/likes.js';
import { borrowedPeople, faults as climateFaults } from '../web/view/land/climate.js';
import { Cover } from '../web/view/land/cover.js';
import { Terraces } from '../web/view/land/rice-fields.js';
import { townSites } from '../web/view/land/towns.js';
import { villageHouses } from '../web/view/land/villages.js';

const wanted = process.argv[2] ?? '';
const route = 'PossumPark';
const content = join(root, 'content');
const results = [];
const began = Date.now();
const scenery = JSON.parse(
  readFileSync(join(content, 'ROUTES', route, 'trackbed-scenery.json'), 'utf8'),
);
const session = await new EngineSession(content).start({
  route,
  path: 'outbound',
  consist: 'ride-on-steam',
});
const railway = await describe(session, scenery);
const joints = await session.call('Joints');
const roster = await session.roster();
await session.close();
const space = trainSpace(railway.gauge, roster);
const copy = () => structuredClone(railway);
const tracks = measureTrack(railway, 0.25);

/** Runs a check on the sound railway and on a broken one. */
function example(name, check, sound, broken, place) {
  if (!name.includes(wanted)) {
    return;
  }
  const before = sound();
  const after = broken();
  const hit = after.filter(
    f => f.check === check && (!place || Math.hypot(f.x - place[0], f.z - place[1]) < 4),
  );
  results.push([
    name,
    before.length
      ? `the sound railway has ${before.length} faults: ${before[0].text}`
      : hit.length
        ? ''
        : `not found. It said: ${after[0]?.text ?? 'nothing'}`,
    hit[0]?.text,
  ]);
}

// --- track ---
const long = railway.track.reduce(
  (best, points, i) => (points.length > railway.track[best].length ? i : best),
  0,
);
const middle = Math.floor(railway.track[long].length / 6) * 3;
const at = railway.track[long].slice(middle, middle + 3);
const sound = () => checkTrack(railway, joints, space);
example(
  'a joint with a gap',
  'broken track',
  sound,
  () => {
    const j = [...joints];
    j[7 * 9 + 5] = 0.04;
    return checkTrack(railway, j, space);
  },
  [joints[7 * 9 + 2], joints[7 * 9 + 4]],
);
example(
  'a joint that turns',
  'broken track',
  sound,
  () => {
    const j = [...joints];
    j[7 * 9 + 6] = 0.03;
    return checkTrack(railway, j, space);
  },
  [joints[7 * 9 + 2], joints[7 * 9 + 4]],
);
example('a step in the slope', 'broken track', sound, () => {
  const r = copy();
  for (let i = middle; i < r.track[long].length; i += 3) {
    r.track[long][i + 1] += (i - middle) * 0.02;
  }
  return checkTrack(r, joints, space);
});
example('a curve that is too tight', 'broken track', sound, () => {
  const r = copy();
  const arc = [];
  for (let i = 0; i < 40; i++) {
    arc.push(at[0] + 6 * Math.sin(i / 20), at[1], at[2] - 6 * (1 - Math.cos(i / 20)));
  }
  r.track[long] = arc;
  return checkTrack(r, joints, space);
});
example(
  'a branch that leaves its switch at an angle',
  'broken track',
  sound,
  () => {
    const r = copy();
    const { part, end } = r.switches[0].branches[0];
    const p = r.track[r.trackIndex[part]];
    const n = p.length;
    const k = end === 'start' ? 0 : n - 3;
    const m = end === 'start' ? 3 : n - 6;
    p[m] += (p[m + 2] - p[k + 2]) * 0.4;
    return checkTrack(r, joints, space);
  },
  [railway.switches[0].at[0], railway.switches[0].at[2]],
);
example(
  'a slope that no train could climb',
  'broken track',
  () => checkSlopes(tracks, { train: roster }),
  () => {
    const r = copy();
    r.track[long] = r.track[long].map((v, i) => (i % 3 === 1 ? at[1] + i * 0.2 : v));
    return checkSlopes(measureTrack(r, 0.25), { train: roster });
  },
);
example('a switch without a clearance distance', 'loading', sound, () => {
  const r = copy();
  r.switches[1].clearance = 0;
  return checkTrack(r, joints, space);
});

// --- trees ---
const wood = change => {
  const [kind, tree] = Object.entries(
    JSON.parse(readFileSync(join(root, 'template', 'climates', 'dry-gum-country.json'), 'utf8'))
      .trees,
  )[1];
  const [{ shape }] = treeShapes({}, { [kind]: tree })[kind];
  return checkTrees({ [kind]: [{ shape: change ? change(shape.clone()) : shape }] });
};
example(
  'a tree with a loose branch',
  'loose part',
  () => wood(),
  () =>
    wood(shape =>
      joinShapes([shape, new THREE.CylinderGeometry(0.1, 0.1, 2, 6).translate(6, 3, 0)]),
    ),
);

// --- farms ---
const country = JSON.parse(
  readFileSync(join(root, 'template', 'climates', 'dry-gum-country.json'), 'utf8'),
);
const withFarms = change => {
  const flat = {
    small: false,
    seed: 7,
    drop: 0.4,
    far: Array.from({ length: 9 }, (_, i) => [0, 0, i * 160]),
    level: [],
    features: [],
    keepClear: [],
    dams: [],
    homes: [],
    towns: [],
    fine: [],
    climate: country,
    natural: () => 0,
    height: (x, z) => flat.dams.reduce((ground, dam) => dammed(dam, x, z, ground), 0),
    isWet: (x, z) => flat.dams.some(dam => isInDam(dam, x, z)),
    isClear: () => true,
    nearest: x => ({ distance: Math.abs(x), height: 0, kind: 0 }),
  };
  const line = Array.from({ length: 641 }, (_, i) => [0, 0, i * 2]).flat();
  const built = buildFarms(flat, { track: [line] });
  change?.(built, flat);
  return built;
};
example(
  'a farm building with a part in the air',
  'loose part',
  () => checkBuildings(withFarms().scene),
  () =>
    checkBuildings(
      withFarms(({ scene }) => {
        const house = scene.userData.things.find(({ name }) => name === 'a farmhouse');
        house.add(new THREE.Mesh(new THREE.BoxGeometry(1, 0.1, 1).translate(0, 9, 0)));
      }).scene,
    ),
);
const bred = change => {
  const cow = { ...country.animals['black cattle'], ...change };
  return checkHides({ animals: { cow } });
};
example(
  'an animal that cannot reach the grass',
  'an animal',
  () => bred({}),
  () => bred({ neck: 0.2 }),
);
example(
  'an animal in pieces',
  'an animal',
  () => bred({}),
  () => bred({ bone: 0.004 }),
);
example(
  'a herd without a fence to the track',
  'an animal',
  () => {
    const { land, animals } = withFarms();
    return checkHerds(land, animals);
  },
  () => {
    const { land, animals } = withFarms(({ animals: { kinds } }) =>
      kinds.forEach(({ herds }) =>
        herds.forEach(herd =>
          herd.animals.forEach(animal => {
            animal.x = 5;
          }),
        ),
      ),
    );
    return checkHerds(land, animals);
  },
);

const people = own =>
  borrowedPeople(own, inFull(own, { 'dry-gum-country': country }, 'climate')).map(text => ({
    check: 'farms',
    text,
  }));
const like = own => ({ like: 'dry-gum-country', ...own });
example(
  'farms taken over from another country',
  'farms',
  () => people(like({ farms: null, animals: null })),
  () => people(like({})),
);
const words = change => {
  const landscape = structuredClone(country);
  change?.(landscape);
  return climateFaults(landscape).map(text => ({ check: 'landscape', text }));
};
example(
  'farms without any animals described',
  'landscape',
  () => words(),
  () =>
    words(landscape => {
      landscape.animals = null;
    }),
);
example(
  'farms whose herds are null',
  'landscape',
  () => words(),
  () =>
    words(landscape => {
      landscape.farms.herds = null;
    }),
);
example(
  'streets without a margin',
  'landscape',
  () => words(),
  () =>
    words(landscape => {
      delete landscape.growth.find(({ rule }) => rule === 'streets').margin;
    }),
);
example(
  'a building of a town with a part in the air',
  'loose part',
  () => checkTownBuildings(buildTownThings()),
  () =>
    checkTownBuildings(
      buildTownThings(thing =>
        thing.add(new THREE.Mesh(new THREE.BoxGeometry().translate(0, 40, 0))),
      ),
    ),
);
const planned = change => {
  const platform = { station: 'A', side: 'left', from: [0, 0, -60], to: [0, 0, 60] };
  const towns = townSites({ seed: 7 }, { platforms: [platform] }, { at: ['A'], along: 0 });
  change?.(towns[0]);
  return checkTownPlan(towns);
};
example(
  'a house on a street',
  'a town',
  () => planned(),
  () =>
    planned(({ homes }) => {
      homes[0].v = 130;
    }),
);
const damsAfter = change => {
  const { land, farmland } = withFarms(change);
  return checkDams(land, farmland);
};
example(
  'a dam that runs over its bank',
  'a dam',
  () => damsAfter(),
  () =>
    damsAfter(({ farmland }) => {
      farmland.dams[0] = { ...farmland.dams[0], level: farmland.dams[0].level + 1.5 };
    }),
);
example(
  'a shed in a dam',
  'a dam',
  () => damsAfter(),
  () =>
    damsAfter(({ farmland: { dams, sheds } }) => {
      sheds.push({ x: dams[0].x, z: dams[0].z });
    }),
);

// --- the villages and fields of a real place ---
const tropics = inFull(
  JSON.parse(readFileSync(join(root, 'template', 'climates', 'wet-tropics.json'), 'utf8')),
  { 'dry-gum-country': country },
  'climate',
);
const hillside = (Kind = Terraces) => {
  const land = {
    seed: 7,
    far: Array.from({ length: 9 }, (_, i) => [0, 0, i * 160]),
    level: [],
    climate: tropics,
    cover: new Cover({ x: -600, z: -300, step: 60, columns: 30, rows: 40 }, 'f1200'),
    worked: x => x * 0.03,
    height: (x, z) => land.terraces?.shape(x, z, land.worked(x)) ?? land.worked(x),
    isWet: () => false,
    isClear: () => true,
    nearest: x => ({ distance: Math.abs(x), height: 0, kind: 0 }),
  };
  land.terraces = new Kind(tropics.rice).lay({ ...land, terraces: null, height: land.worked }, []);
  return land;
};
example(
  'a rice field on sloping ground',
  'a rice field',
  () => checkTerraces(hillside(), [...hillside().terraces.plots.values()]),
  () => {
    const land = hillside();
    const plots = [...land.terraces.plots.values()];
    land.terraces = null;
    return checkTerraces(land, plots);
  },
);
// The line of this hillside runs along x = 0.
{
  const alongLine = [{ points: Array.from({ length: 1400 }, (_, i) => ({ x: 0, z: i })) }];
  class OnlyCorners extends Terraces {
    nearsOf(land, i, j) {
      return [0, 1].flatMap(a => [0, 1].map(b => land.nearest(...this.place(i + a, j + b))));
    }
  }
  const laidBy = Kind =>
    checkPlotsBesideTrack(alongLine, [...hillside(Kind).terraces.plots.values()]);
  example(
    'a track that passes between the corners of a rice field',
    'a rice field',
    () => laidBy(Terraces),
    () => laidBy(OnlyCorners),
  );
}
const settled = change => {
  const land = hillside();
  const houses = [
    { x: 40, z: 100, heading: 0.3, long: 11, deep: 8 },
    { x: 60, z: 180, heading: 1, long: 16, deep: 15 },
    { x: 48, z: 260, heading: 2, long: 6, deep: 4 },
  ];
  const roads = [
    {
      kind: 'main',
      points: [
        [25, 0],
        [25, 400],
      ],
    },
  ];
  land.villages = villageHouses(land, { houses, roads }).map(house => ({
    ...house,
    floor: land.height(house.x, house.z) + 0.4,
  }));
  change?.(land.villages);
  return land;
};
example(
  'a house on the railway',
  'a village',
  () => checkVillages(settled(), settled().villages, FOOT),
  () => {
    const land = settled(([house]) => {
      house.x = 3;
    });
    return checkVillages(land, land.villages, FOOT);
  },
);
example(
  'two houses in each other',
  'a village',
  () => checkVillages(settled(), settled().villages, FOOT),
  () => {
    const land = settled(([house, other]) => {
      house.x = other.x + 2;
      house.z = other.z + 2;
    });
    return checkVillages(land, land.villages, FOOT);
  },
);
example(
  'a house that hangs over a slope',
  'a village',
  () => checkVillages(settled(), settled().villages, FOOT),
  () => {
    const land = settled(([house]) => {
      house.floor += 3;
    });
    return checkVillages(land, land.villages, FOOT);
  },
);
example(
  'a village house with a part in the air',
  'loose part',
  () => checkHouses(sampleHouses(settled())),
  () => {
    const things = sampleHouses(settled());
    things[0].add(new THREE.Mesh(new THREE.BoxGeometry().translate(0, 40, 0)));
    return checkHouses(things);
  },
);

// --- vehicles ---
{
  const car = (change = () => {}) => {
    const { seen } = buildVehicles([roster], railway.gauge);
    const v = seen.get('tb_ridecar');
    change(v);
    return checkVehicle(v.group, 'tb_ridecar', v.width, v.wheelRadius);
  };
  const whole = () => car();
  example('a body that floats over its wheels', 'loose part', whole, () =>
    car(v => {
      v.body.position.y += 0.03;
    }),
  );
  example('a part that touches nothing', 'loose part', whole, () =>
    car(v => {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.02));
      box.position.set(0, 1.3, 0); // over the heads of the riders: a part inside a rider would be held by them
      v.body.add(box);
    }),
  );
  example('a vehicle that stands above the rails', 'loose part', whole, () =>
    car(v => {
      for (const part of v.group.children) {
        part.position.y += 0.02;
      }
    }),
  );
}

// --- track over track ---
const crossings = r => checkCrossings(r, measureTrack(r, 0.25), space);
const across = (height, apart = 0) => {
  const r = copy();
  const line = [];
  for (let i = -20; i <= 20; i++) {
    line.push(at[0] + (apart ? apart : i * 0.5), at[1] + height, at[2] + i * 0.5);
  }
  r.trackIndex[999] = r.track.length;
  r.track.push(line);
  return r;
};
example(
  'one track across another',
  'track over track',
  () => crossings(railway),
  () => crossings(across(0)),
  [at[0], at[2]],
);
example(
  'a bridge that is too low',
  'track over track',
  () => crossings(across(2.2)),
  () => crossings(across(1.2)),
  [at[0], at[2]],
);
example(
  'a clearance distance that is too short',
  'track over track',
  () => crossings(railway),
  () => {
    const r = copy();
    for (const s of r.switches) {
      s.clearance = 3;
    }
    return crossings(r);
  },
);

// --- the space of a train, and the ground ---
const built = buildScene(railway);
const { land, structures } = built;
const squares = [];
const cx = Math.floor(at[0] / land.square);
const cz = Math.floor(at[2] / land.square);
for (let i = -1; i <= 1; i++) {
  for (let j = -1; j <= 1; j++) {
    squares.push({
      cx: cx + i,
      cz: cz + j,
      shape: finish(land.grower.ground.shape(cx + i, cz + j)),
    });
  }
}
const nearest = (x, z) => land.nearest(x, z).distance;
const put = things => {
  const check = new SpaceCheck(tracks, space, railway.railTop, 0.25);
  for (const [name, mesh] of things) {
    check.mesh(name, mesh, THREE, nearest);
  }
  return check.faults();
};
const box = (w, h, l, x, y, z) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, l));
  mesh.position.set(x, y, z);
  return mesh;
};
const p = tracks[long].points.find(q => Math.hypot(q.x - at[0], q.z - at[2]) < 0.3);
const side = d => [p.x + Math.cos(p.heading) * d, p.z + Math.sin(p.heading) * d];
const ground = squares.find(s => s.cx === cx && s.cz === cz);
for (const [what, size, height] of [
  ['a platform', [0.3, 0.3, 0.3], 0.5],
  ['a signal', [0.08, 1.4, 0.08], 0.9],
  ['a building', [1, 2, 1], 1.2],
  ['a branch overhead', [0.05, 0.05, 3], 1.6],
]) {
  const stand = d => () => {
    const [x, z] = side(d);
    return put([[what, box(...size, x, p.y + height, z)]]);
  };
  example(`${what} beside the track`, 'inside the train space', stand(2.2), stand(0.3), [p.x, p.z]);
}
const stop = where => () => {
  const check = new SpaceCheck(tracks, space, railway.railTop, 0.25);
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.3, 0.1));
  beam.position.set(where.x, where.y + 0.5, where.z);
  check.mesh(
    'a buffer stop',
    beam,
    THREE,
    nearest,
    check.closedBy({ x: where.x, z: where.z, long: 0.5 }),
  );
  return check.faults();
};
{
  const all = tracks.flatMap(t => [t.points[0], t.points.at(-1)]);
  const end = all.find(e => !all.some(o => o !== e && Math.hypot(o.x - e.x, o.z - e.z) < 0.3));
  example(
    'a buffer stop that is not at the end of a track',
    'inside the train space',
    stop(end),
    stop(p),
    [p.x, p.z],
  );
}
example(
  'a tree on the track',
  'inside the train space',
  () => [],
  () => {
    const { shapes, material } = land.plants.shrub;
    const mesh = new THREE.InstancedMesh(shapes[0], material, 1);
    mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z));
    return put([['a tree', mesh]]);
  },
  [p.x, p.z],
);
example(
  'ground that rises into the track',
  'inside the train space',
  () => [],
  () => {
    const { position } = ground.shape;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        position.map((v, i) =>
          i % 3 === 1
            ? v + Math.max(0, 1.2 - Math.hypot(position[i - 1] - p.x, position[i + 1] - p.z) * 0.3)
            : v,
        ),
        3,
      ),
    );
    geometry.setIndex(ground.shape.index);
    return put([['the ground', new THREE.Mesh(geometry)]]);
  },
  [p.x, p.z],
);
const swap = change =>
  squares.map(s => (s === ground ? { ...s, shape: { ...s.shape, ...change(s.shape) } } : s));
const section = bedSection(built.size);
const raised = up =>
  swap(({ position }) => ({ position: position.map((v, k) => (k % 3 === 1 ? v + up : v)) }));
const checkedBed = list => () => checkBed(land, tracks, list, section);
example('ground over the ballast', 'the ballast', checkedBed(squares), checkedBed(raised(0.12)));
example('ballast in the air', 'the ballast', checkedBed(squares), checkedBed(raised(-0.3)));
const lying = d => () => {
  const check = bedSpace(tracks, section, railway.railTop, 0.25);
  const [x, z] = side(d);
  check.mesh(
    'a bank of earth',
    box(0.3, 0.05, 0.3, x, p.y + section.bed + 0.02, z),
    THREE,
    nearest,
  );
  return check.faults();
};
example('a low bank on the ballast', 'the ballast', lying(1.2), lying(0.1), [p.x, p.z]);
const middleOf = (shape, n) =>
  [0, 2].map(c =>
    [0, 1, 2].reduce((sum, k) => sum + shape.position[shape.index[n + k] * 3 + c] / 3, 0),
  );
const missing = Math.floor(ground.shape.index.length / 6) * 3;
example(
  'ground with one triangle missing',
  'gap in the ground',
  () => checkGround(land, squares),
  () =>
    checkGround(
      land,
      swap(({ index }) => ({ index: index.filter((_, i) => i < missing || i >= missing + 3) })),
    ),
  middleOf(ground.shape, missing),
);
example(
  'neighbouring squares of different detail',
  'gap in the ground',
  () => checkGround(land, squares),
  () => {
    const last = Math.max(
      ...Array.from(
        { length: ground.shape.position.length / 3 },
        (_, i) => ground.shape.position[i * 3],
      ),
    );
    const i = Array.from({ length: ground.shape.position.length / 3 }, (_, k) => k).filter(
      k => ground.shape.position[k * 3] === last,
    )[9];
    return checkGround(
      land,
      swap(({ position }) => ({
        position: position.map((v, k) => (k === i * 3 + 1 ? v + 0.05 : v)),
      })),
    );
  },
);
example(
  'a triangle that faces away',
  'gap in the ground',
  () => checkGround(land, squares),
  () =>
    checkGround(
      land,
      swap(({ index }) => ({
        index: index.map((v, i) =>
          i === missing + 1 ? index[missing + 2] : i === missing + 2 ? index[missing + 1] : v,
        ),
      })),
    ),
);
const around = ({ x, z }) => {
  const list = [];
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      const cx = Math.floor(x / land.square) + i;
      const cz = Math.floor(z / land.square) + j;
      list.push({ cx, cz, shape: finish(land.grower.ground.shape(cx, cz)) });
    }
  }
  return list;
};
const portal = land.portals[0];
const hill = around(portal);
example(
  'sky between a tunnel front and its hill',
  'gap in the ground',
  () => checkGround(land, hill),
  () => {
    portal.high -= 0.5;
    try {
      return checkGround(land, hill);
    } finally {
      portal.high += 0.5;
    }
  },
  [portal.x, portal.z],
);
const places = levelPlaces(railway, placeScenery(railway));
const station = [places[0]];
example(
  'a station on uneven ground',
  'uneven footing',
  () => checkFooting(land, station, around(places[0])),
  () => {
    const level = land.level;
    land.level = [];
    try {
      return checkFooting(land, station, around(places[0]));
    } finally {
      land.level = level;
    }
  },
);
example(
  'a shed that floats',
  'uneven footing',
  () => checkStanding(land, structures.stands),
  () =>
    checkStanding(
      land,
      structures.stands.map(s => ({ ...s, y: s.y + 1.4 })),
    ),
);

// --- people ---
example(
  'people who stand with their back to the train',
  'people who look away',
  () => checkWatching(structures.watchers),
  () => checkWatching(structures.watchers.map(one => ({ ...one, turn: -one.turn }))),
);

// --- credit ---
example(
  'a railway that is not credited',
  'credit',
  () => creditRailway(content, railway.name, scenery),
  () => creditRailway(content, 'Nowhere Line', scenery),
);
example(
  'map data that is not credited',
  'credit',
  () => creditRailway(content, railway.name, scenery),
  () =>
    creditRailway(content, railway.name, {
      credits: [{ name: 'Unnamed Survey', licence: 'CC BY 4.0' }],
    }),
);
const temporary = mkdtempSync(join(tmpdir(), 'trackbed-'));
try {
  example(
    'a picture without an author',
    'credit',
    () => checkCredit(root),
    () => {
      const folder = join(temporary, 'credit');
      mkdirSync(join(folder, 'web', 'assets'), { recursive: true });
      mkdirSync(join(folder, 'src'));
      cpSync(join(root, 'CREDITS.md'), join(folder, 'CREDITS.md'));
      writeFileSync(
        join(folder, 'web', 'assets', 'assets.json'),
        JSON.stringify({ licence: 'CC0', files: [] }),
      );
      writeFileSync(join(folder, 'web', 'assets', 'stranger.jpg'), 'x');
      return checkCredit(folder);
    },
  );

  // --- whole railways, opened and driven by the engine ---
  const line = join('ROUTES', route);
  const loading = (name, change, text, run = 'outbound') => [name, change, text, run];
  const edit = (folder, file, change) => {
    const path = join(folder, file);
    const before = readFileSync(path, 'utf16le');
    const after = change(before);
    if (after === before) {
      throw new Error(`${file} did not change`);
    }
    writeFileSync(path, after, 'utf16le');
  };
  const wholes = [
    loading(
      'a file that is missing',
      f => rmSync(join(f, 'TRAINS', 'TRAINSET', 'TB_MINIATURE', 'tb_ridecar.wag')),
      /tb_ridecar/i,
    ),
    loading(
      'a path that does not join up',
      f =>
        edit(f, join(line, 'PATHS', 'outbound.pat'), s =>
          s.replace(/(TrackPDP \( \S+ \S+ )\S+( \S+ )\S+( 2 0 \)[\s\S]*)$/, '$1900$2900$3'),
        ),
      /outbound|Main line out/i,
    ),
    loading(
      'a train that cannot move',
      f =>
        edit(f, join('TRAINS', 'TRAINSET', 'TB_MINIATURE', 'tb_minidiesel.eng'), s =>
          s.replace(/MaxForce \( \S+ \)/, 'MaxForce ( 1N )'),
        ),
      /move|climbs|stops/i,
    ),
    loading(
      'a signal that never clears',
      f =>
        edit(f, join(line, 'sigscr.dat'), s =>
          s.replace(/SIGASP_APPROACH_1|SIGASP_CLEAR_2/g, 'SIGASP_STOP'),
        ),
      /never clears|red/i,
    ),
  ].filter(([name]) => name.includes(wanted));
  // The other way round: a check that stops, or finds faults where there are none, must show here.
  const whole = 'an unbroken railway';
  if (whole.includes(wanted)) {
    const [{ faults }] = await validate({ content, routes: [route], drives: false });
    results.push([whole, faults[0]?.text ?? '', 'no fault is found']);
  }
  await together(
    wholes.map(([name, change, text, run], i) => async () => {
      const folder = join(temporary, String(i));
      cpSync(content, folder, { recursive: true });
      try {
        change(folder);
        const [{ faults }] = await validate({
          content: folder,
          routes: [route],
          only: (r, consist) => r.path === run && !r.activity && consist === 'ride-on-train',
        });
        const hit = faults.find(f => text.test(f.text));
        results.push([
          name,
          hit ? '' : `not found. It said: ${faults[0]?.text ?? 'nothing'}`,
          hit?.text,
        ]);
      } catch (error) {
        results.push([name, error.message.split('\n')[0]]);
      }
    }),
    2,
  );
} finally {
  rmSync(temporary, { recursive: true, force: true });
}

for (const [name, fault, text] of results) {
  console.log(`${fault ? 'FAIL' : 'ok  '} ${name}: ${fault || text}`);
}
const failed = results.filter(([, fault]) => fault).length;
console.log(
  `${results.length - failed} of ${results.length} examples in ${((Date.now() - began) / 1000).toFixed(0)} s`,
);
process.exit(failed ? 1 : 0);
