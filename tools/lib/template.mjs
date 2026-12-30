// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Reads template folders: the descriptions, as JSON, from which the loadable content is generated. A template holds no
// program, only names and numbers. Later folders add to earlier ones, so railways can live in a repository of their own and
// still use the vehicles, looks and sounds that come with Trackbed.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { root } from './engine.mjs';
import { Railway } from './railway/track.mjs';
import { inFull, plain } from '../../web/likes.js';
import { borrowedPeople, faults as climateFaults } from '../../web/view/land/climate.js';
import { faults as lookFaults } from '../../web/view/vehicle/format.js';
import { faults as soundFaults } from '../../web/voices.js';

const KINDS = [
  'railways',
  'vehicles',
  'couplings',
  'climates',
  'looks',
  'sounds',
  'surveys',
  'places',
];
/** The steps that a track may name. Each is a method of Railway, with the same arguments. */
const STEPS = ['straight', 'curve', 'level', 'station', 'passingLoop', 'yard', 'signal', 'beside'];
/** What a measured place decides about its railway. */
const MEASURED = ['pieceLength', 'gradeStep', 'turnout'];

/** The folders that a command reads: ours, and the one that `--template folder` names, such as one in a repository of your own. */
export function templateFolders(args = process.argv) {
  const at = args.indexOf('--template');
  return [join(root, 'template'), ...(at > 0 ? [resolve(args[at + 1])] : [])];
}

/** The credits of some template folders, one after the other. They go with the content that is made from them. */
export const creditsIn = folders =>
  folders
    .map(folder => join(folder, 'CREDITS.md'))
    .filter(existsSync)
    .map(file => readFileSync(file, 'utf8').trim())
    .join('\n\n') + '\n';

/** Everything in some template folders, by kind and then by the name of the file. */
export function readTemplates(folders) {
  const library = Object.fromEntries(KINDS.map(kind => [kind, {}]));
  for (const folder of folders) {
    if (!KINDS.some(kind => existsSync(join(folder, kind)))) {
      throw new Error(`${folder} holds none of the folders ${KINDS.join(', ')}`);
    }
    for (const kind of KINDS.filter(name => existsSync(join(folder, name)))) {
      const names = readdirSync(join(folder, kind)).filter(name => name.endsWith('.json'));
      for (const name of names.sort()) {
        library[kind][name.slice(0, -5)] = readJson(join(folder, kind, name));
      }
    }
  }
  return library;
}

const without = (names, thing) =>
  Object.fromEntries(Object.entries(thing).filter(([name]) => !names.includes(name)));

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(`${file}: ${error.message}`, { cause: error });
  }
}

function stop(what, wrong) {
  if (wrong.length) {
    throw new Error(`${what}: ${wrong.join('; ')}`);
  }
}

/** Stops at the first look or sound that the page could not use, so that a fault never reaches a player's screen. */
export function checkLibrary({ climates, looks, sounds }) {
  for (const name of Object.keys(climates)) {
    stop(`The climate ${name}`, [
      ...borrowedPeople(climates[name], inFull(name, climates, 'climate')),
      ...climateFaults(inFull(name, climates, 'climate')),
    ]);
  }
  for (const name of Object.keys(looks)) {
    stop(`The look ${name}`, lookFaults(inFull(name, looks, 'look')));
  }
  for (const name of Object.keys(sounds)) {
    stop(`The sound ${name}`, soundFaults(inFull(name, sounds, 'sound')));
  }
}

/** A vehicle with everything that its file only names. */
export function vehicleFrom(name, library) {
  const vehicle = without(['about'], inFull(name, library.vehicles, 'vehicle'));
  if (typeof vehicle.coupling === 'string') {
    vehicle.coupling = inFull(vehicle.coupling, library.couplings, 'coupling');
  }
  if (vehicle.look !== undefined) {
    vehicle.look = inFull(vehicle.look, library.looks, 'look'); // whole, so that a train folder can be copied alone
    stop(`The look of ${name}`, lookFaults(vehicle.look));
  }
  for (const part of Object.values(vehicle.sound ?? {})) {
    stop(`The sound of ${name}`, soundFaults(inFull(part, library.sounds, 'sound')));
  }
  return vehicle;
}

/** Lays a track step by step. A step is a list: its name, then its arguments, as in ["curve", 300, 45, 0.01]. */
export function layTrack(line, steps) {
  steps.forEach((step, i) => {
    const [name, ...values] = step;
    try {
      if (name === 'feature') {
        const [type, inner, options] = values;
        line.feature(type, part => layTrack(part, inner), options);
      } else if (STEPS.includes(name)) {
        line[name](...values);
      } else {
        throw new Error(`there is no step ${name}. The steps are feature, ${STEPS.join(', ')}`);
      }
    } catch (error) {
      throw new Error(`step ${i + 1}, ${JSON.stringify(step)}: ${error.message}`, { cause: error });
    }
  });
  return line;
}

function measuredSizes(name, { places, surveys }) {
  if (!surveys[name] || !places[name]) {
    throw new Error(`there is no place and survey called ${name}`);
  }
  const sizes = Object.fromEntries(MEASURED.map(key => [key, places[name][key]]));
  return { ...sizes, origin: surveys[name].origin };
}

// Without these the builder would stop somewhere in the middle, with words that help nobody. The skill has a table that explains them.
const NEEDED = [
  ...[
    'id',
    'name',
    'gauge',
    'speedKmh',
    'climate',
    'firstName',
    'lastName',
    'trainStart',
    'origin',
  ],
  ...['tile', 'pieceLength', 'gradeStep', 'signalOffset', 'turnout', 'trainWidth', 'yardGap'],
];
function checkSizes(sizes) {
  const missing = NEEDED.filter(key => sizes[key] === undefined);
  if (missing.length) {
    throw new Error(`${missing.join(', ')} must be given`);
  }
}

/** A finished railway with its trains, as writeContent takes it, from the description called name. */
export function railwayFrom(name, library) {
  const {
    about,
    place,
    trains,
    track,
    survey,
    climate,
    timetables = [],
    ...sizes
  } = library.railways[name];
  try {
    const all = { ...without(['note'], sizes), ...(survey ? measuredSizes(survey, library) : {}) };
    checkSizes({ ...all, climate });
    stop('Its climate', climateFaults(inFull(climate, library.climates, 'climate')));
    const line = new Railway({
      ...all,
      climate: without(['about'], inFull(climate, library.climates, 'climate')),
    });
    (survey ? line.survey(library.surveys[survey]) : layTrack(line, track)).finish();
    return {
      line,
      about,
      place,
      trains: trains.map(train => trainFrom(train, library)),
      timetables,
    };
  } catch (error) {
    throw new Error(`The railway ${name}: ${error.message}`, { cause: error });
  }
}

/** Its vehicles in order. { "vehicle": "goods-wagon", "times": 42 } stands for 42 of the same. */
function trainFrom(train, library) {
  const vehicles = train.vehicles.flatMap(entry => {
    const { vehicle, times } = plain(entry) ? entry : { vehicle: entry, times: 1 };
    return Array(times).fill(vehicleFrom(vehicle, library));
  });
  return { ...train, vehicles };
}
