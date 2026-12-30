#!/usr/bin/env node
// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Fetches the pinned Open Rails source into upstream/openrails. Needed only to build the engine.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkSource } from './upstream.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { repository, commit } = JSON.parse(
  readFileSync(join(root, 'upstream', 'replaced-files.json'), 'utf8'),
);
const path = 'upstream/openrails';
const git = (args, cwd = root) => {
  console.log(`> git ${args.join(' ')}`);
  if (spawnSync('git', args, { cwd, stdio: 'inherit' }).status) {
    process.exit(1);
  }
};

// Git ignores this folder. It is no submodule, because Trackbed's repository uses SHA-256 and Open Rails uses SHA-1, and Git cannot join the two.
if (!existsSync(join(root, path, '.git'))) {
  git(['init', '-q', '--object-format=sha1', path]);
}
const { stdout: present } = spawnSync('git', ['rev-parse', '-q', '--verify', 'HEAD'], {
  cwd: join(root, path),
  encoding: 'utf8',
});
if (present.trim() !== commit) {
  // The address comes from the pin each time, so that the pin can move to a fork and back.
  git(['fetch', '--depth', '1', repository, commit], join(root, path));
  git(['checkout', '-q', '--detach', commit], join(root, path));
}
checkSource(root);
console.log(`Open Rails ${commit.slice(0, 7)} is in ${path}.`);
