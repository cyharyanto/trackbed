// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// What a player can set once for all drives: units, loudness, keys, and how strict the simulation is.

import { keysFrom } from './keys.js';
import { optionNotes } from './remember.js';
import { UNITS } from './units.js';

// Settings of Open Rails, under the names that it gives them, and what they are when nothing is chosen. The engine is told only what differs.
export const SETTINGS = [
  ['UseAdvancedAdhesion', true, 'Wheels slip when the rail cannot hold the pull'],
  [
    'AdhesionProportionalToWeather',
    false,
    'Rain and snow make the grip worse by how hard they fall',
  ],
  ['BreakCouplers', false, 'Couplers break when they are overloaded'],
  ['CurveSpeedDependent', false, 'Curves are dangerous when taken too fast'],
  ['WindResistanceDependent', false, 'Wind holds the train back'],
  ['TunnelResistanceDependent', false, 'Air in tunnels holds the train back'],
  ['GraduatedRelease', false, 'Train brakes can be released a little at a time'],
  ['SimpleControlPhysics', false, 'Simple controls and physics'],
];

export class Options {
  #changed = new Set();

  constructor() {
    const { units, volume, keys, settings } = optionNotes.read();
    this.unitsName = UNITS[units] ? units : 'metric';
    this.volume = volume >= 0 && volume <= 1 ? volume : 1;
    this.ownKeys = keys ?? {};
    this.settings = settings ?? {};
  }

  get units() {
    return UNITS[this.unitsName];
  }

  /** The action of each key, with the player's own keys. */
  get keys() {
    return keysFrom(this.ownKeys);
  }

  setting(name) {
    return this.settings[name] ?? SETTINGS.find(([one]) => one === name)[1];
  }

  /** The settings that differ from the usual, as the engine takes them. */
  get forEngine() {
    return Object.fromEntries(
      SETTINGS.filter(([name, usual]) => this.setting(name) !== usual).map(([name]) => [
        name,
        String(this.setting(name)),
      ]),
    );
  }

  /** `job` is called after every change. */
  whenChanged(job) {
    this.#changed.add(job);
  }

  change(values) {
    Object.assign(this, values);
    const { unitsName: units, volume, ownKeys: keys, settings } = this;
    optionNotes.change({ units, volume, keys, settings });
    this.#changed.forEach(job => job());
  }
}
