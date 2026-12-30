#!/usr/bin/env node
// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Fails if the engine compiled here is not the one of Open Rails. Engine changes go to Open Rails, not here: see docs/open-rails.md.
//
//   node scripts/check-divergence.mjs

import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dotnet } from './dotnet.mjs';
import { sourceHash } from './upstream.mjs';

export const OFFICIAL = 'https://github.com/openrails/openrails.git';
const slashes = path => path.replaceAll('\\', '/');

/** Every C# file that the engine is compiled from, asked of the build itself, so that no way of leaving one out is missed. */
function compiledFiles(root) {
  const { command, env } = dotnet(root);
  const { Items } = JSON.parse(
    execFileSync(command, ['msbuild', 'src/Core/Core.csproj', '-getItem:Compile'], {
      cwd: root,
      env,
      encoding: 'utf8',
      maxBuffer: 1 << 28,
    }),
  );
  return Items.Compile.map(item => item.FullPath);
}

/** The faults found, as sentences. None means that the engine is that of Open Rails. */
// eslint-disable-next-line max-lines-per-function -- TODO: It goes through one kind of difference after another. Make each a function that returns what it found.
export function divergence(root, { official = OFFICIAL, compiled = compiledFiles } = {}) {
  const faults = [];
  const { repository, commit, sha256, replaced } = JSON.parse(
    readFileSync(join(root, 'upstream', 'replaced-files.json'), 'utf8'),
  );
  const source = join(root, 'upstream', 'openrails');
  const git = (cwd, ...args) => {
    const { status, stdout, stderr, error } = spawnSync('git', args, {
      cwd,
      encoding: 'utf8',
      maxBuffer: 1 << 28,
    });
    return {
      ok: !status && !error,
      text: (stdout ?? '').trim(),
      why: error?.message ?? stderr?.trim(),
    };
  };

  if (repository !== official) {
    faults.push(`The pin names ${repository}. It must name ${official}.`);
  }
  if (!/^[0-9a-f]{40}$/.test(commit)) {
    return [...faults, `The pin must be a whole commit name, not "${commit}".`];
  }

  // GitHub also hands out the commits of forks under the address of the original. So the commit must be in the history of Open Rails' own branch.
  const history = join(root, 'artifacts', 'open-rails-history');
  mkdirSync(history, { recursive: true });
  if (!existsSync(join(history, 'HEAD'))) {
    git(history, 'init', '-q', '--bare', '--object-format=sha1');
  }
  const fetched = git(
    history,
    'fetch',
    '-q',
    '--filter=tree:0',
    '--no-tags',
    official,
    '+HEAD:refs/heads/official',
  );
  if (!fetched.ok) {
    faults.push(
      `The history of Open Rails could not be read, so nothing is proved: ${fetched.why}`,
    );
  } else if (!git(history, 'merge-base', '--is-ancestor', commit, 'refs/heads/official').ok) {
    faults.push(
      `Commit ${commit.slice(0, 7)} is not in the history of Open Rails' default branch.`,
    );
  }

  if (git(source, 'rev-parse', 'HEAD').text !== commit) {
    faults.push(
      `upstream/openrails is not at commit ${commit.slice(0, 7)}. Run node scripts/setup.mjs.`,
    );
  }
  const changed = [
    ...git(source, 'diff', '--name-only', commit, '--', 'Source').text.split('\n'),
    ...git(source, 'ls-files', '--others', '--', 'Source').text.split('\n'),
  ].filter(name => name && !/\/(obj|bin)\//.test(name));
  if (changed.length) {
    faults.push(`These files of Open Rails were changed or added here: ${changed.join(', ')}`);
  }
  if (sourceHash(source) !== sha256) {
    faults.push('The SHA-256 in upstream/replaced-files.json is not that of the source.');
  }

  // What is compiled: every engine file that is not on the list, and beside them only the platform layer.
  const files = new Set(compiled(root).map(file => slashes(relative(root, resolve(root, file)))));
  const listed = new Set(replaced.map(entry => entry.file));
  const engine = 'upstream/openrails/Source/';
  const parts = [
    ...new Set(
      [...files]
        .filter(file => file.startsWith(engine))
        .map(file => file.slice(engine.length).split('/')[0])
        .concat(['Orts.Simulation']),
    ),
  ];
  const all = parts
    .flatMap(part =>
      readdirSync(join(source, 'Source', part), { recursive: true }).map(
        name => `${part}/${slashes(name)}`,
      ),
    )
    .filter(name => name.endsWith('.cs') && !/\/obj\/|(^|\/)AssemblyInfo\.cs$/.test(name));
  const missing = all.filter(name => !files.has(engine + name) && !listed.has(name));
  if (missing.length) {
    faults.push(
      `These engine files are left out, and upstream/replaced-files.json does not say so: ${missing.join(', ')}`,
    );
  }
  const strange = [...files].filter(
    file => !file.startsWith(engine) && !file.startsWith('src/Platform/'),
  );
  if (strange.length) {
    faults.push(
      `These files are compiled into the engine, and are neither Open Rails nor src/Platform: ${strange.join(', ')}`,
    );
  }

  // A type of ours in a namespace of Open Rails would be taken in place of theirs.
  const standIns = new Set(replaced.map(entry => entry.replacedBy).filter(Boolean));
  for (const name of readdirSync(join(root, 'src'), { recursive: true })
    .map(name => `src/${slashes(name)}`)
    .filter(name => name.endsWith('.cs') && !/\/(obj|bin)\//.test(name))) {
    if (
      !standIns.has(name) &&
      /^\s*namespace\s+orts\b/im.test(readFileSync(join(root, name), 'utf8'))
    ) {
      faults.push(
        `${name} declares types in a namespace of Open Rails, and upstream/replaced-files.json does not list it.`,
      );
    }
  }
  return faults;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const faults = divergence(join(dirname(fileURLToPath(import.meta.url)), '..'));
  for (const fault of faults) {
    console.error(`DIVERGES  ${fault}`);
  }
  console.log(
    faults.length
      ? 'Engine changes go to Open Rails, not here. See docs/open-rails.md.'
      : 'The engine is that of Open Rails, unchanged.',
  );
  process.exit(faults.length ? 1 : 0);
}
