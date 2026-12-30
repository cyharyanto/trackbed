// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// What is heard of an engine besides its loops. Every noise follows something: the turbocharger, the turns or the firing note.

import { easing, evenLoudness } from './sources.js';

export class EngineNoises {
  constructor(sources, keep, out) {
    const c = (this.context = sources.context);
    const hiss = (...rest) => keep(sources.hiss(out, ...rest));
    const tone = (...rest) => keep(sources.tone(out, ...rest));
    this.whine = tone('sine', 800, 12000);
    this.spool = 0;
    // The turbocharger's hiss, and the rush of an open exhaust, which breathes once a turn.
    this.turbo = hiss('bandpass', 2600, 0.6);
    this.rush = hiss('bandpass', 1900, 0.5);
    this.jet = hiss('bandpass', 5000, 0.7);
    this.song = hiss('bandpass', 3000, 14);
    this.breathing = tone('sine', 5, 6000);
    this.breathing.filter.disconnect();
    const depth = (this.depth = c.createGain());
    depth.gain.value = 0;
    this.breathing.filter.connect(depth).connect(this.rush.gain);
    // No two strokes burn alike, so there is noise around the firing note, and higher up where the pipes and the block answer it. Both follow the engine.
    this.burn = hiss('bandpass', 100, 3);
    this.block = hiss('bandpass', 600, 1.2);
    depth.connect(this.block.gain);
    // The firing note shapes the noise too. Noise that comes in the engine's own pulses is heard as part of it, and steady noise as a layer on top.
    this.pulse = tone('sine', 40, 6000);
    this.pulse.filter.disconnect();
    this.pulsed = [this.rush, this.block, this.turbo].map(part => {
      const share = c.createGain();
      share.gain.value = 0;
      this.pulse.filter.connect(share).connect(part.gain);
      return share.gain;
    });
    const soft = c.createBiquadFilter();
    soft.type = 'lowpass';
    soft.frequency.value = 4200;
    soft.Q.value = -4;
    soft.connect(out);
    const above = c.createBiquadFilter();
    above.type = 'highpass';
    above.frequency.value = 600;
    above.connect(soft);
    for (const { node } of [this.turbo, this.rush]) {
      node.disconnect();
      node.connect(above);
    }
  }

  /** What the last engine left behind falls silent. */
  silence() {
    const ease = easing(this.context);
    this.spool = 0;
    for (const { gain } of [
      this.turbo,
      this.rush,
      this.jet,
      this.song,
      this.burn,
      this.block,
      this.whine,
      this.depth,
    ]) {
      ease(gain, 0, 0.1);
    }
    for (const gain of this.pulsed) {
      ease(gain, 0, 0.1);
    }
  }

  /** voice: the engine's description. revs: its turns a minute at idle and at full speed. turning: its turns now. work: from 0 to 1. */
  update({ turbo, rush, burn, block, level, engine }, revs, { turning, work, diesel, inside }) {
    const ease = easing(this.context);
    const now = this.context.currentTime;
    const [idle, most] = revs;
    const aim = diesel ? Math.min(1, Math.max(0, (turning - idle) / (most - idle))) : 0;
    const passed = Math.min(0.5, Math.max(0, now - (this.heardAt ?? now)));
    const where = inside ? 'inside' : 'outside';
    const loudness = diesel ? level.rest + work * level.work : 0;
    this.heardAt = now;
    const noise = (part, f, q, level, time) => {
      const gain = level * evenLoudness(this.context, f, q);
      ease(part.filter.frequency, f, 0.2);
      ease(part.gain, gain, time);
      return gain;
    };
    // A turbocharger takes a few seconds to gather speed. Closing the throttle does not stop it: it runs down slowly, and its whine with it. One that is
    // geared to the crankshaft sings at a fixed number of times its speed.
    this.spool +=
      (aim - this.spool) *
      (1 - Math.exp(-passed / (aim > this.spool ? (turbo?.up ?? 3) : (turbo?.down ?? 12))));
    const spool = this.spool;
    const song = ((turbo?.geared ?? 0) * turning) / 60;
    if (turbo?.geared) {
      ease(this.whine.frequency, song, 0.05);
    } else if (turbo?.from) {
      ease(this.whine.frequency, turbo.from + (turbo.to - turbo.from) * spool, 0.1);
    }
    ease(
      this.whine.gain,
      diesel && turbo?.whine ? turbo.whine[0] + turbo.whine[1] * spool : 0,
      0.3,
    );
    // The rush of the open exhaust, which breathes once a turn.
    const rushing = noise(
      this.rush,
      900 + (600 * turning) / most,
      0.6,
      inside || !rush
        ? 0
        : loudness * (rush.rest + rush.rise * (rush.load ? Math.max(aim, work) : aim)),
      0.2,
    );
    ease(this.breathing.frequency, turning / 60, 0.05);
    ease(this.breathing.gain, rushing ? 1 : 0);
    ease(this.depth.gain, rushing * 0.2, 0.2);
    // Noise around the firing note, and where the block answers it.
    const note = (turning / 60) * engine.firing;
    noise(this.burn, note, 3, loudness * burn, 0.2);
    const blocking = noise(this.block, note * 6, 1.2, loudness * block[where], 0.2);
    // The hiss: a tenth of its strength at idle, all of it at full speed, and higher as the wheel speeds up. It should be missed when it is gone, and not
    // noticed when it is there. A geared turbocharger whistles around its note instead, with a thin rush of air above.
    const hissing = noise(
      this.turbo,
      2600 + 1600 * spool,
      0.8,
      diesel && turbo?.hiss ? turbo.hiss[where] * (0.1 + 0.9 * spool ** 1.5) : 0,
      0.3,
    );
    const geared = diesel && turbo?.geared ? 0.12 + 0.88 * spool ** 1.3 : 0;
    noise(this.song, song || 3000, 14, (turbo?.song ?? 0) * geared, 0.2);
    noise(this.jet, 3200 + song * 0.6, 0.7, (turbo?.jet?.[where] ?? 0) * geared, 0.3);
    ease(this.pulse.frequency, note, 0.05);
    ease(this.pulse.gain, 1);
    [rushing * 0.5, blocking * 0.5, hissing * 0.3].forEach((level, i) =>
      ease(this.pulsed[i], level, 0.2),
    );
  }
}
