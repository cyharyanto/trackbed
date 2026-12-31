// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The page's side of the engine interface. Holds the last two states and blends them, so the picture stays smooth
// whatever the screen's refresh rate.

// @ts-check

/** @import { CommandName, State, StateField, StateNumbers, VehicleField } from '../types/engine.ts' */
/** @import { Answers, FromWorker, ReportEvent, Reports, StartOptions, StateMessage, ToWorker } from '../types/messages.ts' */

export class Engine extends EventTarget {
  /** @type {Worker} */
  #worker;
  /** @type {Pick<StateMessage, 'value' | 'simulated'>[]} */
  #states = [];
  /** @type {StateField[] | undefined} */
  #fields;
  /** @type {VehicleField[] | undefined} */
  #names;
  /** @type {number | undefined} how many numbers each vehicle has */
  #vehicle;
  /** @type {number | null} seconds of the simulation minus seconds of the page */
  #offset = null;

  constructor() {
    super();
    this.#worker = new Worker(new URL('./engine-worker.js', import.meta.url), { type: 'module' });
    this.#worker.onerror = error =>
      this.#tell('failed', error.message || 'The engine could not start.');
    this.#worker.onmessage = (/** @type {MessageEvent<FromWorker>} */ { data }) => {
      if (data.type === 'state') {
        return this.#receive(data);
      }
      if (data.type === 'ready') {
        this.#fields = data.value.stateFields;
        this.#names = data.value.vehicleFields;
        this.#vehicle = this.#names.length;
      }
      this.#tell(data.type, data.value);
    };
  }

  /**
   * @param {keyof Reports} type
   * @param {Reports[keyof Reports]} value
   */
  #tell(type, value) {
    this.dispatchEvent(Object.assign(new Event(type), { value }));
  }

  /** @param {StartOptions} options */
  start(options) {
    this.#worker.postMessage(/** @satisfies {ToWorker} */ ({ type: 'start', ...options }));
  }
  /**
   * @param {CommandName} name
   * @param {number} value what it means depends on the name: see Commands in types/engine.ts
   */
  command(name, value = 0) {
    this.#worker.postMessage(/** @satisfies {ToWorker} */ ({ type: 'command', name, value }));
  }
  /** @param {boolean} value */
  pause(value) {
    this.#worker.postMessage(/** @satisfies {ToWorker} */ ({ type: 'pause', value }));
  }
  /**
   * Asks the worker, and waits for its answer.
   * @template {keyof Answers} Word
   * @param {Word} type
   * @param {{ seconds: number }} [extra] for the questions that let time pass
   * @returns {Promise<Answers[Word]>}
   */
  ask(type, extra) {
    return new Promise(resolve => {
      this.addEventListener(
        type,
        event => resolve(/** @type {ReportEvent<Word>} */ (event).value),
        { once: true },
      );
      this.#worker.postMessage({ type, ...extra });
    });
  }
  stop() {
    this.#worker.terminate();
  }

  /** @param {StateMessage} message */
  #receive({ value, simulated, cost }) {
    this.cost = cost ? (this.cost ?? cost) * 0.95 + cost * 0.05 : this.cost;
    this.#states.push({ value, simulated });
    if (this.#states.length > 6) {
      this.#states.shift();
    }
    // Simulated time minus page time, eased, so that uneven message arrival does not show.
    const offset = simulated - performance.now() / 1000;
    this.#offset =
      this.#offset === null || Math.abs(offset - this.#offset) > 0.2
        ? offset
        : this.#offset * 0.95 + offset * 0.05;
  }

  /**
   * The state a moment ago: named numbers, and vehicles as a flat list of positions and rotations. null until the engine has told one.
   * @returns {State | null}
   */
  sample() {
    const states = this.#states;
    if (!states.length || !this.#fields) {
      return null;
    }
    // From here on all of these are known: `ready` brings the names, and the first state the offset.
    const at = performance.now() / 1000 + /** @type {number} */ (this.#offset) - 0.04;
    let b = states.length - 1;
    while (b > 0 && states[b - 1].simulated >= at) {
      b--;
    }
    const to = states[b];
    const from = states[Math.max(0, b - 1)];
    const span = to.simulated - from.simulated;
    const t = span > 0 ? Math.min(1, Math.max(0, (at - from.simulated) / span)) : 1;
    // The loop below fills in every name: the engine sends its list of names once, and one number for each.
    const values = /** @type {StateNumbers} */ ({});
    const count = this.#fields.length;
    for (let i = 0; i < count; i++) {
      values[this.#fields[i]] = to.value[i];
    }
    const vehicles = to.value.slice(count);
    if (from !== to && from.value.length === to.value.length) {
      for (let i = 0; i < vehicles.length; i++) {
        const k = i % /** @type {number} */ (this.#vehicle);
        const a = from.value[count + i];
        if (k >= 3 && k <= 6) {
          // Opposite quaternions are the same rotation. Blend along the shorter way.
          const first = count + i - k + 3;
          const dot =
            from.value[first] * to.value[first] +
            from.value[first + 1] * to.value[first + 1] +
            from.value[first + 2] * to.value[first + 2] +
            from.value[first + 3] * to.value[first + 3];
          vehicles[i] = a + ((dot < 0 ? -1 : 1) * vehicles[i] - a) * t;
          if (dot < 0 && t === 1) {
            vehicles[i] = to.value[count + i];
          }
        } else {
          vehicles[i] = a + (vehicles[i] - a) * t;
        }
      }
    }
    return {
      ...values,
      vehicles,
      vehicleSize: /** @type {number} */ (this.#vehicle),
      vehicleFields: /** @type {VehicleField[]} */ (this.#names),
    };
  }
}
