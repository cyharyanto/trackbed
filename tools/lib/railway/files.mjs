// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Writes files into the content folder. The same input always gives the same files, and a file is only touched when it changes.

import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';

export let root = null;
export const written = new Set();

/** Chooses the content folder that everything below writes into. */
export function writeInto(folder) {
  root = folder;
}

// A file is only touched when it changes, so that a test may read the folder while the railways are made again.
export function keep(file, data) {
  written.add(file);
  if (!existsSync(file) || !readFileSync(file).equals(data)) {
    writeFileSync(file, data);
  }
}

/** Removes what an earlier build left in these folders and this one did not write. */
export function sweepOld(...folders) {
  const walk = folder => {
    if (existsSync(folder)) {
      for (const name of readdirSync(folder)) {
        const path = join(folder, name);
        if (statSync(path).isDirectory()) {
          walk(path);
          if (!readdirSync(path).length) {
            rmSync(path, { recursive: true });
          }
        } else if (!written.has(path)) {
          rmSync(path);
        }
      }
    }
  };
  folders.forEach(folder => walk(join(root, folder)));
}

export function write(path, kind, text) {
  const file = join(root, path);
  mkdirSync(dirname(file), { recursive: true });
  if (!kind) {
    return keep(file, Buffer.from(text + '\n'));
  }
  const body = `SIMISA@@@@@@@@@@${kind}\n\n${text.trim()}\n`.replace(/\n/g, '\r\n');
  keep(file, Buffer.from('\ufeff' + body, 'utf16le'));
}
/** A number as text, without needless digits. */
export const n = (value, digits = 5) => String(Number(value.toFixed(digits)) + 0);
