// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Proves that upstream/openrails is the pinned Open Rails source, whole and unmodified. Git names that source by SHA-1. This adds a SHA-256.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** One SHA-256 for all of the source that is compiled: of a list with the hash and the name of every file, in order. An added file counts. Line ends are left out of account, because Git may change them. */
export function sourceHash(folder) {
  const names = execFileSync(
    'git',
    ['ls-files', '-z', '--cached', '--others', '--exclude-standard', 'Source'],
    { cwd: folder, encoding: 'utf8', maxBuffer: 1 << 26 },
  )
    .split('\0')
    .filter(Boolean)
    .sort();
  const all = createHash('sha256');
  for (const name of names) {
    const file = existsSync(join(folder, name)) ? readFileSync(join(folder, name)) : 'missing';
    all.update(
      `${createHash('sha256')
        .update(
          file.includes('\r\n')
            ? Buffer.from(file.toString('latin1').replaceAll('\r\n', '\n'), 'latin1')
            : file,
        )
        .digest('hex')} ${name}\n`,
    );
  }
  return all.digest('hex');
}

/** Stops with a message if the source is not what upstream/replaced-files.json names. */
export function checkSource(root) {
  const { commit, sha256 } = JSON.parse(
    readFileSync(join(root, 'upstream', 'replaced-files.json'), 'utf8'),
  );
  const found = sourceHash(join(root, 'upstream', 'openrails'));
  if (found === sha256) {
    return;
  }
  console.error(
    `upstream/openrails is not Open Rails ${commit.slice(0, 7)}: its SHA-256 is ${found}, not ${sha256}. Remove changes to it, or run node scripts/setup.mjs.`,
  );
  process.exit(1);
}
