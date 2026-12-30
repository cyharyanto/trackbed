// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// An air compressor. A sound machine does the same at every turn, and what is always the same is heard as steady tones: they are one turn of sound in a
// loop. Its breath is noise that swells with the strokes. A slow pump, whose single strokes are heard, has thumps of noise in place of the tones.

import { easing, evenLoudness } from './sources.js';

const POINTS = 2400; // of one turn's rhythm. Enough for a stroke that rises within a hundredth of a turn
const RISE = 0.012; // share of a turn in which a stroke begins
const GATHER = 0.4; // seconds in which a motor gathers speed, about

/** How loud a stroke is, so many shares of a turn after it began: it rises, holds and fades. */
function strokeAt(since, [, strength, hold, fade]) {
  const full = Math.min(1, since / RISE);
  return strength * full * Math.exp(-Math.max(0, since - RISE - hold) / fade);
}

/** One turn of strokes as a loop of loudness, from 0 to 1. steady: the share that never stops. */
function rhythmOf(context, { strokes, steady }) {
  const turn = context.createBuffer(1, POINTS, context.sampleRate);
  const loud = turn.getChannelData(0);
  for (let i = 0; i < POINTS; i++) {
    let sum = 0;
    for (const stroke of strokes) {
      const since = (i / POINTS - stroke[0] + 1) % 1;
      sum = Math.max(sum, strokeAt(since, stroke));
    }
    loud[i] = steady + (1 - steady) * sum;
  }
  return turn;
}

/** One turn of sound, from the strength of each multiple of the turning rate in decibels. Its loudness is 1. */
function turnOf(context, decibels) {
  const turn = context.createBuffer(1, POINTS, context.sampleRate);
  const wave = turn.getChannelData(0);
  decibels.forEach((level, i) => {
    const order = i + 1;
    const strength = 10 ** (level / 20);
    // Phases that grow with the square of the order spread the tones over the turn. In step, they would all meet in one hard knock.
    const phase = (Math.PI * order ** 2) / decibels.length;
    for (let at = 0; at < POINTS; at++) {
      wave[at] += strength * Math.cos((2 * Math.PI * order * at) / POINTS + phase);
    }
  });
  const loudness = Math.sqrt(wave.reduce((sum, v) => sum + v * v, 0) / POINTS);
  wave.forEach((v, at) => {
    wave[at] = v / loudness;
  });
  return turn;
}

export class Compressor {
  /** sound: its description. keep: takes every source that must be stopped at the end. */
  constructor(sources, keep, out, sound) {
    this.context = sources.context;
    this.sound = sound;
    const loop = (buffer, to) => {
      const { gain, rate } = keep(sources.loop(buffer, to));
      return { gain, rate };
    };
    const noise = part => {
      const { gain } = keep(sources.hiss(out, 'bandpass', part.note, part.width));
      const level = part.level * evenLoudness(this.context, part.note, part.width);
      return { level, ...loop(rhythmOf(this.context, part), gain) };
    };
    this.parts = [noise(sound.breath)];
    if (sound.tones) {
      this.parts.push({ level: 1, ...loop(turnOf(this.context, sound.tones), out) });
    } else {
      this.parts.push(noise(sound.thumps));
    }
  }

  /** pumping: whether it fills the reservoir now. engineTurns: of the engine that may drive it, in a minute. */
  update({ pumping, engineTurns, inside }) {
    const { sound } = this;
    const ease = easing(this.context);
    const turns = sound.geared ? engineTurns * sound.geared : sound.turns;
    const place = sound[inside ? 'inside' : 'outside'];
    for (const { level, rate, gain } of this.parts) {
      ease(rate, ((turns / 60) * POINTS) / this.context.sampleRate, GATHER);
      ease(gain, pumping ? level * place : 0, pumping ? 0.25 : 0.1);
    }
  }
}
