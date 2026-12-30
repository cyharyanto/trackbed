// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The exhaust beats of a steam engine, a few with each turn of its wheels.

export class ExhaustBeats {
  constructor(sources, out) {
    this.context = sources.context;
    this.noise = sources.noise;
    this.out = out;
    /** Real beats in a row, a quarter of a second each, laid over the made ones if there are any. */
    this.recording = null;
  }

  /** travelled and radius, of the wheels, are in metres. exhaust: how hard it works, from 0 to 1. turn: how many beats a turn has. */
  follow({ travelled, radius, exhaust }, { turn, pitch }) {
    const beat = Math.floor((travelled / (2 * Math.PI * radius)) * turn);
    if (this.beat !== undefined && beat !== this.beat && exhaust > 0.02) {
      this.#chuff(exhaust * (((beat % turn) + turn) % turn === 0 ? 1 : 0.8), pitch);
    }
    this.beat = beat;
  }

  // One exhaust beat: a sharp burst of noise that falls in pitch.
  #chuff(strength, pitch) {
    const c = this.context;
    const now = c.currentTime;
    const source = c.createBufferSource();
    const filter = c.createBiquadFilter();
    const gain = c.createGain();
    source.buffer = this.noise;
    source.playbackRate.value = pitch;
    filter.type = 'bandpass';
    filter.Q.value = 0.9;
    filter.frequency.setValueAtTime(520 * pitch, now);
    filter.frequency.exponentialRampToValueAtTime(130 * pitch, now + 0.16);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.12 + strength * 0.75, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.24);
    source.connect(filter).connect(gain).connect(this.out);
    source.start(now, Math.random() * 1.5, 0.3);
    if (!this.recording) {
      return;
    }
    // The recorded beats are a quarter of a second each. No beat follows itself.
    const count = Math.round(this.recording.duration / 0.25);
    const real = c.createBufferSource();
    const level = c.createGain();
    this.last = ((this.last ?? 0) + 1 + Math.floor(Math.random() * (count - 1))) % count;
    real.buffer = this.recording;
    real.playbackRate.value = pitch * (0.96 + Math.random() * 0.08);
    level.gain.value = 0.15 + strength * 0.75;
    real.connect(level).connect(this.out);
    real.start(now, this.last * 0.25, 0.25);
  }
}
