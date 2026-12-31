// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Reads template folders: the descriptions, as JSON, from which the loadable content is generated. A template holds no
// program, only names and numbers. Later folders add to earlier ones, so railways can live in a repository of their own and
// still use the vehicles, looks and sounds that come with Trackbed.

// @ts-check

/** @import { Climate, Library, RailwayFile, Sizes, Step, TrainFile, Untyped } from '../../types/content.ts' */

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { root } from './engine.mjs';
import { Railway } from './railway/track.mjs';
import { inFull, plain } from '../../web/likes.js';
import { borrowedPeople, faults as climateFaults } from '../../web/view/land/climate.js';
import { faults as lookFaults } from '../../web/view/vehicle/format.js';
import { faults as soundFaults } from '../../web/voices.js';

/** @type {(keyof Library)[]} */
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
/** @type {('pieceLength' | 'gradeStep' | 'turnout')[]} */
const MEASURED = ['pieceLength', 'gradeStep', 'turnout'];

/** The folders that a command reads: ours, and the one that `--template folder` names, such as one in a repository of your own. */
export function templateFolders(args = process.argv) {
  const at = args.indexOf('--template');
  return [join(root, 'template'), ...(at > 0 ? [resolve(args[at + 1])] : [])];
}

/**
 * The credits of some template folders, one after the other. They go with the content that is made from them.
 * @param {string[]} folders
 */
export const creditsIn = folders =>
  folders
    .map(folder => join(folder, 'CREDITS.md'))
    .filter(existsSync)
    .map(file => readFileSync(file, 'utf8').trim())
    .join('\n\n') + '\n';

/**
 * Everything in some template folders, by kind and then by the name of the file.
 * @param {string[]} folders
 * @returns {Library} as the files claim to be. Whoever uses one checks it
 */
export function readTemplates(folders) {
  // One empty list for each kind. fromEntries forgets the names, so the way to a Library leads over any.
  const library = /** @type {Library} */ (
    /** @type {any} */ (Object.fromEntries(KINDS.map(kind => [kind, {}])))
  );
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

/**
 * @template {object} T
 * @param {string[]} names
 * @param {T} thing
 * @returns {T} names holds only words that may be left out
 */
const without = (names, thing) =>
  /** @type {T} */ (
    Object.fromEntries(Object.entries(thing).filter(([name]) => !names.includes(name)))
  );

/**
 * @param {string} file
 * @returns {any} whatever stands in it. readTemplates says what it claims to be
 */
function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(`${file}: ${error.message}`, { cause: error });
  }
}

/**
 * @param {string} what
 * @param {string[]} wrong
 */
function stop(what, wrong) {
  if (wrong.length) {
    throw new Error(`${what}: ${wrong.join('; ')}`);
  }
}

/**
 * Stops at the first look or sound that the page could not use, so that a fault never reaches a player's screen.
 * @param {Library} library
 */
export function checkLibrary({ climates, looks, sounds }) {
  for (const name of Object.keys(climates)) {
    // The cast is a claim that the climate is whole. climateFaults finds out.
    stop(`The climate ${name}`, [
      ...borrowedPeople(climates[name], inFull(name, climates, 'climate')),
      ...climateFaults(/** @type {Climate} */ (inFull(name, climates, 'climate'))),
    ]);
  }
  for (const name of Object.keys(looks)) {
    stop(`The look ${name}`, lookFaults(inFull(name, looks, 'look')));
  }
  for (const name of Object.keys(sounds)) {
    stop(`The sound ${name}`, soundFaults(inFull(name, sounds, 'sound')));
  }
}

/**
 * A vehicle with everything that its file only names.
 * @param {string} name
 * @param {Library} library
 */
export function vehicleFrom(name, library) {
  const vehicle = without(['about'], inFull(name, library.vehicles, 'vehicle'));
  if (typeof vehicle.coupling === 'string') {
    vehicle.coupling = inFull(vehicle.coupling, library.couplings, 'coupling');
  }
  if (vehicle.look !== undefined) {
    vehicle.look = inFull(/** @type {string | Untyped} */ (vehicle.look), library.looks, 'look'); // whole, so that a train folder can be copied alone
    stop(`The look of ${name}`, lookFaults(vehicle.look));
  }
  for (const part of Object.values(
    /** @type {Record<string, string | Untyped>} */ (vehicle.sound ?? {}),
  )) {
    stop(`The sound of ${name}`, soundFaults(inFull(part, library.sounds, 'sound')));
  }
  return vehicle;
}

/**
 * Lays a track step by step. A step is a list: its name, then its arguments, as in ["curve", 300, 45, 0.01].
 * @param {Railway} line
 * @param {Step[]} steps
 */
export function layTrack(line, steps) {
  steps.forEach((step, i) => {
    const [name, ...values] = step;
    try {
      if (name === 'feature') {
        const [type, inner, options] = /** @type {[string, Step[], object?]} */ (values);
        line.feature(type, (/** @type {Railway} */ part) => layTrack(part, inner), options);
      } else if (STEPS.includes(name)) {
        // The name picks the method while the program runs, so nothing here can compare the values with what it takes. Step does.
        /** @type {Record<string, any>} */ (line)[name](...values);
      } else {
        throw new Error(`there is no step ${name}. The steps are feature, ${STEPS.join(', ')}`);
      }
    } catch (error) {
      throw new Error(`step ${i + 1}, ${JSON.stringify(step)}: ${error.message}`, { cause: error });
    }
  });
  return line;
}

/**
 * @param {string} name
 * @param {Library} library
 */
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
/** @param {object} sizes */
function checkSizes(sizes) {
  const missing = NEEDED.filter(
    key => /** @type {Record<string, unknown>} */ (sizes)[key] === undefined,
  );
  if (missing.length) {
    throw new Error(`${missing.join(', ')} must be given`);
  }
}

/**
 * A finished railway with its trains, as writeContent takes it, from the description called name.
 * @param {string} name
 * @param {Library} library
 */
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
    if (!survey && !track) {
      throw new Error('it needs a track, or the name of a survey');
    }
    // A claim, and the function that proves it, as in checkLibrary.
    const whole = /** @type {Climate} */ (inFull(climate, library.climates, 'climate'));
    stop('Its climate', climateFaults(whole));
    const line = new Railway({
      ...all,
      climate: without(['about'], whole),
    });
    (survey
      ? line.survey(library.surveys[survey])
      : layTrack(line, /** @type {Step[]} */ (track))
    ).finish(); // without a survey there is a track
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

/**
 * Its vehicles in order. { "vehicle": "goods-wagon", "times": 42 } stands for 42 of the same.
 * @param {TrainFile} train
 * @param {Library} library
 */
function trainFrom(train, library) {
  const vehicles = train.vehicles.flatMap(entry => {
    const { vehicle, times } = plain(entry) ? entry : { vehicle: entry, times: 1 };
    return Array(times).fill(vehicleFrom(vehicle, library));
  });
  return { ...train, vehicles };
}
