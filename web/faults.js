// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// What could not be used in this drive: a file that is missing or damaged, or a part that stopped working. Each costs only itself, and the drive goes on.

const MOST = 200; // enough to see what is wrong

export class Faults extends Set {
  /** `changed` is called with the first and every further fault. */
  constructor(changed = () => {}) {
    super();
    this.changed = changed;
  }

  add(text) {
    if (!this.has(text) && this.size < MOST) {
      super.add(text);
      this.changed(text);
    }
    return this;
  }

  /** Does a job that the drive can do without. After a fault it is noted, and `instead` is the answer. */
  async without(part, job, instead = null) {
    try {
      return await job();
    } catch (error) {
      console.warn(`${part}:`, error);
      // A picture that does not arrive gives a bare event and no words.
      const text = error instanceof Event ? 'it did not arrive' : (error?.message ?? error);
      this.add(`${part}: ${String(text).slice(0, 160)}`);
      return instead;
    }
  }
}
