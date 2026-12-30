// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Sounds that take time to get, each fetched or made once: short recordings, and the loops of an engine.

import { LAYERS } from './engine-layers.js';
import { running, RATE } from '../engine-sound.js';

export class Library {
  constructor(context) {
    this.context = context;
    this.recordings = {};
    this.made = new Map();
  }

  /** A recording, fetched once. Null if there is none: everything is heard without them too. */
  recording(name) {
    return (this.recordings[name] ??= (async () => {
      const reply = await fetch(new URL(`../sounds/${name}.wav`, import.meta.url));
      return reply.ok ? this.context.decodeAudioData(await reply.arrayBuffer()) : null;
    })().catch(() => null));
  }

  /** The loops of an engine at four speeds, each as a promise. Engines of one kind share them. */
  loops(sound, revs) {
    const key = JSON.stringify([sound, revs]);
    if (this.made.has(key)) {
      return this.made.get(key);
    }
    const c = this.context;
    const worker =
      c instanceof OfflineAudioContext
        ? null
        : new Worker(new URL('../engine-sound.js', import.meta.url), { type: 'module' });
    const out = [];
    let last = Promise.resolve();
    for (const x of LAYERS) {
      const rpm = revs[0] + (revs[1] - revs[0]) * x;
      last = last
        .then(() =>
          worker
            ? new Promise((done, fail) => {
                worker.onmessage = ({ data }) => done(data);
                worker.onerror = fail;
                worker.postMessage({ sound, revs, rpm });
              })
            : running(sound, revs, rpm),
        )
        .then(loops =>
          loops.map(loop => {
            const buffer = c.createBuffer(1, loop.length, RATE);
            buffer.copyToChannel(loop, 0);
            return buffer;
          }),
        );
      out.push(last);
    }
    last.finally(() => worker?.terminate()).catch(() => {});
    this.made.set(key, out);
    return out;
  }
}
