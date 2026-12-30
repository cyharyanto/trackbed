// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// All that is heard, made from the engine's numbers, with short recordings laid over it. Each source has a file of its own in sound/.
// What belongs to one kind of engine or of wheels is content and comes from voices.js. No engine is named here.
// Without the recordings everything is still heard. CREDITS.md names them.

import { Cars } from './sound/cars.js';
import { Library } from './sound/library.js';
import { Locomotive } from './sound/locomotive.js';
import { addEcho, easing, Sources } from './sound/sources.js';

/** Besides the driven locomotive this many others are heard, up to so many metres away. */
export const OTHERS = 3;
export const FAR = 700;

export class Sound {
  constructor(context = new AudioContext()) {
    const c = (this.context = context);
    const guard = c.createDynamicsCompressor();
    this.air = c.createGain();
    this.air.gain.value = Math.SQRT2;
    this.loudness = c.createGain();
    this.air.connect(guard).connect(this.loudness).connect(c.destination);
    // A short, soft echo gives the open air some depth. A stronger one stands for a tunnel.
    this.tunnel = addEcho(c, this.air, guard, 1.8);
    this.sources = new Sources(c);
    this.library = new Library(c);
    this.cars = new Cars(this.sources, this.air);
    this.main = new Locomotive(this);
    this.others = new Map();
  }

  /** Gives the driven train its sounds, as voicesFor() finds them. */
  async setVoices({ engine = null, wheels = null }, revs) {
    this.wheels = wheels;
    const roll = wheels?.roll?.recording;
    await Promise.all([
      this.main.setVoice(engine, revs),
      roll &&
        this.library.recording(roll).then(buffer => {
          if (buffer) {
            this.cars.setRecording(buffer);
          }
        }),
    ]);
  }

  /** `silent`: the driven engine brings its own sounds, so nothing is made for it here. `others`: the other locomotives that are near, each as { id, voice, revs, … } with what Locomotive.update() asks for. `cars`: the nearest cars. */
  update(
    { speed, engineSpeed, force, brakePipe },
    {
      radius,
      travelled,
      exhaust,
      safety,
      cocks,
      compressor,
      inTunnel,
      curve,
      away = 0,
      side = 0,
      point,
      ear = [0, 0, 0],
      cars = [{ id: 0, along: 0, away, side, point }],
      others = [],
      inside = false,
      beside = false,
      silent = false,
    },
  ) {
    const { main, wheels } = this;
    if (!main.voice || !wheels) {
      return;
    }
    const listener = { ear, inside, beside };
    main.setSilent(silent);
    main.update(
      {
        engineSpeed,
        force,
        radius,
        travelled,
        exhaust,
        safety,
        cocks,
        compressor,
        away,
        side,
        point,
      },
      listener,
    );
    this.#updateOthers(others, listener);
    this.cars.update(wheels, cars, { speed, travelled }, listener);
    const ease = easing(this.context);
    const { squeal, pace } = wheels;
    ease(
      main.squeal.gain,
      Math.min(squeal.most, ((curve * Math.abs(speed)) / pace) * squeal.level),
      0.3,
    );
    ease(this.tunnel, inTunnel ? 0.9 : 0.05, 0.25);
    main.brakeValve.update(brakePipe, wheels.brakes?.valve, inside);
  }

  #updateOthers(others, listener) {
    for (const [id, other] of this.others) {
      if (!others.some(o => o.id === id)) {
        other.leave();
        this.others.delete(id);
      }
    }
    for (const other of others) {
      let heard = this.others.get(other.id);
      if (!heard) {
        heard = new Locomotive(this, other.id);
        this.others.set(other.id, heard);
        heard.setVoice(other.voice, other.revs);
      }
      heard.update(other, listener);
    }
  }

  blow(on) {
    this.main.blow(on);
  }

  /** From 0 for silence to 1. The ear counts in ratios, so half way sounds about half as loud. */
  set volume(value) {
    this.loudness.gain.value = value ** 2;
  }

  /** Where the driven locomotive is heard from. */
  get place() {
    return this.main.place;
  }

  pause(value) {
    if (value) {
      this.context.suspend();
    } else {
      this.context.resume();
    }
  }
}
