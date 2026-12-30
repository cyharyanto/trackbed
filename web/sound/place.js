// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// A point in the world that sounds come from: its distance makes them later, weaker and duller, and it lies more to the left or to the right.

export class Place {
  constructor(context, to) {
    const c = (this.context = context);
    this.input = c.createGain();
    this.space = c.createGain();
    this.distance = c.createBiquadFilter();
    this.distance.type = 'lowpass';
    this.distance.frequency.value = 16000;
    this.pan = c.createStereoPanner();
    this.space.connect(this.distance).connect(this.pan).connect(to);
    // The way through the air. There are two, so that a cut from one place to another fades from the old to the new.
    this.ways = [1, 0].map(open => {
      const delay = c.createDelay(4);
      const gain = c.createGain();
      delay.delayTime.value = 0;
      gain.gain.value = open;
      this.input.connect(delay).connect(gain).connect(this.space);
      return { delay: delay.delayTime, gain: gain.gain, value: 0, slope: 0, rate: 0, end: 0 };
    });
    this.way = 0;
    this.past = [];
  }

  /** `point` is where the source is, and `ear` where the listener is, in metres. `side` goes from -1, left, to 1, right. `beside` is a listener on the
   * ground; any other travels with the train. `cutoff` holds back the high notes of these sources alone. */
  at({ away, side = 0, point = [away, 0, 0] }, ear, beside, reach, cutoff = 20000, fall = 1.15) {
    const now = this.context.currentTime;
    const near = 1 / (1 + (away / reach) ** fall);
    this.past.push([now, ...point]);
    while (this.past[0][0] < now - 4.5) {
      this.past.shift();
    }
    this.travel(beside ? this.lag(ear) : null);
    // Air swallows high notes, by about 0.12 dB in 100 m times the square of the kilohertz. This is where 3 dB are gone.
    this.space.gain.setTargetAtTime(near, now, 0.2);
    this.distance.frequency.setTargetAtTime(
      Math.min(cutoff, 50000 / Math.sqrt(Math.max(away, 6.25))),
      now,
      0.2,
    );
    this.pan.pan.setTargetAtTime(side, now, 0.08);
  }

  /** How long ago the sound that arrives now set out, in seconds. The source has moved since, so its past places are tried, the latest first. */
  lag(ear) {
    const now = this.context.currentTime;
    const need = ([, x, y, z]) => Math.hypot(x - ear[0], y - ear[1], z - ear[2]) / 343;
    let later = null;
    for (let i = this.past.length - 1; i >= 0; i--) {
      const spare = now - this.past[i][0] - need(this.past[i]); // how much more time there was than the sound needed
      if (spare >= 0) {
        return later
          ? now -
              this.past[i][0] -
              ((this.past[i + 1][0] - this.past[i][0]) * spare) / (spare - later)
          : 0;
      }
      later = spare;
    }
    return need(this.past[0]);
  }

  /** Sound needs time to come from a train to somebody beside the track. While the train comes nearer that time shrinks, which raises every note, and
   * lowers it when the train goes away: the Doppler effect. `lag` is in seconds, or null for a listener who travels with the train. */
  travel(lag) {
    // The delay is one unbroken line of ramps, laid a little ahead of the time that is heard, and only ever made longer. Taking back what is planned and
    // setting it anew leaves single samples with an old delay, which are heard as clicks.
    const now = this.context.currentTime;
    const ahead = 0.12;
    const goal = Math.min(3.9, lag ?? 0);
    const passed = now - (this.wentAt ?? now);
    const cut = (lag === null) !== this.riding;
    this.wentAt = now;
    let way = this.ways[this.way];
    if (cut || Math.abs(goal + way.rate * ahead - way.value) > 6 / 343) {
      // Another place: go there at once, by the other way.
      way.gain.setTargetAtTime(0, now, 0.02);
      this.way = 1 - this.way;
      way = this.ways[this.way];
      way.gain.setTargetAtTime(1, now, 0.02);
      way.delay.cancelScheduledValues(now);
      way.delay.setValueAtTime(goal, now);
      way.value = goal;
      way.slope = way.rate = 0;
      way.end = now;
      way.fresh = true;
      this.riding = lag === null;
      return;
    }
    if (lag === null || !passed) {
      return;
    }
    if (way.end < now + 0.003) {
      way.end = now + 0.003;
      way.delay.setValueAtTime(way.value, way.end);
    } // the pictures came late: go on from where it stopped
    const end = now + ahead;
    const length = end - way.end;
    if (length <= 0) {
      return;
    }
    // The first step after a cut gives the speed at once.
    if (way.fresh) {
      way.rate = (goal - way.value) / passed;
      way.slope = (goal + way.rate * ahead - way.value) / length;
      way.fresh = false;
    }
    way.value = Math.max(
      0,
      Math.min(4, way.value + Math.max(-0.3, Math.min(0.3, way.slope)) * length),
    );
    way.end = end;
    way.delay.linearRampToValueAtTime(way.value, end);
    // It follows the distance evenly: a stepwise delay would make every note rough.
    const quick = 0.2;
    const off = goal + way.rate * ahead - way.value;
    way.rate = Math.max(
      -0.3,
      Math.min(0.3, way.rate + (off * Math.min(passed, 0.1)) / (2 * quick * quick)),
    );
    way.slope = way.rate + off / quick;
  }
}
