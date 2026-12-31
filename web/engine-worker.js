// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Runs the engine away from the page, so a slow step or a file load cannot freeze the picture.
// The engine moves in equal steps. The page is only told about the result.

// @ts-check

/** @import { Bridge, CommandName, CommandNote, Railway, Replay, RosterVehicle, StateField, VehicleField, VehicleReport } from '../types/engine.ts' */
/** @import { FromWorker, Reports, StartOptions, StateMessage, ToWorker } from '../types/messages.ts' */

import { readBeside } from './beside.js';

const STEP = 1 / 60;
const MAX_STEPS_PER_TURN = 6; // Fall behind rather than run away on a slow device.

/** @type {Bridge} */
let bridge;
let paused = true;
let last = 0;
let owed = 0;
let steps = 0;
let roster = -1;
let aspects = '';
let roads = '';
let station = '';
let showing = false;
let shown = '';
/** @type {((vehicle: VehicleReport) => RosterVehicle) | undefined} */
let described;
let sounding = false; // whether the content brings its own sounds
/** @type {Map<string, Uint8Array<ArrayBuffer> | File>} */
const files = new Map(); // by lower-case path

/**
 * Tells the page something. The word decides what the value must be.
 * @template {keyof Reports} Word
 * @param {Word} type
 * @param {Reports[Word]} value
 */
const say = (type, value) => postMessage({ type, value });

/** @type {Set<string>} */
const stopped = new Set();
/**
 * Does a part of the work that the drive can go on without. After a fault that part stops, the page is told, and the rest goes on.
 * @template T
 * @param {string} part
 * @param {() => T} job
 * @param {T} [instead]
 */
function without(part, job, instead) {
  if (stopped.has(part)) {
    return instead;
  }
  try {
    return job();
  } catch (error) {
    stopped.add(part);
    say('fault', { part, text: String(error?.message ?? error) });
    return instead;
  }
}

/** World files have a + in their names. Hosts such as Cloudflare send a browser on to the proper address, which costs time. */
/** @param {string} path */
const addressOf = path => path.split('/').map(encodeURIComponent).join('/');

// What the driver did: [how many steps were done before, name, value]. The simulation is the same every time, so a drive can be repeated from this list.
/** @type {CommandNote[]} */
const commands = [];
/** @type {Replay | null} */
let toRepeat = null; // { commands, steps }: a drive that is being repeated, and where it ends

/**
 * @param {CommandName} name
 * @param {number} value
 */
function command(name, value) {
  commands.push([steps, name, value]);
  bridge.Command(name, value);
}

/** Does what the driver did at this step. After the last step the player takes over. */
function replay() {
  if (!toRepeat) {
    return;
  }
  while (toRepeat.commands[commands.length]?.[0] <= steps) {
    const [, name, value] = toRepeat.commands[commands.length];
    command(name, value);
    say('command', { name, value });
  }
  if (steps >= toRepeat.steps) {
    toRepeat = null;
    say('replayed', true);
  }
}

const MOST_FAULTS = 30; // steps in a row, which is half a second. After that the simulation cannot be trusted any more
let faulty = 0;
function step() {
  replay();
  steps++;
  try {
    bridge.Step(STEP);
    faulty = 0;
  } catch (error) {
    if (++faulty > MOST_FAULTS) {
      throw error;
    }
    say('fault', { part: 'simulation', text: String(error?.message ?? error) });
  }
}

/** @param {string} path */
function readFile(path) {
  // The engine and this file ask only for paths that are in the list.
  const content = /** @type {Uint8Array | File} */ (files.get(path.toLowerCase()));
  if (content instanceof Uint8Array) {
    return content;
  }
  return new Uint8Array(new FileReaderSync().readAsArrayBuffer(content));
}

/** @param {StartOptions} options */
async function start({ runtime, content, opened, session, saved, repeat = null }) {
  toRepeat = repeat;
  const { dotnet } = await import(runtime);
  let loaded = 0;
  let total = 0;
  const { getAssemblyExports, getConfig, runMain, setModuleImports } = await dotnet
    .withModuleConfig({
      onDownloadResourceProgress: (/** @type {number} */ done, /** @type {number} */ all) => {
        loaded = done;
        total = all;
        say('progress', { loaded, total });
      },
    })
    .create();
  setModuleImports('trackbed', { readFile });

  if (opened) {
    for (const [path, file] of opened) {
      files.set(path.toLowerCase(), file);
    }
  } else if (content.pack) {
    const pack = await (await fetch(content.base + content.pack)).json();
    for (const [path, text] of Object.entries(pack)) {
      files.set(
        path.replaceAll('/', '\\').toLowerCase(),
        Uint8Array.from(atob(text), c => c.charCodeAt(0)),
      );
    }
  } else {
    const list = content.files.filter(
      path => !path.startsWith('ROUTES/') || path.startsWith(`ROUTES/${session.route}/`),
    );
    await Promise.all(
      list.map(async path => {
        const reply = await fetch(content.base + addressOf(path));
        if (!reply.ok) {
          throw new Error(`${path} could not be fetched (${reply.status})`);
        }
        files.set(
          path.replaceAll('/', '\\').toLowerCase(),
          new Uint8Array(await reply.arrayBuffer()),
        );
      }),
    );
  }
  await runMain();
  bridge = (await getAssemblyExports(getConfig().mainAssemblyName)).Bridge;
  bridge.AddFiles([...files.keys()]);
  say('progress', { loaded: total, total, opening: true });
  if (saved) {
    bridge.Resume(JSON.stringify(session), saved);
  } else {
    bridge.Start(JSON.stringify(session));
  }

  /** @type {Railway} what the engine wrote. The lines below add the rest */
  const railway = JSON.parse(bridge.Railway());
  // Parts without length are left out of the list. trackIndex finds a part again by its own number.
  railway.track = [];
  railway.trackIndex = {};
  for (let i = 0; i < railway.trackParts; i++) {
    const points = bridge.TrackPart(i);
    if (points.length) {
      railway.trackIndex[i] = railway.track.length;
      railway.track.push(Float64Array.from(points));
    }
  }
  // The engine ignores this file. It tells the page what stands beside the line.
  const scenery = `routes\\${session.route}\\trackbed-scenery.json`.toLowerCase();
  if (files.has(scenery)) {
    railway.scenery = without('scenery', () =>
      JSON.parse(new TextDecoder().decode(readFile(scenery))),
    );
  }
  // Which names the engine sends, the checker cannot see. scripts/check-types.mjs compares them with the C# source.
  railway.stateFields = /** @type {StateField[]} */ (bridge.StateFields().split(','));
  railway.vehicleFields = /** @type {VehicleField[]} */ (bridge.VehicleFields().split(','));
  railway.soundFields = bridge.SoundFields().split(',');
  railway.instruments = opened
    ? without('instruments', () => JSON.parse(bridge.Instruments()), [])
    : [];
  say('ready', railway);
  without('missing files', reportMissingVehicles);
  showing = railway.instruments.length > 0;
  sounding = Boolean(opened);
  report();
  setInterval(turnOrStop, 1000 / 60);
}

/** One turn of the clock. A fault that it cannot get over ends the drive with a message, and not in silence. */
function turnOrStop() {
  try {
    turn();
  } catch (error) {
    paused = true;
    say('failed', String(error?.message ?? error));
  }
}

function turn() {
  const now = performance.now();
  const passed = Math.min((now - last) / 1000, 0.25);
  last = now;
  if (paused) {
    return;
  }
  owed += passed;
  const count = Math.min(Math.floor(owed / STEP), MAX_STEPS_PER_TURN);
  owed -= count * STEP;
  if (owed > STEP * MAX_STEPS_PER_TURN) {
    owed = 0;
  }
  if (!count) {
    return;
  }
  const began = performance.now();
  for (let i = 0; i < count; i++) {
    step();
  }
  report((performance.now() - began) / count);
}

function report(cost = 0) {
  const state = Float64Array.from(bridge.State());
  const rosterVersion = state[15];
  if (rosterVersion !== roster) {
    roster = rosterVersion;
    say(
      'roster',
      JSON.parse(bridge.Roster()).map(
        (described ??= readBeside(files.keys(), path => new TextDecoder().decode(readFile(path)))),
      ),
    );
  }
  postMessage(
    /** @satisfies {StateMessage} */ ({
      type: 'state',
      value: state,
      simulated: steps * STEP,
      cost,
    }),
    [state.buffer],
  );
  if (sounding) {
    without('sounds', reportSounds);
    if (stopped.has('sounds')) {
      sounding = false;
      say('sounds', null);
    }
  }
  if (steps % 20 < 6) {
    without('signals', reportSignals);
    without('switches', reportSwitches);
    without('station', reportStation);
    if (showing) {
      without('instruments', reportInstruments);
    }
  }
  without('events', reportEvents);
}

/** Open Rails leaves out a vehicle whose file is not there, and goes on with the rest of the train. */
function reportMissingVehicles() {
  for (const [, path] of bridge
    .Log()
    .matchAll(/Ignored missing (?:engine|wagon) (.+?) in consist/g)) {
    say('fault', { part: path, text: 'it is not in the folder' });
  }
}

function reportSounds() {
  say('sounds', {
    values: Float64Array.from(bridge.SoundValues()),
    events: JSON.parse(bridge.SoundEvents()),
  });
}
/** @param {string} text */
const numbers = text => text.split(',').filter(Boolean).map(Number);
function reportSignals() {
  const signals = bridge.Signals().join();
  if (signals !== aspects) {
    aspects = signals;
    say('signals', numbers(signals));
  }
}
function reportSwitches() {
  const switches = bridge.Switches().join();
  if (switches !== roads) {
    roads = switches;
    say('switches', numbers(switches));
  }
}
function reportInstruments() {
  const values = bridge.InstrumentValues();
  const text = values.join();
  if (text !== shown) {
    shown = text;
    say('instruments', Array.from(values));
  }
}
function reportStation() {
  const next = bridge.NextStation();
  if (next !== station) {
    station = next;
    say('station', JSON.parse(next));
  }
}
function reportEvents() {
  const events = bridge.Events();
  if (events !== '[]') {
    say('events', JSON.parse(events));
  }
}

// The .NET runtime takes a worker that sets onmessage for one of its own threads and then waits for ever.
addEventListener('message', async (/** @type {MessageEvent<ToWorker>} */ { data }) => {
  try {
    if (data.type === 'start') {
      await start(data);
    } else if (data.type === 'command') {
      if (!toRepeat) {
        command(data.name, data.value);
      }
    } else if (data.type === 'pause') {
      paused = data.value;
      last = performance.now();
      owed = 0;
    } else if (data.type === 'save') {
      const drive = Uint8Array.from(bridge.Save());
      postMessage(
        /** @satisfies {FromWorker} */ ({ type: 'save', value: { drive, commands, steps } }),
        [drive.buffer],
      );
    } else if (data.type === 'details') {
      say('details', JSON.parse(bridge.Details()));
    } else if (data.type === 'log') {
      say('log', { log: bridge.Log(), missing: bridge.MissingFiles() });
    } else if (data.type === 'advance') {
      for (let i = 0; i < data.seconds / STEP; i++) {
        step();
      }
      report();
      say('advance', true);
    } else if (data.type === 'scriptedDrive') {
      say('scriptedDrive', bridge.ScriptedDrive(data.seconds));
    }
  } catch (error) {
    say('failed', String(error?.message ?? error));
  }
});
