// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Opens the built engine from dist/engine in Node.js, for tools and tests that need no page and no .NET SDK.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { readBeside } from '../../web/beside.js';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

export class EngineSession {
  #content;
  #worker;
  #waiting = new Map();
  #next = 0;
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
      const { resolve, reject } = this.#waiting.get(id);
      this.#waiting.delete(id);
      error === undefined ? resolve(value) : reject(new Error(error));
    });
    const end = error => {
      this.#dead ??= error;
      for (const { reject } of this.#waiting.values()) {
        reject(this.#dead);
      }
      this.#waiting.clear();
    };
    this.#worker.on('error', end);
    this.#worker.on('exit', () => end(new Error('The engine stopped.')));
  }

  /** Calls one function of the engine interface, in src/Hosts/Browser/Program.cs. */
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

  /** options: see SessionOptions.FromJson. saved: what `save` gave, to go on with that drive. */
  async start(options, saved = null) {
    const chosen = JSON.stringify({ ...options, activity: options.activity || undefined });
    await (saved ? this.call('Resume', chosen, saved) : this.call('Start', chosen));
    this.fields = (await this.call('StateFields')).split(',');
    this.vehicleFields = (await this.call('VehicleFields')).split(',');
    return this;
  }

  /** The whole drive as it stands. Give it to start() of a new session, with the same options. */
  async save() {
    return Uint8Array.from(await this.call('Save'));
  }

  async json(name) {
    return JSON.parse(await this.call(name));
  }

  /** The vehicles, each with what its content says about its sound and its look, as the page has them. */
  async roster() {
    const trains = join(this.#content, 'TRAINS', 'TRAINSET');
    const paths = existsSync(trains) ? readdirSync(trains, { recursive: true }).map(String) : [];
    return (await this.json('Roster')).map(
      readBeside(paths, path => readFileSync(join(trains, path), 'utf8')),
    );
  }

  /** The numbers of State() by name, with a list of vehicles. */
  async state() {
    return named(await this.call('State'), this.fields, this.vehicleFields);
  }

  close() {
    this.#dead ??= new Error('The session is closed.');
    return this.#worker.terminate();
  }
}

export function named(values, fields, vehicleFields) {
  const state = {};
  const size = vehicleFields.length;
  fields.forEach((name, i) => {
    state[name] = values[i];
  });
  state.vehicles = [];
  for (let at = fields.length; at + size <= values.length; at += size) {
    state.vehicles.push(Object.fromEntries(vehicleFields.map((name, k) => [name, values[at + k]])));
  }
  return state;
}

/** Runs jobs side by side, a few at a time, and keeps their order. */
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
