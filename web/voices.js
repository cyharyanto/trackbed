// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Which sound a vehicle has. Sounds are content: numbers in files. The code that turns them into sound, sound.js and engine-sound.js, knows no engine
// by name. docs/design/5-sound.md explains the numbers.

import { inFull } from './likes.js';

const BANDS = 16;
const SWELLS = 8;

/** A sound in full. `like` names the one that it differs from, so that a file only holds the differences. */
export const resolve = (sound, library) => inFull(sound, library, 'sound');

/** The same for rain, which belongs to no vehicle. */
function rainFaults({ alike, drops = {}, places = {} }) {
  const out = [];
  const need = (good, text) => good || out.push(text);
  const above = value => Number.isFinite(value) && value > 0;
  need(alike >= 0 && alike <= 1, 'alike must be a number from 0 to 1');
  for (const [name, { each, pitch, dies, loud }] of Object.entries(drops)) {
    need([each, dies, loud].every(above), `drops.${name} needs each, dies and loud above 0`);
    need(pitch?.length === 2 && pitch.every(above), `drops.${name}.pitch must be two notes`);
  }
  for (const name of ['outside', 'inside', 'covered']) {
    const { rush = {}, drops: shares = {} } = places[name] ?? {};
    need([rush.level, rush.from, rush.to].every(above), `places.${name}.rush is not complete`);
    for (const kind of Object.keys(shares)) {
      need(drops[kind], `places.${name}: there are no drops called ${kind}`);
    }
  }
  return out;
}

/** What is wrong with a compressor. */
function compressorFaults({ geared, turns, inside, outside, tones, thumps, breath }) {
  const out = [];
  const above = value => Number.isFinite(value) && value > 0;
  if (!above(geared) && !above(turns)) {
    out.push('compressor needs geared or turns above 0');
  }
  if (![inside, outside].every(value => value >= 0)) {
    out.push('compressor.inside and compressor.outside must be numbers of at least 0');
  }
  if (tones && !(tones.length && tones.every(Number.isFinite))) {
    out.push('compressor.tones must be a list of numbers');
  }
  for (const [name, part] of Object.entries(tones ? { breath } : { thumps, breath })) {
    if (![part?.note, part?.width, part?.level].every(above) || !(part.steady >= 0)) {
      out.push(`compressor.${name} needs note, width and level above 0, and steady`);
    }
    if (!part?.strokes?.length || part.strokes.some(s => s.length !== 4 || !(s[3] > 0))) {
      out.push(`compressor.${name}.strokes must be lists of four numbers, and none may fade in 0`);
    }
  }
  return out;
}

/** What is wrong with a sound, in words. An empty list: nothing. */
// eslint-disable-next-line max-lines-per-function -- TODO: It checks each kind of sound in one place. Give each kind a function, as rain and compressors have.
export function faults(sound) {
  if (sound.kind === 'rain') {
    return rainFaults(sound);
  }
  const out = [];
  const number = (path, least = -Infinity) => {
    const v = path.split('.').reduce((o, k) => o?.[k], sound);
    if (!Number.isFinite(v) || v < least) {
      out.push(`${path} must be a number${least > -Infinity ? ` of at least ${least}` : ''}`);
    }
  };
  const rows = (name, length) => {
    const r = sound.heard?.[name];
    if (
      !Array.isArray(r) ||
      r.length !== 3 ||
      r.some(
        row =>
          !Array.isArray(row) ||
          row.length < length ||
          row.length !== r[0].length ||
          row.some(v => !Number.isFinite(v)),
      )
    ) {
      out.push(`heard.${name} must be three rows of ${length} numbers`);
    }
  };
  if (!['engine', 'steam', 'electric', 'wheels'].includes(sound.kind)) {
    return ['kind must be engine, steam, electric, wheels or rain'];
  }
  number('reach', 0.1);
  if (sound.kind === 'engine') {
    if (![2, 4].includes(sound.engine?.strokes)) {
      out.push('engine.strokes must be 2 or 4');
    }
    for (const name of ['cylinders', 'bank']) {
      number(`engine.${name}`, 1);
    }
    number('engine.firing', 0.1);
    number('heard.half', 0.01);
    rows('lines', 24);
    rows('noise', BANDS);
    rows('swell', SWELLS);
    for (const name of [
      'series.most',
      'series.to',
      'body.size',
      'body.pitch',
      'level.all',
      'level.rest',
      'level.work',
      'burn',
      'block.inside',
      'block.outside',
      'breath.share',
    ]) {
      number(name, 0);
    }
    number('level.force', 1);
    for (const where of ['inside', 'outside']) {
      number(`open.${where}`);
      if (sound.breath?.[where]?.length !== 2) {
        out.push(`breath.${where} must be two numbers`);
      }
    }
    for (const name of ['frame', 'loose']) {
      if (!Array.isArray(sound.body?.[name])) {
        out.push(`body.${name} must be a list`);
      }
    }
  }
  if (sound.kind === 'steam') {
    for (const name of ['beats.turn', 'beats.pitch', 'boil', 'valves', 'cocks']) {
      number(name, 0);
    }
  }
  if (sound.compressor) {
    out.push(...compressorFaults(sound.compressor));
  }
  if (sound.kind === 'wheels') {
    for (const name of Object.keys(sound.brakes ?? {}).filter(key => key !== 'about')) {
      for (const field of ['note', 'width', 'usual']) {
        number(`brakes.${name}.${field}`, 0.001);
      }
      for (const field of ['power', 'inside', 'outside']) {
        number(`brakes.${name}.${field}`, 0);
      }
    }
    for (const name of ['pace', 'joints.rail', 'joints.slowest']) {
      number(name, 0.1);
    }
    for (const name of [
      'rumble.level',
      'rumble.most',
      'joints.bogies',
      'joints.axles',
      'dull.inside',
      'dull.far',
      'dull.near',
      'dull.within',
      'squeal.level',
      'squeal.most',
    ]) {
      number(name, 0);
    }
    if (!Array.isArray(sound.joints?.knocks)) {
      out.push('joints.knocks must be a list');
    }
  } else {
    const call = sound.kind === 'steam' ? 'whistle' : 'horn';
    number(`${call}.level`, 0);
    if (sound[call]?.notes?.length !== 3) {
      out.push(`${call}.notes must be three numbers`);
    }
  }
  return out;
}

const within = (range, value) =>
  !range || (value >= (range[0] ?? -Infinity) && value < (range[1] ?? Infinity));

/** The sounds of a vehicle: what drives it, and its wheels. Its own file may name or describe them. Otherwise they are the first ones in the library that
 * fit its size, its revs and its power. `complain` is told about a file that cannot be used. */
export function voicesFor(
  { power, revs, watts = 0, sound: own },
  small,
  library,
  complain = () => {},
) {
  const kind = power === 'steam' ? 'steam' : revs ? 'engine' : 'electric';
  const out = {};
  for (const [part, wanted] of [
    ['engine', kind],
    ['wheels', 'wheels'],
  ]) {
    if (own?.[part]) {
      try {
        const sound = resolve(own[part], library);
        const wrong =
          sound.kind === wanted ? faults(sound) : [`it is for ${sound.kind}, not ${wanted}`];
        if (!wrong.length) {
          out[part] = sound;
          continue;
        }
        complain(wrong.join('; '));
      } catch (error) {
        complain(error.message);
      }
    }
    for (const name of Object.keys(library)) {
      const sound = resolve(name, library);
      const { fits } = sound;
      if (
        sound.kind === wanted &&
        fits &&
        (fits.small ?? small) === small &&
        within(fits.most, revs?.[1] ?? 0) &&
        within(fits.watts, watts)
      ) {
        out[part] = sound;
        break;
      }
    }
  }
  return out;
}
