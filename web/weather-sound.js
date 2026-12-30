// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The sound of rain: pink noise for the thousands of drops far away, which melt into a rush, and single drops for those near by. The numbers are content:
// template/sounds/rain.json. docs/design/5-sound.md explains them.

import { seeded } from './view/random.js';

const SECONDS = 11; // before the same noise is heard again
const DROP_SECONDS = 7; // unlike the noise, so that together they repeat later
const JOIN = 0.4; // seconds in which the end fades into the beginning
const SOFT = 0.25; // seconds in which one place turns into another

/** Noise whose octaves are all equally strong: white noise through a chain of slow and fast averages (the filter of Paul Kellet). */
function pinkNoise(random) {
  const poles = [0.99886, 0.99332, 0.969, 0.8665, 0.55, -0.7616];
  const shares = [0.0555179, 0.0750759, 0.153852, 0.3104856, 0.5329522, -0.016898];
  const held = poles.map(() => 0);
  let last = 0;
  return () => {
    const white = random() * 2 - 1;
    let sum = last + white * 0.5362;
    last = white * 0.115926;
    for (let i = 0; i < poles.length; i++) {
      held[i] = poles[i] * held[i] + shares[i] * white;
      sum += held[i];
    }
    return sum * 0.35; // about as strong as the noise it was made from
  };
}

/** A buffer of two channels that repeats without a seam. `fill` is given both, a little longer than the buffer. */
function loop(context, seconds, fill) {
  const { sampleRate } = context;
  const length = Math.floor(seconds * sampleRate);
  const join = Math.floor(JOIN * sampleRate);
  const whole = [0, 1].map(() => new Float32Array(length + join));
  fill(whole, sampleRate);
  const buffer = context.createBuffer(2, length, sampleRate);
  whole.forEach((from, channel) => {
    const to = buffer.getChannelData(channel);
    to.set(from.subarray(0, length));
    for (let n = 0; n < join; n++) {
      const part = n / join;
      to[n] = from[n] * Math.sqrt(part) + from[length + n] * Math.sqrt(1 - part);
    }
  });
  return buffer;
}

/** alike: how much both ears hear the same, from 0 to 1. */
function rush(context, alike, random) {
  return loop(context, SECONDS, ([left, right]) => {
    const [middle, atLeft, atRight] = [0, 1, 2].map(() => pinkNoise(random));
    const [same, own] = [Math.sqrt(alike), Math.sqrt(1 - alike)];
    for (let n = 0; n < left.length; n++) {
      const shared = middle() * same;
      left[n] = shared + atLeft() * own;
      right[n] = shared + atRight() * own;
    }
  });
}

/** A drop on something rough is a puff of noise around its note. One that falls into water rings. */
function addDrop([left, right], sampleRate, { at, note, dies, rough, loud, side }, random) {
  const turn = (2 * Math.PI * note) / sampleRate;
  const fade = Math.exp(-1 / (dies * sampleRate));
  const hold = Math.exp(-turn * 0.4);
  const [back, before] = [2 * hold * Math.cos(turn), hold * hold];
  let strength = loud;
  let y1 = 0;
  let y2 = 0;
  for (let n = at, k = 0; strength > 1e-5 && n < left.length; n++, k++) {
    let value = Math.sin(turn * k);
    if (rough) {
      value = (random() * 2 - 1) * (1 - hold) + back * y1 - before * y2;
      y2 = y1;
      y1 = value;
    }
    left[n] += value * strength * (1 - side);
    right[n] += value * strength * side;
    strength *= fade;
  }
}

/** each: drops in a second. pitch: the lowest and the highest note. dies: how fast a drop dies away, in seconds. */
function drops(context, { each, pitch: [low, high], dies, rough, loud }, random) {
  return loop(context, DROP_SECONDS, (channels, sampleRate) => {
    for (let i = 0; i < each * (DROP_SECONDS + JOIN); i++) {
      const drop = {
        at: Math.floor(random() * channels[0].length),
        note: low * (high / low) ** random(),
        dies: dies * (0.5 + random()),
        rough,
        loud: loud * (0.15 + random() ** 3), // most drops are small
        side: random(),
      };
      addDrop(channels, sampleRate, drop, random);
    }
  });
}

export class RainSound {
  #levels = []; // [place, gain, level]: what is heard at which place

  constructor(context, to, { alike, drops: kinds, places }) {
    const random = seeded(7);
    this.context = context;
    const play = buffer => {
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.start();
      return source;
    };
    const far = play(rush(context, alike, random));
    const near = Object.fromEntries(
      Object.entries(kinds).map(([name, kind]) => [name, play(drops(context, kind, random))]),
    );
    for (const [place, { rush: heard, drops: shares }] of Object.entries(places)) {
      const low = this.#filter('highpass', heard.from);
      const high = this.#filter('lowpass', heard.to);
      far.connect(low).connect(high);
      this.#let(place, high, heard.level, to);
      for (const [name, share] of Object.entries(shares)) {
        this.#let(place, near[name], share, to);
      }
    }
  }

  #filter(type, frequency) {
    const filter = this.context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = -6; // decibels: a gentle bend
    return filter;
  }

  #let(place, from, level, to) {
    const gain = this.context.createGain();
    gain.gain.value = 0;
    from.connect(gain).connect(to);
    this.#levels.push([place, gain.gain, level]);
  }

  /** place: outside, inside a vehicle, or covered by a tunnel. */
  update(place) {
    for (const [where, gain, level] of this.#levels) {
      gain.setTargetAtTime(where === place ? level : 0, this.context.currentTime, SOFT);
    }
  }
}
