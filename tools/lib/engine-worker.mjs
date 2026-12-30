// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Runs one engine session in a thread of its own. Open Rails keeps shared static state, so each session needs a
// fresh runtime, and a thread is the cheapest way to get one. See engine.mjs for the side that asks.

import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parentPort, workerData } from 'node:worker_threads';

const { runtime, content } = workerData;
const files = new Map();
(function walk(folder) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) {
      walk(path);
    } else {
      files.set(relative(content, path).replaceAll('/', '\\').toLowerCase(), path);
    }
  }
})(content);

let bridge;
const ready = (async () => {
  const { dotnet } = await import(pathToFileURL(runtime));
  const { getAssemblyExports, getConfig, runMain, setModuleImports } = await dotnet.create();
  setModuleImports('trackbed', {
    readFile: path => new Uint8Array(readFileSync(files.get(path.toLowerCase()))),
  });
  await runMain();
  bridge = (await getAssemblyExports(getConfig().mainAssemblyName)).Bridge;
  bridge.AddFiles([...files.keys()]);
})();

// Many steps in one message keep long drives fast: `drive` runs a small policy inside the thread.
const { drive } = await import('./drive.mjs');

parentPort.on('message', async ({ id, name, args }) => {
  try {
    await ready;
    const value = name === 'drive' ? drive(bridge, ...args) : bridge[name](...args);
    parentPort.postMessage({ id, value: ArrayBuffer.isView(value) ? Array.from(value) : value });
  } catch (error) {
    parentPort.postMessage({ id, error: String(error?.message ?? error) });
  }
});
