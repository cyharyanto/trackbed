// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The camera that follows the train from outside. It swings aside, or up, before something comes between the eye and the train.

import * as THREE from 'three';

const HIGHEST = 1.45; // radians above the horizon
const SOON = 1.6; // seconds ahead that must be clear as well
const AGAIN = 0.25; // seconds between two looks for a clear view

// Turns and lifts in radians, the smallest first.
const WAYS = [
  ...[0.25, -0.25, 0.5, -0.5, 0.8, -0.8].flatMap(turn => [
    [turn, 0],
    [turn, 0.25],
  ]),
  [0, 0.3],
  [0, 0.6],
  ...[1.2, -1.2, 1.8, -1.8, 2.5].flatMap(turn => [
    [turn, 0.1],
    [turn, 0.45],
  ]),
  [0, 1.1],
];
const LAST = [0, 1.2];

export class Chase {
  #heading = null;
  #aside = null;

  constructor() {
    this.orbit = { around: 0.6, up: 0.2, away: 1 };
  }

  /** Looks for a clear view at once, instead of swinging to it. */
  startAgain() {
    this.#aside = null;
  }

  drag(dx, dy) {
    this.orbit.around -= dx * 0.006;
    this.orbit.up = THREE.MathUtils.clamp(this.orbit.up + dy * 0.004, 0.02, HIGHEST);
  }

  zoom(by) {
    this.orbit.away = THREE.MathUtils.clamp(this.orbit.away * by, 0.16, 7);
  }

  /** ahead: the way the train faces. narrow: how much farther a narrow screen must stand. */
  follow(camera, vehicle, { land, sizes, ahead, speed, elapsed, narrow }) {
    const { orbit } = this;
    const { group, height } = vehicle;
    const size = sizes.chase.away * orbit.away * narrow;
    const around = this.#turnWith(ahead, elapsed) + orbit.around;
    const focus = group.position.clone();
    focus.y += height * 0.42;
    const place = ([turn, lift], centre) => {
      const up = Math.min(HIGHEST, orbit.up + lift);
      const a = around + turn;
      const p = new THREE.Vector3(
        centre.x + Math.sin(a) * Math.cos(up) * size,
        centre.y + Math.sin(up) * size,
        centre.z + Math.cos(a) * Math.cos(up) * size,
      );
      p.y = Math.max(p.y, land.height(p.x, p.z) + sizes.chase.above);
      return p;
    };
    const soon = focus.clone().addScaledVector(ahead, speed * SOON);
    const free = way =>
      land.clearView(place(way, focus), focus) && land.clearView(place(way, soon), soon);
    camera.position.copy(place(this.#swing(free, elapsed), focus));
    camera.lookAt(focus);
  }

  /** Follows the train round a curve a little late, as a person would. */
  #turnWith(ahead, elapsed) {
    const heading = Math.atan2(ahead.x, ahead.z);
    this.#heading ??= heading;
    const turn = heading - this.#heading;
    this.#heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, elapsed * 1.8);
    return this.#heading;
  }

  #swing(free, elapsed) {
    const aside = (this.#aside ??= { now: null, want: [0, 0], since: 0 });
    aside.since -= elapsed;
    if (aside.since <= 0 || !aside.now) {
      const swung = aside.want[0] || aside.want[1];
      const ways = [[0, 0], ...(swung ? [aside.want] : []), ...WAYS];
      aside.want = ways.find(free) ?? LAST;
      aside.since = AGAIN;
    }
    const ease = Math.min(1, elapsed * 2.2);
    aside.now = aside.now
      ? aside.now.map((v, i) => v + (aside.want[i] - v) * ease)
      : [...aside.want];
    return aside.now;
  }
}
