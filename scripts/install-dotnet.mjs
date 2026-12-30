#!/usr/bin/env node
// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Puts the .NET SDK and its WebAssembly tools into .dotnet/, which Git ignores. Nothing else on the computer changes. For
// computers that have no SDK, such as the ones that build a site for Cloudflare. It uses the installer of Microsoft:
// https://learn.microsoft.com/dotnet/core/tools/dotnet-install-script

import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dotnet, ownFolder } from './dotnet.mjs';
import { run } from './run.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const windows = process.platform === 'win32';
const { version } = JSON.parse(readFileSync(join(root, 'global.json'), 'utf8')).sdk;
const channel = version.split('.').slice(0, 2).join('.');

function hasTools() {
  const { command, env } = dotnet(root);
  const { status, stdout } = spawnSync(command, ['workload', 'list'], {
    cwd: root,
    env,
    encoding: 'utf8',
  });
  return status === 0 && stdout.includes('wasm-tools');
}

async function installSdk() {
  const name = windows ? 'dotnet-install.ps1' : 'dotnet-install.sh';
  const response = await fetch(`https://dot.net/v1/${name}`);
  if (!response.ok) {
    throw new Error(`The installer of .NET cannot be fetched: ${response.status}`);
  }
  const script = join(root, 'artifacts', name);
  mkdirSync(dirname(script), { recursive: true });
  writeFileSync(script, await response.text());
  if (windows) {
    const policy = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script];
    run('powershell', [...policy, '-Channel', channel, '-InstallDir', ownFolder(root), '-NoPath']);
  } else {
    run('bash', [script, '--channel', channel, '--install-dir', ownFolder(root), '--no-path']);
  }
}

if (hasTools()) {
  console.log('The .NET SDK and its WebAssembly tools are there.');
} else {
  await installSdk();
  const { command, env } = dotnet(root);
  run(command, ['workload', 'install', 'wasm-tools'], { cwd: root, env });
}
