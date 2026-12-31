// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Opens the built engine from dist/engine in Node.js, for tools and tests that need no page and no .NET SDK.

// @ts-check

/** @import { Answer, Bridge, JsonAnswers, NamedState, RosterVehicle, SessionOptions, StateField, VehicleField, VehicleNumbers } from '../../types/engine.ts' */

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { readBeside } from '../../web/beside.js';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/**
 * Who waits for an answer. value is any, because the answers to all kinds of questions pass here. call() says what each one is.
 * @typedef {{ resolve: (value: any) => void, reject: (error: Error) => void }} Waiting
 */

export class EngineSession {
  #content;
  #worker;
  /** @type {Map<number, Waiting>} */
  #waiting = new Map();
  #next = 0;
  /** @type {Error | null} */
  #dead = null;

  constructor(
    content = join(root, 'content'),
    runtime = join(root, 'dist', 'engine', '_framework', 'dotnet.js'),
  ) {
    if (!existsSync(runtime)) {
      throw new Error(`The built engine is missing: ${runtime}. Build it with: make`);
    }
    this.#content = resolve(content);
    this.#worker = new Worker(new URL('./engine-worker.mjs', import.meta.url), {
      workerData: { runtime: resolve(runtime), content: resolve(content) },
      stdout: true,
      stderr: true,
    });
    this.#worker.on('message', ({ id, value, error }) => {
      // The thread answers only what was asked.
      const { resolve, reject } = /** @type {Waiting} */ (this.#waiting.get(id));
      this.#waiting.delete(id);
      error === undefined ? resolve(value) : reject(new Error(error));
    });
    const end = (/** @type {Error} */ error) => {
      this.#dead ??= error;
      for (const { reject } of this.#waiting.values()) {
        reject(this.#dead);
      }
      this.#waiting.clear();
    };
    this.#worker.on('error', end);
    this.#worker.on('exit', () => end(new Error('The engine stopped.')));
  }

  /**
   * Calls one function of the engine interface, in src/Hosts/Browser/Program.cs.
   * @template {keyof Bridge} Name
   * @param {Name} name
   * @param {Parameters<Bridge[Name]>} args
   * @returns {Promise<Answer<Name>>}
   */
  call(name, ...args) {
    if (this.#dead) {
      return Promise.reject(this.#dead);
    }
    return new Promise((resolve, reject) => {
      const id = this.#next++;
      this.#waiting.set(id, { resolve, reject });
      this.#worker.postMessage({ id, name, args });
    });
  }

  /**
   * @param {SessionOptions} options
   * @param {Uint8Array | null} saved what `save` gave, to go on with that drive
   */
  async start(options, saved = null) {
    const chosen = JSON.stringify({ ...options, activity: options.activity || undefined });
    await (saved ? this.call('Resume', chosen, saved) : this.call('Start', chosen));
    this.fields = /** @type {StateField[]} */ ((await this.call('StateFields')).split(','));
    this.vehicleFields = /** @type {VehicleField[]} */ (
      (await this.call('VehicleFields')).split(',')
    );
    return this;
  }

  /** The whole drive as it stands. Give it to start() of a new session, with the same options. */
  async save() {
    return Uint8Array.from(await this.call('Save'));
  }

  /**
   * What a function that answers in JSON says.
   * @template {keyof JsonAnswers} Name
   * @param {Name} name
   * @returns {Promise<JsonAnswers[Name]>}
   */
  async json(name) {
    // Each of them takes nothing and gives text, as this one does.
    return JSON.parse(await this.call(/** @type {'Railway'} */ (name)));
  }

  /**
   * The vehicles, each with what its content says about its sound and its look, as the page has them.
   * @returns {Promise<RosterVehicle[]>}
   */
  async roster() {
    const trains = join(this.#content, 'TRAINS', 'TRAINSET');
    const paths = existsSync(trains) ? readdirSync(trains, { recursive: true }).map(String) : [];
    return (await this.json('Roster')).map(
      readBeside(paths, path => readFileSync(join(trains, path), 'utf8')),
    );
  }

  /** The numbers of State() by name, with a list of vehicles. */
  async state() {
    // start() has set the names.
    const fields = /** @type {StateField[]} */ (this.fields);
    const vehicleFields = /** @type {VehicleField[]} */ (this.vehicleFields);
    return named(await this.call('State'), fields, vehicleFields);
  }

  close() {
    this.#dead ??= new Error('The session is closed.');
    return this.#worker.terminate();
  }
}

/**
 * @param {ArrayLike<number>} values
 * @param {StateField[]} fields
 * @param {VehicleField[]} vehicleFields
 * @returns {NamedState}
 */
export function named(values, fields, vehicleFields) {
  // The lines below fill in every name.
  const state = /** @type {NamedState} */ ({});
  const size = vehicleFields.length;
  fields.forEach((name, i) => {
    state[name] = values[i];
  });
  state.vehicles = [];
  for (let at = fields.length; at + size <= values.length; at += size) {
    const numbers = vehicleFields.map((name, k) => [name, values[at + k]]);
    state.vehicles.push(/** @type {VehicleNumbers} */ (Object.fromEntries(numbers)));
  }
  return state;
}

/**
 * Runs jobs side by side, a few at a time, and keeps their order.
 * @template T
 * @param {(() => Promise<T>)[]} jobs
 * @returns {Promise<T[]>}
 */
export async function together(jobs, limit = 4) {
  const results = new Array(jobs.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, jobs.length) }, async () => {
      while (next < jobs.length) {
        const i = next++;
        results[i] = await jobs[i]();
      }
    }),
  );
  return results;
}
