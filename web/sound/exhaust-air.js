// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Air that a brake lets out into the open: a hiss, as loud as the pressure behind it falls fast.

import { easing, evenLoudness } from './sources.js';

const SMOOTH = 0.12; // seconds over which the fall is taken. The engine reports pressures in steps

export class ExhaustAir {
  constructor(sources, to) {
    this.context = sources.context;
    this.hiss = sources.hiss(to, 'bandpass', 6000, 0.5);
    this.source = this.hiss.source;
    this.forget();
  }

  /** Another vehicle is heard from here now, so that its pressure is not compared with the last one's. */
  forget() {
    this.pressure = null;
    this.fall = 0;
  }

  /** pressure: in pascals. sound: its description. The air is as loud as `usual` pascals a second make it, and no louder. */
  update(pressure, sound, inside) {
    const now = this.context.currentTime;
    if (!Number.isFinite(pressure) || !sound) {
      easing(this.context)(this.hiss.gain, 0, 0.1);
      return;
    }
    const passed = now - this.at;
    if (this.pressure !== null && passed > 0) {
      const fall = Math.max(0, (this.pressure - pressure) / passed);
      this.fall += (fall - this.fall) * (1 - Math.exp(-passed / SMOOTH));
    }
    this.pressure = pressure;
    this.at = now;
    const share = Math.min(1, this.fall / sound.usual) ** sound.power;
    const level = sound[inside ? 'inside' : 'outside'] * share;
    const ease = easing(this.context);
    this.hiss.filter.Q.value = sound.width;
    ease(this.hiss.filter.frequency, sound.note, 0.05);
    ease(this.hiss.gain, level * evenLoudness(this.context, sound.note, sound.width), 0.05);
  }
}
