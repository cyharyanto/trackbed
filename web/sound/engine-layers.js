// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The body of an engine's sound: loops made at a few speeds, mixed so that none is played far from its own speed.

import { easing } from './sources.js';

/** An engine is made at these parts of the way from idle to full speed. */
export const LAYERS = [0, 0.3, 0.63, 1];

function shelf(context, frequency, gain, to) {
  const filter = context.createBiquadFilter();
  filter.type = 'highshelf';
  filter.frequency.value = frequency;
  filter.gain.value = gain;
  filter.connect(to);
  return filter;
}

export class EngineLayers {
  /** alone: whether this is the only engine to start. Others start at a random place, so that two of a kind are not one with an echo. */
  constructor(sources, library, out, alone) {
    this.context = sources.context;
    this.library = library;
    this.alone = alone;
    // The high notes of the engine's breath and of its hum are held back apart from each other.
    this.pipe = shelf(this.context, 1100, -7, out);
    this.open = shelf(this.context, 210, 0, out);
    this.layers = [];
  }

  stop() {
    for (const { sources } of this.layers) {
      for (const source of sources) {
        source.stop();
      }
    }
    this.layers = [];
    this.wanted = null;
  }

  /** Until the loops are made, the engine's recording is heard alone. revs: its turns a minute at idle and at full speed. */
  async start(sound, revs) {
    this.wanted = sound;
    const layers = [];
    const ready = this.library.loops(sound, revs);
    for (const [i, x] of LAYERS.entries()) {
      const loops = await ready[i];
      if (this.wanted !== sound) {
        return;
      }
      layers.push(this.#layer(loops, revs[0] + (revs[1] - revs[0]) * x, sound.breath.share));
    }
    for (const { sources } of layers) {
      for (const source of sources) {
        source.start(0, this.alone ? 0 : Math.random() * source.buffer.duration);
      }
    }
    this.layers = layers;
  }

  // The hum and the breath of an engine at one speed.
  #layer(loops, rpm, share) {
    const c = this.context;
    const gain = c.createGain();
    const breathing = c.createGain();
    gain.gain.value = breathing.gain.value = 0;
    gain.connect(this.open);
    breathing.connect(this.pipe);
    // The measured breath is steady in a recording from afar. Close by, at its full strength, it is heard as static, so it has a share.
    const breath = c.createGain();
    breath.gain.value = share;
    breath.connect(breathing);
    const sources = loops.map((buffer, part) => {
      const source = c.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(part ? breath : gain);
      return source;
    });
    return { rpm, sources, gain: gain.gain, breath: breathing.gain };
  }

  /** Mixes the two layers nearest to the engine's speed. */
  mix(turning, loudness) {
    const ease = easing(this.context);
    this.layers.forEach(({ rpm, gain, breath, sources }, i) => {
      const next = turning <= rpm ? this.layers[i - 1] : this.layers[i + 1];
      const share = next ? Math.max(0, (turning - next.rpm) / (rpm - next.rpm)) : 1;
      ease(gain, Math.sqrt(share) * loudness);
      ease(breath, Math.sqrt(share) * loudness);
      for (const source of sources) {
        ease(source.playbackRate, turning / rpm, 0.05);
      }
    });
  }

  /** open and breath: how much of the high notes of the hum and of the breath is let through, in decibels. */
  shade(open, breath) {
    const ease = easing(this.context);
    ease(this.open.gain, open, 0.3);
    ease(this.pipe.gain, breath, 0.6);
  }
}
