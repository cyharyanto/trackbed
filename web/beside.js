// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// A vehicle's file may have others beside it that say how it sounds and looks: tb_diesel.trackbed-sound.json and tb_diesel.trackbed-look.json for
// tb_diesel.eng. The engine ignores them. The page and the tools read them here.

// @ts-check

/** @import { RosterVehicle } from '../types/engine.ts' */

/** @type {('sound' | 'look')[]} */
const KINDS = ['sound', 'look'];

/**
 * Gives a function that adds what lies beside a vehicle's file to the engine's description of it.
 * @param {Iterable<string>} paths every file of the content
 * @param {(path: string) => string} read gives the text of one
 * @param {(text: string) => void} complain
 * @returns {<Vehicle extends { name: string }>(vehicle: Vehicle) => RosterVehicle<Vehicle>}
 */
export function readBeside(paths, read, complain = console.warn) {
  const known = Object.fromEntries(KINDS.map(kind => [kind, new Map()]));
  for (const path of paths) {
    const [, name, kind] = /([^\\/]+)\.trackbed-(\w+)\.json$/i.exec(path) ?? [];
    if (known[kind]) {
      try {
        known[kind].set(name.toLowerCase(), JSON.parse(read(path)));
      } catch (error) {
        complain(`${path} cannot be read: ${error.message}`);
      }
    }
  }
  return vehicle => {
    /** @type {typeof vehicle & { sound?: unknown, look?: unknown }} */
    const out = { ...vehicle };
    for (const kind of KINDS) {
      const found = known[kind].get(vehicle.name.toLowerCase());
      if (found) {
        out[kind] = found;
      }
    }
    return out;
  };
}
