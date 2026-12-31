// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The workers that make the land: one for grass, which must never wait, and one or two for whole squares. The page decides what is most urgent. So only
// a little is asked for at a time: what waits in a worker can no longer be put in another order.

// @ts-check

/** @import { FromLandWorker, LandAnswers, LandQuestions, LandSettings, LandSnapshot, ToLandWorker } from '../../../types/messages.ts' */

/** Questions of a kind that one worker may have at a time. */
const AT_ONCE = { square: 2, cell: 24, patch: 2 };

/**
 * How many workers this device has room for. The page, the engine and the sound have a core each already.
 * @param {number} cores
 */
const workersFor = cores => (cores >= 8 ? 3 : cores >= 6 ? 2 : cores >= 4 ? 1 : 0);

/** @typedef {{ resolve: (value: any) => void, reject: (error: Error) => void, kind: keyof LandAnswers, worker: Worker }} Waiting value: what the kind says */

export class Helpers {
  /** @type {Map<number, Waiting>} */
  #waiting = new Map();
  #next = 0;
  /** @type {Worker[]} */
  #workers = [];

  /**
   * The helpers for a land, or null where a device has no core to spare. onFault: told once, when a worker fails. From then on the page has to do the work.
   * @param {LandSnapshot} land
   * @param {LandSettings} settings
   * @param {(error: Error) => void} onFault
   */
  static for(land, settings, onFault) {
    const count = typeof Worker === 'undefined' ? 0 : workersFor(navigator.hardwareConcurrency);
    return count ? new Helpers(count, land, settings, onFault) : null;
  }

  /**
   * @param {number} count
   * @param {LandSnapshot} land
   * @param {LandSettings} settings
   * @param {(error: Error) => void} onFault
   */
  constructor(count, land, settings, onFault) {
    for (let n = 0; n < count; n++) {
      const worker = new Worker(new URL('../../land-worker.js', import.meta.url), {
        type: 'module',
      });
      worker.onmessage = (/** @type {MessageEvent<FromLandWorker>} */ { data }) => {
        const asked = this.#waiting.get(data.id);
        this.#waiting.delete(data.id);
        asked?.resolve(data.value);
      };
      worker.onerror = event => {
        event.preventDefault();
        const error = new Error(event.message || 'A worker for the land did not start');
        this.stop(error);
        onFault(error);
      };
      this.#send(worker, { type: 'begin', land, settings });
      this.#workers.push(worker);
    }
  }

  /**
   * @param {Worker} worker
   * @param {ToLandWorker} message
   */
  #send(worker, message) {
    worker.postMessage(message);
  }

  /** The first worker is for grass. Squares go to the others, if there are any. @param {keyof LandAnswers} kind */
  #workersOf(kind) {
    return kind === 'square' && this.#workers.length > 1
      ? this.#workers.slice(1)
      : this.#workers.slice(0, 1);
  }

  /** @param {Worker} worker @param {keyof LandAnswers} kind */
  #load(worker, kind) {
    return [...this.#waiting.values()].filter(one => one.worker === worker && one.kind === kind)
      .length;
  }

  /**
   * Whether another question of this kind may be asked now.
   * @param {keyof LandAnswers} kind
   */
  hasRoom(kind) {
    return this.#workersOf(kind).some(worker => this.#load(worker, kind) < AT_ONCE[kind]);
  }

  /**
   * @template {keyof LandAnswers} Kind
   * @param {Kind} kind
   * @param {LandQuestions[Kind]} at
   * @returns {Promise<LandAnswers[Kind]>}
   */
  ask(kind, ...at) {
    const [worker] = this.#workersOf(kind).sort(
      (a, b) => this.#load(a, kind) - this.#load(b, kind),
    );
    const id = this.#next++;
    return new Promise((resolve, reject) => {
      this.#waiting.set(id, { resolve, reject, kind, worker });
      // A kind and its place belong together, which the checker cannot follow through a variable.
      this.#send(worker, /** @type {ToLandWorker} */ ({ type: kind, id, at }));
    });
  }

  /** @param {Error} reason */
  stop(reason = new Error('The helpers were sent home')) {
    this.#workers.forEach(worker => worker.terminate());
    this.#workers = [];
    this.#waiting.forEach(({ reject }) => reject(reason));
    this.#waiting.clear();
  }
}
