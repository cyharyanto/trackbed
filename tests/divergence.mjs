// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Proves scripts/check-divergence.mjs on a small made-up Open Rails: it accepts the true source, and refuses each way of changing the engine here.
//
//   node tests/divergence.mjs

import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { divergence } from '../scripts/check-divergence.mjs';
import { sourceHash } from '../scripts/upstream.mjs';

const work = mkdtempSync(join(tmpdir(), 'trackbed-divergence-'));
const official = join(work, 'official');
// Git for Linux takes no bare path as the source of a partial copy, and Git for Windows wants no slash before the drive.
const address = `file://${official.replaceAll('\\', '/')}`;
const engine = 'upstream/openrails/Source/Orts.Simulation';
const git = (cwd, ...args) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const put = (file, text) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
};
const commit = (folder, text) => {
  git(folder, 'add', '.');
  git(
    folder,
    '-c',
    'user.name=test',
    '-c',
    'user.email=test@example.invalid',
    'commit',
    '-qm',
    text,
  );
  return git(folder, 'rev-parse', 'HEAD');
};
mkdirSync(official);
git(official, 'init', '-q', '--object-format=sha1');
git(official, 'config', 'core.autocrlf', 'false');
git(official, 'config', 'uploadpack.allowFilter', 'true');
git(official, 'config', 'uploadpack.allowAnySHA1InWant', 'true');
for (const name of ['Train', 'Brake', 'Script']) {
  put(join(official, `Source/Orts.Simulation/${name}.cs`), `class ${name} { }\n`);
}
const pinned = commit(official, 'engine');
const main = git(official, 'branch', '--show-current');
git(official, 'checkout', '-qb', 'of-a-fork');
appendFileSync(join(official, 'Source/Orts.Simulation/Brake.cs'), '// stronger\n');
const forked = commit(official, 'change');
git(official, 'checkout', '-q', main);

let count = 0;
/** A copy of this project in small, with the given commit of the engine. */
function project(at = pinned) {
  const root = join(work, `project-${++count}`);
  const source = join(root, 'upstream/openrails');
  mkdirSync(source, { recursive: true });
  git(source, 'init', '-q', '--object-format=sha1');
  git(source, 'config', 'core.autocrlf', 'false');
  git(source, 'fetch', '-q', address, at);
  git(source, 'checkout', '-q', '--detach', at);
  put(join(root, 'src/Platform/Script.cs'), 'namespace Orts.Common { class Script { } }\n');
  put(join(root, 'src/Engine/Session.cs'), 'namespace Trackbed.Engine { }\n');
  const pin = {
    repository: address,
    commit: at,
    sha256: sourceHash(source),
    replaced: [{ file: 'Orts.Simulation/Script.cs', replacedBy: 'src/Platform/Script.cs' }],
  };
  return {
    root,
    pin,
    files: [`${engine}/Train.cs`, `${engine}/Brake.cs`, 'src/Platform/Script.cs'],
    rehash() {
      pin.sha256 = sourceHash(source);
    },
  };
}
const cases = [
  ['the true source is accepted', null, () => project()],
  [
    'the pin names a fork',
    /must name/,
    () => {
      const p = project();
      p.pin.repository = 'https://example.invalid/fork.git';
      return p;
    },
  ],
  ['a commit of a fork, under the official address', /not in the history/, () => project(forked)],
  [
    'an edited engine file, with the hash made to match',
    /changed or added/,
    () => {
      const p = project();
      appendFileSync(join(p.root, engine, 'Brake.cs'), '// stronger\n');
      p.rehash();
      return p;
    },
  ],
  [
    'an added engine file, with the hash made to match',
    /changed or added/,
    () => {
      const p = project();
      put(join(p.root, engine, 'Extra.cs'), 'class Extra { }\n');
      p.files.push(`${engine}/Extra.cs`);
      p.rehash();
      return p;
    },
  ],
  [
    'a wrong hash',
    /SHA-256/,
    () => {
      const p = project();
      p.pin.sha256 = '0'.repeat(64);
      return p;
    },
  ],
  [
    'an engine file left out in silence',
    /left out/,
    () => {
      const p = project();
      p.files.splice(1, 1);
      return p;
    },
  ],
  [
    'a file compiled in from elsewhere',
    /neither Open Rails/,
    () => {
      const p = project();
      p.files.push('src/Engine/Session.cs');
      return p;
    },
  ],
  [
    'a type in a namespace of Open Rails',
    /declares types/,
    () => {
      const p = project();
      put(join(p.root, 'src/Platform/Brake.cs'), 'namespace Orts.Simulation { class Brake { } }\n');
      return p;
    },
  ],
];
let failed = 0;
for (const [name, expected, make] of cases) {
  const { root, pin, files } = make();
  put(join(root, 'upstream/replaced-files.json'), JSON.stringify(pin));
  const faults = divergence(root, {
    official: address,
    compiled: () => files.map(file => join(root, file)),
  });
  const right = expected ? faults.some(fault => expected.test(fault)) : !faults.length;
  if (!right) {
    failed++;
  }
  console.log(
    `${right ? 'ok  ' : 'FAIL'} ${name}${right ? '' : `: ${faults.join(' | ') || 'no fault found'}`}`,
  );
}
rmSync(work, { recursive: true, force: true });
console.log(`${cases.length - failed} of ${cases.length}`);
process.exit(failed ? 1 : 0);
