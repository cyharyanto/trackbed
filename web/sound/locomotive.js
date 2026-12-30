// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// One locomotive: its engine or its boiler, its horn, and the place they are heard from.

import { Compressor } from './compressor.js';
import { EngineLayers } from './engine-layers.js';
import { EngineNoises } from './engine-noises.js';
import { ExhaustBeats } from './exhaust-beats.js';
import { ExhaustAir } from './exhaust-air.js';
import { Horn } from './horn.js';
import { Place } from './place.js';
import { easing } from './sources.js';

// How loud a locomotive is in the whole.
const LOUDNESS = 0.55;
// Turns a minute for an engine whose file does not say.
const USUAL_REVS = [300, 900];

export class Locomotive {
  /** id: its number among the other locomotives, or null for the driven one. Only that one has brakes to hear and a horn to blow. */
  constructor({ sources, library, air }, id = null) {
    const c = (this.context = sources.context);
    Object.assign(this, { sources, library });
    this.driven = id === null;
    this.place = new Place(c, air);
    const out = (this.out = this.place.input);
    out.gain.value = LOUDNESS;
    this.started = [];
    const keep = (this.keep = part => {
      this.started.push(part.source);
      return part;
    });
    // No two engines turn at quite the same speed. Without this, two of a kind would be heard as one with an echo.
    this.own = this.driven ? 1 : 1 + (((id * 0.618034) % 1) - 0.5) * 0.012;
    if (this.driven) {
      this.squeal = keep(sources.hiss(out, 'bandpass', 2900, 14));
      this.brakeValve = keep(new ExhaustAir(sources, out));
    }
    this.steam = keep(sources.hiss(out, 'highpass', 1800, 0.2));
    this.boil = keep(sources.hiss(out, 'bandpass', 420, 0.5));
    // Each recording has a filter of its own for its high notes: the engine's one, and the horn's through a wall.
    this.hood = c.createBiquadFilter();
    this.hood.type = 'highshelf';
    this.hood.frequency.value = 1100;
    this.hood.gain.value = -16;
    this.hood.connect(out);
    this.wall = c.createBiquadFilter();
    this.wall.type = 'lowpass';
    this.wall.frequency.value = 20000;
    this.wall.connect(out);
    this.layers = new EngineLayers(sources, library, out, this.driven);
    this.noises = new EngineNoises(sources, keep, out);
    this.beats = new ExhaustBeats(sources, out);
    this.horn = this.driven ? new Horn(sources, keep, out) : null;
    /** Its recordings that are ready, by name. */
    this.tapes = {};
    this.voice = null;
  }

  /** Gives it the sound that voicesFor() finds. `revs` are the engine's turns a minute at idle and at full speed. */
  async setVoice(voice, revs) {
    this.voice = voice;
    this.horn?.tune(voice ?? {});
    this.layers.stop();
    this.revs = null;
    this.noises.silence();
    const ease = easing(this.context);
    for (const tape of Object.values(this.tapes)) {
      ease(tape.gain, 0, 0.1);
    }
    this.compressor?.update({ pumping: false, engineTurns: 0 });
    this.compressor = voice?.compressor
      ? new Compressor(this.sources, this.keep, this.out, voice.compressor)
      : null;
    await this.#fetchTapes(voice);
    this.beats.recording = voice?.beats
      ? await this.library.recording(voice.beats.recording)
      : null;
    if (voice?.kind === 'engine' && this.voice === voice) {
      this.revs = USUAL_REVS.map((usual, i) => (revs[i] > 0 ? revs[i] : usual));
      await this.layers.start(voice, this.revs);
    }
  }

  async #fetchTapes(voice) {
    const wanted = [[voice?.recording?.name, this.hood]];
    if (this.driven) {
      wanted.push([voice?.horn?.recording, this.wall], [voice?.whistle?.recording, this.out]);
    }
    await Promise.all(
      wanted.map(async ([name, to]) => {
        const buffer = name && !this.tapes[name] && (await this.library.recording(name));
        if (buffer && !this.tapes[name]) {
          this.tapes[name] = this.sources.loop(buffer, to);
          this.started.push(this.tapes[name].source);
        }
      }),
    );
  }

  /** What it does now, and where it is. */
  update(state, { ear, inside, beside }) {
    const { voice } = this;
    if (!voice) {
      return;
    }
    const { away = 0, side = 0, point, passing = false } = state;
    // Another train moves past a listener who rides in this one, too. From a cab, its engine is heard through the wall.
    this.place.at(
      { away, side, point },
      ear,
      beside || passing,
      voice.reach,
      inside && !this.driven ? 2500 : 20000,
    );
    // The walls of a cab dull what comes from outside, such as the horn. The turbocharger is heard through the frame and keeps its high notes.
    const ease = easing(this.context);
    ease(this.wall.frequency, inside ? (voice.horn?.cab ?? 20000) : 20000, 0.1);
    if (voice.kind === 'engine' && this.revs) {
      this.#runEngine(voice, state, inside);
    }
    this.#steam(voice, state);
    this.compressor?.update({
      pumping: Boolean(state.compressor),
      engineTurns: (state.engineSpeed ?? 0) * this.own,
      inside,
    });
  }

  #runEngine(voice, { engineSpeed = 0, force = 0 }, inside) {
    const { level, open, breath, recording } = voice;
    const ease = easing(this.context);
    const where = inside ? 'inside' : 'outside';
    const turning = Math.max(engineSpeed, 1) * this.own;
    const diesel = engineSpeed > 0;
    const work = Math.min(1, Math.abs(force) / level.force);
    // Real at speed, made at idle: a recording slowed to a third would lose its edge.
    const tape = recording && this.tapes[recording.name];
    const recorded =
      diesel && tape ? Math.min(1, Math.max(0, (turning - recording.from) / recording.over)) : 0;
    const made = 1 - recorded * (recording?.instead ?? 0);
    this.layers.mix(turning, diesel ? (level.rest + work * level.work) * made * level.all : 0);
    this.noises.update(voice, this.revs, { turning, work, diesel, inside });
    // High notes are held back at each source: the engine's breath, its recording, its harmonics. A sound measured outdoors is dulled for the cab, and one
    // measured in a cab is opened for the outdoors. The breath opens with the load.
    const [least, more] = breath[where];
    this.layers.shade(open[where], least + Math.max(work, this.noises.spool * 0.7) * more);
    if (recording) {
      ease(this.hood.gain, recording[where], 0.3);
    }
    if (tape) {
      ease(tape.gain, recorded * (recording.level[0] + work * recording.level[1]));
      ease(tape.rate, turning / recording.revs, 0.05);
    }
  }

  #steam(voice, { radius, travelled, exhaust, safety, cocks }) {
    const ease = easing(this.context);
    ease(this.boil.gain, voice.boil ?? 0);
    ease(
      this.steam.gain,
      voice.kind === 'steam' ? Math.min(0.2, safety * voice.valves + cocks * voice.cocks) : 0,
      0.06,
    );
    if (voice.beats && radius) {
      this.beats.follow({ travelled, radius, exhaust }, voice.beats);
    }
  }

  /** Its engine brings its own sounds, so what is made here is not heard. */
  setSilent(silent) {
    easing(this.context)(this.out.gain, silent ? 0 : LOUDNESS);
  }

  blow(on) {
    this.horn?.blow(on, this.voice, this.tapes);
  }

  /** Fades out and lets go of everything. */
  leave() {
    this.voice = null;
    easing(this.context)(this.out.gain, 0, 0.15);
    setTimeout(() => {
      this.layers.stop();
      for (const source of this.started) {
        source.stop();
      }
      this.place.pan.disconnect();
    }, 1200);
  }
}
