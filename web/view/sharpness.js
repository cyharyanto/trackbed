// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// How sharp the picture may be on a device that cannot keep up: a softer picture before a jerky one, and sharp again when there is room. It knows only how long
// each frame took, so it needs no picture to be tested.

const SLOW = 45; // milliseconds: a frame that is seen as a jerk
const QUICK = 26; // milliseconds: such frames leave room for more work
const MEMORY = 0.97; // share of the past in each average: about the last thirty frames
const MOSTLY = 0.6; // of the last frames
const NEARLY_ALL = 0.95;
const STEPS = [1, 0.8, 0.64, 0.5];
const PATIENCE = 300; // quick frames before a sharper picture is tried: some seconds
const REGRET = 600; // frames in which a sharper picture may prove too much

export class Sharpness {
  #step = 0;
  #slow = 0;
  #quick = 0;
  #calm = 0;
  #sinceSharper = Infinity;
  #patience = PATIENCE;

  /** The share of the full sharpness that is right now. */
  get share() {
    return STEPS[this.#step];
  }

  /** Takes note of a frame. True when the sharpness has changed. */
  after(milliseconds) {
    this.#slow = this.#slow * MEMORY + (milliseconds > SLOW ? 1 - MEMORY : 0);
    this.#quick = this.#quick * MEMORY + (milliseconds < QUICK ? 1 - MEMORY : 0);
    this.#calm = this.#quick > NEARLY_ALL ? this.#calm + 1 : 0;
    this.#sinceSharper++;
    if (this.#slow > MOSTLY && this.#step < STEPS.length - 1) {
      // It has just been tried and was too much: wait longer before the next try, so that the picture does not go to and fro.
      if (this.#sinceSharper < REGRET) {
        this.#patience *= 4;
      }
      return this.#go(1);
    }
    if (this.#calm > this.#patience && this.#step > 0) {
      this.#sinceSharper = 0;
      return this.#go(-1);
    }
    return false;
  }

  #go(by) {
    this.#step += by;
    this.#slow = 0;
    this.#quick = 0;
    this.#calm = 0;
    return true;
  }
}
