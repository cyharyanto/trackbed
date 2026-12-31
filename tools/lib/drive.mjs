// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Drives a train through the engine interface alone, as a person at the page does, and notes what happened. src/Engine/SignalDriver.cs has the same cautious
// driver for the command line: a change to one belongs in the other too.

// @ts-check

/** @import { Bridge, CommandName, SimulationEvent, StateField, VehicleField } from '../../types/engine.ts' */

const STEP = 1 / 60;

/**
 * @typedef {object} DriveOrders
 * @property {number} seconds
 * @property {number} [keep]
 * @property {[time: number, name: CommandName, value?: number][]} [commands]
 * @property {boolean} [obey]
 * @property {'stopped' | null} [stopWhen]
 */

/**
 * seconds: how long. keep: seconds between notes. commands: [[time, name, value], ...].
 * obey: true makes a cautious driver who keeps to the limit and stops at red.
 * stopWhen: 'stopped' ends the drive when the train has stood for a minute, or for eleven minutes at a red signal.
 *
 * @param {Bridge} bridge
 * @param {DriveOrders} orders
 */
export function drive(bridge, { seconds, keep = 1, commands = [], obey = false, stopWhen = null }) {
  const fields = /** @type {StateField[]} */ (bridge.StateFields().split(','));
  const at = /** @type {Record<StateField, number>} */ (
    Object.fromEntries(fields.map((name, i) => [name, i]))
  );
  const due = [...commands].sort((a, b) => a[0] - b[0]);
  /** @type {{ time: number, state: number[], signals: number[], switches: number[] }[]} */
  const notes = [];
  /** @type {({ time: number } & SimulationEvent)[]} */
  const events = [];
  // The distance counter runs on when a train pushes against the end of the line, so progress is judged by position.
  const place = fields.length;
  let here = [0, 0];
  let hereAt = 0;
  let movedAt = 0;
  for (
    let i = 0, steps = Math.round(seconds / STEP), every = Math.max(1, Math.round(keep / STEP));
    i < steps;
    i++
  ) {
    const time = i * STEP;
    while (due.length && due[0][0] <= time) {
      const [, name, value = 0] = /** @type {typeof due[0]} */ (due.shift());
      bridge.Command(name, value);
    }
    const look = i % every === 0;
    const act = obey && i % 6 === 0;
    // Read only where one of the two holds.
    const state = /** @type {Float64Array} */ (look || act ? bridge.State() : null);
    if (look) {
      notes.push({
        time,
        state: Array.from(state),
        signals: Array.from(bridge.Signals()),
        switches: Array.from(bridge.Switches()),
      });
      /** @type {SimulationEvent[]} */
      const heard = JSON.parse(bridge.Events());
      for (const event of heard) {
        events.push({ time, ...event });
      }
    }
    if (act) {
      const speed = Math.abs(state[at.speed]);
      const limit = state[at.speedLimit];
      const small = limit < 5;
      const aspect = state[at.signalAspect];
      const room = Math.max(0, state[at.signalDistance] - (small ? 3 : 25));
      const slow = small ? 0.12 : 0.25;
      let target = limit * 0.9;
      if (aspect >= 0 && aspect <= 1) {
        target = Math.min(target, Math.sqrt(2 * slow * room));
      } else if (aspect > 1 && aspect <= 5) {
        target = Math.min(
          target,
          Math.sqrt((limit * 0.35) ** 2 + 2 * slow * Math.max(0, state[at.signalDistance])),
        );
      }
      bridge.Command(
        'throttle',
        speed < target - 0.2 ? Math.min(100, 40 + (target - speed) * 40) : 0,
      );
      bridge.Command(
        'trainBrake',
        target < 0.3 ? 70 : speed > target + 0.4 ? Math.min(70, 25 + (speed - target) * 25) : 0,
      );
      if (Math.hypot(state[place] - here[0], state[place + 2] - here[1]) > (small ? 2 : 6)) {
        here = [state[place], state[place + 2]];
        hereAt = movedAt = time;
      }
      if (aspect >= 0 && aspect <= 1) {
        hereAt = time;
      } // waiting at red is not the end of the drive
    }
    if (stopWhen === 'stopped' && (time - hereAt > 60 || time - movedAt > 660)) {
      break;
    }
    bridge.Step(STEP);
  }
  return { notes, events, fields, vehicleFields: bridge.VehicleFields().split(',') };
}
