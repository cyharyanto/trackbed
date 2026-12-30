// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Runs another program and shows what it prints. If it fails, this one stops too.

import { spawnSync } from 'node:child_process';

export function run(command, args, options = {}) {
  console.log(`> ${command} ${args.join(' ')}`);
  const { error, status } = spawnSync(command, args, { stdio: 'inherit', ...options });
  // A program that was stopped from outside, or that crashed, has no status at all.
  if (error || status !== 0) {
    console.error(error?.message ?? `${command} failed`);
    process.exit(1);
  }
}
