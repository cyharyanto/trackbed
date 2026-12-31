#!/usr/bin/env node
// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Compiles the simulation to WebAssembly, into artifacts/browser/. `make engine` runs it when it is needed.
//
//   node scripts/build-engine.mjs
//   node scripts/build-engine.mjs --quick   leave the program to the interpreter: a faster build, and steps four to five times slower

import { createHash } from 'node:crypto';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dotnet } from './dotnet.mjs';
import { run } from './run.mjs';
import { checkSource } from './upstream.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'artifacts', 'browser');
const { commit, pin, replaced } = JSON.parse(
  readFileSync(join(root, 'upstream', 'replaced-files.json'), 'utf8'),
);

/** Each replaced Open Rails file is pinned by its hash, so a new version cannot change one unnoticed. */
function checkReplacements() {
  const source = join(root, 'upstream', 'openrails', 'Source');
  const hashOf = file =>
    createHash('sha256')
      .update(readFileSync(join(source, file), 'utf8').replaceAll('\r\n', '\n'))
      .digest('hex');
  const changed = replaced.filter(({ file, sha256 }) => hashOf(file) !== sha256);
  if (changed.length) {
    console.error(
      `These Open Rails files differ from ${pin}. Review their replacements in src/Platform, then update upstream/replaced-files.json:\n  ${changed.map(c => c.file).join('\n  ')}`,
    );
    process.exit(1);
  }
}

checkSource(root);
checkReplacements();
rmSync(out, { recursive: true, force: true });
const { command, env } = dotnet(root);
// What an earlier build left behind may belong to the other way of building, and then stops the engine at the start of a drive.
rmSync(join(root, 'src', 'Hosts', 'Browser', 'obj'), { recursive: true, force: true });
const ahead = process.argv.includes('--quick') ? [] : ['-p:Aot=true'];
run(command, ['publish', 'src/Hosts/Browser', '-c', 'Release', '-o', out, ...ahead], {
  cwd: root,
  env,
});
// Make compares the age of this file with that of the sources.
writeFileSync(join(out, 'built.txt'), `Open Rails ${commit}\n`);
