// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// What could not be used in this drive. The player is told once, and finds the list in the panel with the train stats.

import { Faults } from '../faults.js';
import { $, make, toast } from './page.js';

const TOLD_AFTER = 9000; // milliseconds: the first words of a drive say how to start

export class FaultList extends Faults {
  #telling = false; // whether the drive is far enough on
  #told = false;

  constructor() {
    super(text => {
      $('faults').hidden = false;
      $('faults').querySelector('ul').append(make('li', text));
      this.#tell();
    });
  }

  /** The drive has opened. */
  opened() {
    setTimeout(() => {
      this.#telling = true;
      this.#tell();
    }, TOLD_AFTER);
  }

  #tell() {
    if (this.#telling && !this.#told && this.size) {
      this.#told = true;
      toast('Some parts of this route could not be used. They are listed under Train stats.', 6);
    }
  }

  /** Does a part of a frame. A fault in it is noted once, and the other parts go on. */
  during(part, job) {
    try {
      job();
    } catch (error) {
      const text = `${part}: ${error.message}`;
      if (!this.has(text)) {
        console.warn(`${part}:`, error);
      }
      this.add(text);
    }
  }
}
