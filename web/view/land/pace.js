// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// How fast the eye moves through the land, and how much time there is to grow what it will see.
//
// Growing takes time from the picture. It gets a share of the time that passes, and not a fixed time for each picture: a slow computer draws fewer
// pictures, and would then grow less for the same metres.

const STEADY = 700; // milliseconds over which the speed is averaged. From one picture to the next it jitters

export class Pace {
  /** share: of the time that passes. least, most: milliseconds for one picture. clock: the time in milliseconds, which a test may set. */
  constructor({ share, least, most, clock = () => performance.now() }) {
    Object.assign(this, { share, least, most, clock });
    this.velocity = [0, 0]; // metres a second
    this.jumped = true;
    this.time = least;
  }

  get speed() {
    return Math.hypot(...this.velocity);
  }

  /** Say this once for each picture. leap: metres that the eye cannot go between two pictures, unless it has changed its place. */
  move(x, z, leap) {
    const now = this.clock();
    const passed = now - (this.at?.now ?? now);
    const [dx, dz] = this.at ? [x - this.at.x, z - this.at.z] : [0, 0];
    this.jumped = !this.at || Math.hypot(dx, dz) > leap;
    if (this.jumped) {
      this.velocity = [0, 0];
    } else if (passed > 0) {
      const part = 1 - Math.exp(-passed / STEADY);
      const measured = [(dx / passed) * 1000, (dz / passed) * 1000];
      this.velocity = this.velocity.map((old, n) => old + (measured[n] - old) * part);
    }
    this.time = Math.min(this.most, Math.max(this.least, passed * this.share));
    this.at = { x, z, now };
  }

  isAhead(dx, dz) {
    return dx * this.velocity[0] + dz * this.velocity[1] > 0;
  }

  /** How urgent a place is, so many metres to the east and south of the eye. Ahead comes before behind. Smaller is more urgent. */
  urgency(dx, dz) {
    const away = Math.hypot(dx, dz);
    const { speed, velocity } = this;
    const ahead = away && speed ? (dx * velocity[0] + dz * velocity[1]) / (away * speed) : 0;
    return away * (1.5 - ahead);
  }
}
