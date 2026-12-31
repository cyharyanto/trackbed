#!/usr/bin/env node
// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Says whether railways are valid, and names each fault with its place. Exits with 1 when there is any.
//
//   node tools/validate.mjs [route ...]            the railways in content/index.json, or only these
//        --content <folder>    another content folder
//        --no-drives           skip driving, which takes most of the time
//        --json                faults as JSON
//
// It opens each railway with the built engine in dist/engine, and builds its scenery with the page's own code. It needs
// only Node.js. What it rejects is explained in tools/lib/checks/.

import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import {
  SpaceCheck,
  bedSpace,
  belongsOnBed,
  checkBed,
  checkCredit,
  checkCrossings,
  checkFooting,
  checkGround,
  checkSlopes,
  checkStanding,
  checkTrack,
  checkTrees,
  checkBuildings,
  checkTownPlan,
  checkHouses,
  checkPlotsBesideTrack,
  checkTerraces,
  checkVillages,
  checkDams,
  checkHerds,
  checkHides,
  checkWatching,
  creditRailway,
  measureTrack,
  trainSpace,
} from './lib/checks.mjs';
import { levelPlaces, placeScenery } from '../web/view/scenery.js';
import { EngineSession, named, root, together } from './lib/engine.mjs';

const CARE = 5; // jobs at a time

/** Opens one run as a player would, and drives it to the end by the signals. */
async function driveRun(content, route, run, consist, train) {
  const session = new EngineSession(content);
  const label = `${run.name}, ${train}`;
  const faults = [];
  const fault = (text, at) => faults.push({ check: 'loading', text: `${label}: ${text}`, ...at });
  try {
    await session.start({
      route,
      path: run.path,
      consist: consist ?? '',
      activity: run.activity,
      timetable: run.timetable,
      timetableTrain: run.timetableTrain,
    });
    const seconds = 2400;
    const { notes, fields, vehicleFields } = await session.call('drive', {
      seconds,
      keep: 2,
      obey: true,
      stopWhen: 'stopped',
    });
    const first = named(notes[0].state, fields, vehicleFields);
    const last = named(notes.at(-1).state, fields, vehicleFields);
    const next = await session.json('NextStation');
    const place = { x: last.vehicles[0].x, z: last.vehicles[0].z };
    const states = notes.map(n => named(n.state, fields, vehicleFields));
    if (
      Math.hypot(
        last.vehicles[0].x - first.vehicles[0].x,
        last.vehicles[0].z - first.vehicles[0].z,
      ) < last.vehicles.length
    ) {
      fault('the train does not move', place);
    } else if (next) {
      fault(
        last.signalAspect >= 0 && last.signalAspect <= 1
          ? `a signal never clears, ${next.distance.toFixed(0)} m before ${next.station}`
          : `the train stops ${next.distance.toFixed(0)} m before ${next.station}`,
        place,
      );
    }
    let wait = 0;
    let waited = 0;
    states.forEach((s, i) => {
      waited =
        i && s.signalAspect >= 0 && s.signalAspect <= 1 && Math.abs(s.speed) < 0.05
          ? waited + notes[i].time - notes[i - 1].time
          : 0;
      wait = Math.max(wait, waited);
    });
    if (wait > 600) {
      fault(`the train waits ${Math.round(wait)} s at red`, place);
    }
    return {
      faults,
      roster: await session.roster(),
      missing: await session.call('MissingFiles'),
      log: await session.call('Log'),
    };
  } catch (error) {
    return {
      faults: [{ check: 'loading', text: `${label}: ${error.message.split('\n')[0]}` }],
      roster: [],
      missing: '',
      log: '',
    };
  } finally {
    await session.close();
  }
}

/** Everything that can be measured without driving. */
// eslint-disable-next-line max-lines-per-function -- TODO: It opens a railway and calls every check in turn. Make the checks a list, each with a name and a function.
async function measure({ content, route, name, trains }) {
  const { FOOT, plantMesh, THREE, bedSection, buildScene, describe, finish, sampleHouses } =
    await import('./lib/scene.mjs');
  const { checkVehicles } = await import('./lib/vehicles.mjs');
  const sceneryFile = join(content, 'ROUTES', route, 'trackbed-scenery.json');
  const scenery = existsSync(sceneryFile) ? JSON.parse(readFileSync(sceneryFile, 'utf8')) : null;
  const faults = [];
  const rosters = {};
  const path = 'outbound';
  const paths =
    JSON.parse(readFileSync(join(content, 'index.json'), 'utf8')).railways.find(
      r => r.route === route,
    ).runs[0].path ?? path;
  let railway;
  let joints;
  await together(
    trains.map(([consist, train], i) => async () => {
      const session = await new EngineSession(content).start({ route, path: paths, consist });
      try {
        rosters[train] = await session.roster();
        if (!i) {
          railway = await describe(session, scenery);
          joints = await session.call('Joints');
        }
      } finally {
        await session.close();
      }
    }),
    2,
  );
  const small = railway.gauge < 0.7;
  const every = small ? 0.25 : 1;
  const space = trainSpace(railway.gauge, Object.values(rosters).flat());
  const tracks = measureTrack(railway, every);
  faults.push(
    ...creditRailway(content, name, scenery),
    ...checkTrack(railway, joints, space),
    ...checkSlopes(tracks, rosters),
    ...checkVehicles(Object.values(rosters), railway.gauge),
    ...checkCrossings(railway, tracks, space),
  );

  const { scene, land, structures, size } = buildScene(railway);
  const wanted = new Map();
  const squares = [];
  const obstacles = new SpaceCheck(tracks, space, railway.railTop, every);
  const section = bedSection(size);
  const bed = bedSpace(tracks, section, railway.railTop, every);
  const distance = (x, z) => land.nearest(x, z).distance;
  for (const { points } of tracks) {
    for (const p of points) {
      for (let i = -1; i <= 1; i++) {
        for (let j = -1; j <= 1; j++) {
          const cx = Math.floor(p.x / land.square) + i;
          const cz = Math.floor(p.z / land.square) + j;
          wanted.set(`${cx},${cz}`, [cx, cz]);
        }
      }
    }
  }
  const group = [...scene.children];
  let triangles = 0;
  for (const thing of group) {
    const what = thing.name || (thing === land.hills.mesh ? null : '');
    if (!what || ['stream'].includes(what)) {
      continue;
    }
    const closed = thing.userData.closes ? obstacles.closedBy(thing.userData.closes) : null;
    thing.traverse(mesh => {
      if (mesh.isMesh) {
        obstacles.mesh(`a ${what}`, mesh, THREE, distance, closed);
        if (!belongsOnBed(what)) {
          bed.mesh(`a ${what}`, mesh, THREE, distance);
        }
      }
    });
  }
  for (const [cx, cz] of wanted.values()) {
    const shape = finish(land.grower.ground.shape(cx, cz));
    const { position: p, index } = shape;
    squares.push({ cx, cz, shape });
    triangles += index.length / 3;
    if (!land.grower.ground.busy(cx, cz)) {
      continue;
    }
    const t = new Float64Array(9);
    const reach = space.half + 3;
    const close = new Uint8Array(p.length / 3);
    for (let i = 0; i < close.length; i++) {
      close[i] = distance(p[i * 3], p[i * 3 + 2]) < reach ? 1 : 0;
    }
    for (let i = 0; i < index.length; i += 3) {
      if (!close[index[i]] && !close[index[i + 1]] && !close[index[i + 2]]) {
        continue;
      }
      for (let k = 0; k < 3; k++) {
        for (let c = 0; c < 3; c++) {
          t[k * 3 + c] = p[index[i + k] * 3 + c];
        }
      }
      obstacles.triangle('the ground', t);
    }
    for (const plants of land.dress(finish(land.grower.plants(cx, cz)))) {
      const mesh = plantMesh(plants);
      obstacles.mesh(plants.name, mesh, THREE, distance);
      bed.mesh(plants.name, mesh, THREE, distance);
    }
  }
  faults.push(
    ...checkGround(land, squares),
    ...checkBed(land, tracks, squares, section),
    ...checkFooting(land, levelPlaces(railway, placeScenery(railway)), squares),
    ...checkStanding(land, structures.stands),
    ...checkWatching(structures.watchers),
    ...checkBuildings(scene),
    ...checkTownPlan(land.towns),
    ...checkVillages(land, land.villages, FOOT),
    ...checkHouses(sampleHouses(land)),
    ...checkPlotsBesideTrack(tracks, [...(land.terraces?.plots.values() ?? [])]),
    ...checkTerraces(land, [...(land.terraces?.plots.values() ?? [])]),
    ...checkHides(land.climate),
    ...checkTrees(land.trees),
    ...checkHerds(land, structures.animals),
    ...(structures.farmland ? checkDams(land, structures.farmland) : []),
    ...obstacles.faults(),
    ...bed.faults(),
  );
  // A part number says little, so say how long the part is and whether it ends there.
  const tips = tracks.flatMap(t => [
    [t, t.points[0]],
    [t, t.points.at(-1)],
  ]);
  const dead = new Set(
    tips
      .filter(([, a]) => !tips.some(([, b]) => a !== b && Math.hypot(a.x - b.x, a.z - b.z) < 0.3))
      .map(([t]) => t.part),
  );
  for (const f of faults) {
    f.text = f.text.replace(/track part (\d+)/, (all, n) => {
      const t = tracks.find(t => t.part === Number(n));
      return !t
        ? all
        : `${all} (${t.length.toFixed(0)} m long${dead.has(t.part) ? ', a siding or an end of the line' : ''})`;
    });
  }
  // How the line sits in the land as it was before any digging. Tunnels and bridges do not count.
  const sits = tracks
    .flatMap(t => t.points.filter((_, i) => i % 8 === 0))
    .filter(p => !land.nearest(p.x, p.z).kind)
    .map(p => p.y - land.natural(p.x, p.z))
    .sort((a, b) => a - b);
  const at = share => sits[Math.min(sits.length - 1, Math.floor(sits.length * share))];
  const say = v => `${Math.abs(v).toFixed(1)} m ${v < 0 ? 'below' : 'above'}`;
  // Say where a fault is in words that a person can use.
  const stations = railway.platforms.map(p => ({
    name: p.station,
    x: (p.from[0] + p.to[0]) / 2,
    z: (p.from[2] + p.to[2]) / 2,
  }));
  return {
    faults: faults.map(f => ({ ...f, near: f.x === undefined ? '' : nearby(stations, f) })),
    stations,
    facts: `${(tracks.reduce((sum, t) => sum + t.length, 0) / 1000).toFixed(2)} km of track, ${squares.length} squares of ground, ${(triangles / 1e6).toFixed(1)} million triangles, the track lies from ${say(at(0.02))} to ${say(at(0.98))} the land, half of it between ${say(at(0.25))} and ${say(at(0.75))}, train space ${(space.half * 2).toFixed(2)} x ${space.height.toFixed(2)} m`,
  };
}
const nearby = (stations, { x, z }) => {
  const best = stations.map(s => [Math.hypot(s.x - x, s.z - z), s]).sort((a, b) => a[0] - b[0])[0];
  return best ? `${best[0].toFixed(0)} m from ${best[1].name}` : '';
};

/** Checks railways and returns { route, name, facts, faults } for each. only: which runs to drive, given (run, consist). */
export async function validate({
  content = join(root, 'content'),
  routes = [],
  drives = true,
  only = () => true,
} = {}) {
  const index = JSON.parse(readFileSync(join(content, 'index.json'), 'utf8'));
  const chosen = index.railways.filter(r => !routes.length || routes.includes(r.route));
  const jobs = [];
  const driving = [];
  const results = new Map();
  for (const name of routes) {
    if (!chosen.some(r => r.route === name)) {
      throw new Error(`${name} is not in ${join(content, 'index.json')}`);
    }
  }
  for (const railway of chosen) {
    const result = { route: railway.route, name: railway.name, facts: '', faults: [] };
    results.set(railway.route, result);
    for (const file of index.files.filter(
      f => f.startsWith(`ROUTES/${railway.route}/`) || !f.startsWith('ROUTES/'),
    )) {
      if (!existsSync(join(content, file))) {
        result.faults.push({
          check: 'loading',
          text: `${file} is in index.json but does not exist`,
        });
      }
    }
    jobs.push(async () => {
      try {
        Object.assign(
          result,
          (({ facts, stations, faults }) => ({
            facts,
            stations,
            faults: [...result.faults, ...faults],
          }))(
            await inThread({
              content,
              route: railway.route,
              name: railway.name,
              trains: railway.trains,
            }),
          ),
        );
      } catch (error) {
        result.faults.push({ check: 'loading', text: error.message.split('\n')[0] });
      }
    });
    if (drives) {
      for (const run of railway.runs) {
        const ownTrains = Boolean(run.activity || run.timetable);
        for (const [consist, train] of ownTrains ? [[null, 'its own trains']] : railway.trains) {
          if (only(run, consist)) {
            driving.push([
              ownTrains ? 1 : 0,
              async () => {
                const { faults, missing, log } = await driveRun(
                  content,
                  railway.route,
                  run,
                  consist,
                  train,
                );
                result.faults.push(...faults);
                for (const file of missing.split('\n').filter(Boolean)) {
                  if (!result.faults.some(f => f.text.includes(file))) {
                    result.faults.push({
                      check: 'loading',
                      text: `the engine looked for ${file} and did not find it`,
                    });
                  }
                }
                for (const line of log
                  .split('\n')
                  .filter(line => /^(Error|Exception|.*exception)/i.test(line.trim()))
                  .slice(0, 3)) {
                  if (!result.faults.some(f => f.text === line.trim())) {
                    result.faults.push({ check: 'loading', text: line.trim() });
                  }
                }
              },
            ]);
          }
        }
      }
    }
  }
  // Meetings take longest, so they go first and nothing is left waiting for them at the end.
  jobs.push(...driving.sort(([a], [b]) => b - a).map(([, job]) => job));
  await together(jobs, CARE);
  for (const result of results.values()) {
    for (const f of result.faults) {
      if (f.x !== undefined && !f.near) {
        f.near = nearby(result.stations ?? [], f);
      }
    }
  }
  return [...results.values()];
}

// Measuring keeps one core busy, so it gets a thread of its own and leaves this one free for the engines' answers.
const inThread = data =>
  new Promise((resolve, reject) => {
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { measure: data } });
    worker.once('message', value => {
      value.error ? reject(new Error(value.error)) : resolve(value);
      worker.terminate();
    });
    worker.once('error', reject);
  });

if (!isMainThread && workerData?.measure) {
  measure(workerData.measure).then(
    value => parentPort.postMessage(value),
    error => parentPort.postMessage({ error: error.stack }),
  );
} else if (isMainThread && resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const at = args.indexOf('--content');
  const content = at >= 0 ? resolve(args.splice(at, 2)[1]) : undefined;
  const routes = args.filter(a => !a.startsWith('--'));
  const began = Date.now();
  const results = await validate({ content, routes, drives: !args.includes('--no-drives') });
  const credit = checkCredit(root);
  const total = results.reduce((sum, r) => sum + r.faults.length, credit.length);
  if (args.includes('--json')) {
    console.log(JSON.stringify({ credit, results }, null, 1));
  } else {
    for (const { name, facts, faults } of results) {
      console.log(`${faults.length ? 'INVALID' : 'valid  '} ${name}: ${facts}`);
      for (const f of faults) {
        console.log(
          `  ${f.check}: ${f.text}${f.x === undefined ? '' : ` [${f.x.toFixed(1)}, ${f.z.toFixed(1)}${f.near ? `, ${f.near}` : ''}]`}`,
        );
      }
    }
    for (const f of credit) {
      console.log(`  ${f.check}: ${f.text}`);
    }
    console.log(
      `${total ? `${total} faults` : 'No faults'} in ${((Date.now() - began) / 1000).toFixed(0)} s${args.includes('--no-drives') ? '. No train was driven: run it again without --no-drives' : ', with every train driven on every run'}`,
    );
  }
  process.exit(total ? 1 : 0);
}
