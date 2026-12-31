// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Proves that a change to how src/ is built changes nothing that the engine says. It drives trains through the built engine in dist/, takes a print of every
// raw answer, and compares it with the print that was kept before the change. It needs no browser and no .NET SDK.
//
//   node tests/same-engine.mjs --keep [drive ...]    before the change: keeps the prints in test-results/same-engine/
//   node tests/same-engine.mjs [drive ...]           after it: names each answer that is not the same
//   node tests/same-engine.mjs --prove               shows that the smallest difference is found
//   node tests/same-engine.mjs --list                the names of the drives
//
// Numbers are compared by their bits, so that 0 and -0 are not the same, and texts and files by every letter and byte.
// It says that an answer has changed, and not whether it was right. tests/same.mjs does the same for what is drawn.
//
// Compare engines that were built in the same way. One that .NET interprets (scripts/build-engine.mjs --quick) gives other last digits in Joints than one that
// is compiled ahead of time. The clock stands still meanwhile: tests/engine/still-clock.mjs says why.

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EngineSession, root, together } from '../tools/lib/engine.mjs';
import { makeUp } from './engine/made-up.mjs';

const STEP = 1 / 60;
const SECONDS = 100;
const SECONDS_OBEYING = 240; // long enough to meet the other train, or to leave the first station
const SECONDS_RESUMED = 20;
const kept = join(root, 'test-results', 'same-engine');

/** Every order that a driver can give, at a time when it does something. [seconds, name, value] */
const ORDERS = [
  [1, 'trainBrake', 0],
  [2, 'alerter', 1],
  [2, 'sander', 1],
  [3, 'throttle', 40],
  [3, 'cylinderCocks', 1],
  [4, 'cutoff', 60],
  [5, 'horn', 1],
  [6, 'horn', 0],
  [8, 'sander', 0],
  [12, 'throttle', 100],
  [15, 'cylinderCocks', 0],
  [20, 'cutoff', 35],
  [22, 'switchAhead', 1],
  [24, 'signalPermission', 1],
  [45, 'throttle', 0],
  [47, 'trainBrake', 45.5],
  [55, 'trainBrake', 0],
  [60, 'engineBrake', 70],
  [65, 'engineBrake', 0],
  [66, 'trainBrake', 100],
  [70, 'trainBrake', 110],
  [85, 'reverser', 0],
  [86, 'reverser', -1],
  [87, 'switchBehind', 1],
  [89, 'trainBrake', 0],
  [90, 'throttle', 50],
];

/** Orders that may be refused, or end in a fault. They come last, and the fault counts as an answer too. */
const LAST_ORDERS = [
  ['signalPermission', -1],
  ['no such order', 1],
];

// --- prints ---

const bytesOf = value =>
  Array.isArray(value) ? new Uint8Array(new Float64Array(value).buffer) : Buffer.from(value);
const printOf = value => createHash('sha256').update(bytesOf(value)).digest('hex').slice(0, 16);

/** What the engine can be asked at any moment of a drive. */
const QUESTIONS = [
  ...['StateFields', 'VehicleFields', 'SoundFields'],
  ...['Railway', 'Roster', 'Details', 'NextStation', 'Events', 'SoundEvents', 'Instruments'],
  ...['State', 'SoundValues', 'InstrumentValues', 'Switches', 'Signals', 'Joints'],
  ...['Log', 'MissingFiles'],
];

/** The answers to all of them, with where. */
async function answers(session, when) {
  const prints = [];
  for (const question of QUESTIONS) {
    prints.push([`${when}: ${question}`, printOf(await session.call(question))]);
  }
  return prints;
}

const replyTo = (session, order, value) =>
  session.call('Command', order, value).then(String, error => error.message);

/** Drives, and gives a print of every number and event of every step. */
async function drive(session, when, orders) {
  const { notes, events } = await session.call('drive', { keep: STEP, ...orders });
  const all = name => notes.flatMap(note => note[name]);
  return [
    [`${when}: State of ${notes.length} steps`, printOf(all('state'))],
    [`${when}: Signals of every step`, printOf(all('signals'))],
    [`${when}: Switches of every step`, printOf(all('switches'))],
    [`${when}: Events (${events.length})`, printOf(JSON.stringify(events))],
  ];
}

// --- drives ---

const contentFor = isMadeUp => (isMadeUp ? join(kept, 'made-up') : join(root, 'content'));

async function printTrack(session) {
  const { trackParts } = JSON.parse(await session.call('Railway'));
  const parts = [];
  for (let part = -1; part <= trackParts; part++) {
    const points = await session.call('TrackPart', part);
    parts.push(points.length, ...points);
  }
  return ['at the start: TrackPart of all parts', printOf(parts)];
}

/** Saves the drive, and goes on with it in a new engine. */
async function printResumed(session, choices, content) {
  const saved = await session.save();
  const prints = [['at the end: Save', printOf(saved)]];
  const next = await new EngineSession(content).start(choices, saved);
  prints.push(...(await answers(next, 'resumed')));
  const orders = { seconds: SECONDS_RESUMED, commands: [[1, 'throttle', 30]] };
  prints.push(...(await drive(next, 'after resuming', orders)));
  prints.push(['after resuming: Save', printOf(await next.save())]);
  await next.close();
  return prints;
}

async function printDrive({ choices, isObeying, isMadeUp }) {
  const content = contentFor(isMadeUp);
  const session = await new EngineSession(content).start(choices);
  const prints = [
    ...(await answers(session, 'at the start')),
    await printTrack(session),
    ...(await drive(
      session,
      'on the way',
      isObeying ? { seconds: SECONDS_OBEYING, obey: true } : { seconds: SECONDS, commands: ORDERS },
    )),
    ...(await answers(session, 'at the end')),
  ];
  for (const [order, value] of LAST_ORDERS) {
    prints.push([`at the end: the order ${order}`, printOf(await replyTo(session, order, value))]);
  }
  prints.push(...(await printResumed(session, choices, content)));
  await session.close();
  return Object.fromEntries(prints);
}

/** What the engine reads for the page from files alone, without a drive. */
async function printFiles(railways, madeUp) {
  const session = new EngineSession(contentFor(true));
  const prints = [];
  const ask = async (name, ...args) =>
    prints.push([`${name} ${args.join(' ')}`, printOf(await session.call(name, ...args))]);
  await session.call('PrepareScenery');
  await ask('Offered');
  for (const { route } of railways) {
    await ask('Runs', route);
  }
  const { files } = JSON.parse(readFileSync(join(root, 'content', 'index.json'), 'utf8'));
  for (const file of [...files.filter(name => /\.w$/i.test(name)), madeUp.world]) {
    await ask('World', file.split(/[\\/]/)[1], file.replaceAll('/', '\\'));
  }
  await ask('Shape', madeUp.shape, true);
  await ask('Shape', madeUp.shape, false);
  await ask('Ground', madeUp.ground);
  await ask('Sound', madeUp.sound);
  await ask('TrackSounds', madeUp.track);
  for (const size of [1, 2, 8, 16]) {
    await ask('GroundName', -5401, 9199, size);
  }
  await session.close();
  return Object.fromEntries(prints);
}

/** Every drive by its name. */
function drivesOf(railways, madeUp) {
  const drives = {};
  for (const { route, trains, runs } of railways) {
    for (const [consist] of trains) {
      const choices = { route, path: runs[0].path, consist, season: 2, weather: 2, time: '17:45' };
      drives[`${route}/${consist}`] = () => printDrive({ choices });
    }
    for (const { id, path, activity, timetable, timetableTrain } of runs) {
      if (activity || timetable) {
        const choices = { route, path, consist: '', activity, timetable, timetableTrain };
        drives[`${route}/${id}`] = () => printDrive({ choices, isObeying: true });
      }
    }
  }
  for (const consist of ['branch-train', 'branch-steam']) {
    const choices = { route: 'WattleCreek', path: 'return', consist };
    drives[`made-up/${consist}`] = () => printDrive({ choices, isMadeUp: true });
  }
  drives.files = () => printFiles(railways, madeUp);
  return drives;
}

// --- the comparison ---

/** Names of the answers that are new, gone or not the same. */
function differences(before, after) {
  const names = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...names]
    .filter(name => before[name] !== after[name])
    .map(name => `${name}: ${!before[name] ? 'new' : !after[name] ? 'gone' : 'not the same'}`);
}

function prove() {
  const changes = {
    'minus nothing in place of nothing': [
      [0, 1],
      [-0, 1],
    ],
    'the last bit of a number': [[0.1 + 0.2], [0.3]],
    'two numbers that changed places': [
      [1, 2],
      [2, 1],
    ],
    'one letter of a text': ['{"x":0.1}', '{"x":0.2}'],
    'one byte of a file': [new Uint8Array([1, 2]), new Uint8Array([1, 3])],
  };
  let missed = differences({ same: printOf([0.5]) }, { same: printOf([0.5]) }).length;
  for (const [name, [before, after]] of Object.entries(changes)) {
    const isFound = differences({ it: printOf(before) }, { it: printOf(after) }).length === 1;
    missed += isFound ? 0 : 1;
    console.log(`${isFound ? 'ok  ' : 'FAIL'} found: ${name}`);
  }
  return missed;
}

function keepOrCompare(isKeeping, name, prints) {
  const file = join(kept, `${name.replace('/', ' ')}.json`);
  const count = Object.keys(prints).length;
  if (isKeeping) {
    writeFileSync(file, JSON.stringify(prints, null, 1));
    console.log(`kept ${name}: ${count} answers`);
    return 0;
  }
  const found = differences(JSON.parse(readFileSync(file, 'utf8')), prints);
  console.log(`${found.length ? 'FAIL' : 'ok  '} ${name}: ${count} answers`);
  found.slice(0, 20).forEach(line => console.log(`     ${line}`));
  return found.length;
}

async function compareDrives(isKeeping, drives, wanted) {
  const unknown = wanted.filter(name => !drives[name]);
  if (unknown.length) {
    throw new Error(`There is no drive called ${unknown.join(', ')}. See them with --list.`);
  }
  const names = wanted.length ? wanted : Object.keys(drives);
  const missing = names.filter(name => !existsSync(join(kept, `${name.replace('/', ' ')}.json`)));
  if (!isKeeping && missing.length) {
    throw new Error(`Nothing is kept of ${missing.join(', ')}. Use --keep before the change.`);
  }
  const found = await together(
    names.map(name => async () => keepOrCompare(isKeeping, name, await drives[name]())),
  );
  return found.reduce((sum, count) => sum + count, 0);
}

const args = process.argv.slice(2);
const CLOCK = new URL('./engine/still-clock.mjs', import.meta.url).href;
if (!process.execArgv.includes(CLOCK)) {
  // The clock must stop before the engine starts, in all threads. Only Node.js itself can load it so early.
  const again = ['--import', CLOCK, fileURLToPath(import.meta.url), ...args];
  process.exit(spawnSync(process.execPath, again, { stdio: 'inherit' }).status ?? 1);
}
if (args.includes('--prove')) {
  process.exit(prove() ? 1 : 0);
}
const { railways } = JSON.parse(readFileSync(join(root, 'content', 'index.json'), 'utf8'));
mkdirSync(kept, { recursive: true });
const drives = drivesOf(railways, makeUp(contentFor(false), contentFor(true)));
if (args.includes('--list')) {
  console.log(Object.keys(drives).join('\n'));
  process.exit(0);
}
const wanted = args.filter(arg => !arg.startsWith('--'));
process.exit((await compareDrives(args.includes('--keep'), drives, wanted)) ? 1 : 0);
