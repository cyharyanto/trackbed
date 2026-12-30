#!/usr/bin/env node
// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Removes what `make` builds, and nothing that had to be fetched.

import { rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
for (const folder of ['dist', 'content', 'artifacts/browser']) {
  rmSync(join(root, folder), { recursive: true, force: true });
  console.log(`Removed ${folder}/`);
}
