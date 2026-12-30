// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// A horn or a whistle: three notes at once, made or recorded.

export class Horn {
  /** through: what a recorded horn passes on its way out, such as the wall of a cab. */
  constructor(sources, keep, out) {
    this.context = sources.context;
    const chord = (type, notes, cutoff) =>
      notes.map(note => keep(sources.tone(out, type, note, cutoff)));
    this.horn = chord('sawtooth', [311, 370, 466], 1500);
    this.whistle = chord('triangle', [880, 1108, 1318], 4200);
    /** The steam that is heard beside a whistle's notes. */
    this.breath = keep(sources.hiss(out, 'bandpass', 2400, 1.2));
  }

  /** Tunes it to a vehicle's own notes. */
  tune({ horn, whistle }) {
    const { notes } = horn ?? whistle ?? {};
    const tones = whistle ? this.whistle : this.horn;
    if (notes) {
      tones.forEach((tone, i) => {
        tone.frequency.value = notes[i];
      });
    }
  }

  /** voice: the vehicle's sound. tapes: its recordings, by name. */
  blow(on, voice, tapes) {
    const call = voice?.whistle ?? voice?.horn;
    const steam = !!voice?.whistle;
    const now = this.context.currentTime;
    const set = (param, value) => param.setTargetAtTime(on ? value : 0, now, on ? 0.03 : 0.09);
    if (!call) {
      return;
    }
    // A recorded note takes the place of the made one. A whistle rises to its note as the steam comes, and sinks as it goes.
    const real = tapes[call.recording];
    if (real) {
      set(real.gain, call.level);
      if (steam) {
        real.rate.setValueAtTime(on ? 0.9 : 1, now);
        real.rate.setTargetAtTime(on ? 1 : 0.88, now, 0.09);
      }
      return;
    }
    (steam ? this.whistle : this.horn).forEach((tone, i) => {
      set(tone.gain, call.made);
      if (steam) {
        tone.frequency.setValueAtTime(call.notes[i] * (on ? 0.94 : 1), now);
        if (on) {
          tone.frequency.setTargetAtTime(call.notes[i], now, 0.05);
        }
      }
    });
    if (steam) {
      set(this.breath.gain, call.breath);
    }
  }
}
