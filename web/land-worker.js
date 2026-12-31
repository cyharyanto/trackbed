// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Works out land away from the page, on another core of the processor, so that a busy page cannot make grass come late, and growing cannot hold
// up a picture. It is told once what the land is like, and then answers one question after the other. view/land/helpers.js asks them.

// @ts-check

/** @import { FromLandWorker, ToLandWorker } from '../types/messages.ts' */

import { Grower } from './view/land/grower.js';
import { landFrom } from './view/land/snapshot.js';

/** @type {Grower | null} */
let grower = null;

/**
 * Runs a generator to its end. In the page it would pause for the next picture. Here nobody waits.
 * @template T
 * @param {Generator<unknown, T>} steps
 * @returns {T}
 */
function finish(steps) {
  for (;;) {
    const { value, done } = steps.next();
    if (done) {
      return value;
    }
  }
}

/**
 * The memory of all lists of numbers in an answer. It is handed over and not copied.
 * @param {unknown} value
 * @param {Set<ArrayBuffer>} found
 * @returns {Set<ArrayBuffer>}
 */
function buffersOf(value, found = new Set()) {
  if (ArrayBuffer.isView(value)) {
    found.add(/** @type {ArrayBuffer} */ (value.buffer));
  } else if (value && typeof value === 'object') {
    Object.values(value).forEach(part => buffersOf(part, found));
  }
  return found;
}

/** @param {FromLandWorker} answer */
const reply = answer => postMessage(answer, [...buffersOf(answer)]);

addEventListener('message', (/** @type {MessageEvent<ToLandWorker>} */ { data }) => {
  if (data.type === 'begin') {
    grower = new Grower(landFrom(data.land), data.settings);
    return;
  }
  if (!grower) {
    throw new Error('The land worker was asked before it knew the land');
  }
  const { id } = data;
  if (data.type === 'square') {
    reply({ id, type: 'square', value: finish(grower.square(...data.at)) });
  } else if (data.type === 'cell') {
    reply({ id, type: 'cell', value: grower.cell(...data.at) });
  } else {
    reply({ id, type: 'patch', value: finish(grower.patch(...data.at)) });
  }
});
