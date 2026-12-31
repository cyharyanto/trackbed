#!/usr/bin/env node
// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Checks how our C# is laid out, with Microsoft's own formatter, dotnet format. The rules are in src/.editorconfig. Open Rails keeps its own layout.
//
//   node scripts/check-csharp.mjs           names each place that breaks a rule
//   node scripts/check-csharp.mjs --fix     repairs them
//   node scripts/check-csharp.mjs --prove   checks, and shows that crowded lines and missing brackets are found

import { spawnSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dotnet } from './dotnet.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Each way to look: what it looks for, and the words for dotnet format. Brackets need a project, and layout only the folder. */
const LOOKS = [
  { what: 'layout', words: ['whitespace', 'src', '--folder'] },
  { what: 'brackets', words: ['style', 'src/Style/Style.csproj', '--severity', 'error'] },
];

/** Runs the formatter once. Gives the faults as lines of text. */
function look({ what, words }, isFixing) {
  const { command, env } = dotnet(root);
  const how = isFixing ? [] : ['--verify-no-changes'];
  const { status, stdout, stderr, error } = spawnSync(command, ['format', ...words, ...how], {
    cwd: root,
    env,
    encoding: 'utf8',
  });
  const text = `${stdout ?? ''}${stderr ?? ''}`;
  const faults = text.split(/\r?\n/).filter(line => /\.cs\(\d+,\d+\): error/.test(line));
  if (status && !faults.length) {
    const why = error?.message ?? text.trim();
    throw new Error(
      `The ${what} of the C# could not be checked. Is .NET 10 here? Run make tools.\n${why}`,
    );
  }
  // Each line ends with the name of the project, which says nothing here.
  return faults.map(line => line.replace(`${root}`, '').replace(/ \[[^\]]*\]$/, ''));
}

const faultsNow = () => [...new Set(LOOKS.flatMap(way => look(way, false)))];

/** Two deliberate faults in a file of their own, in the part where warnings of the compiler are silenced. */
function prove() {
  const file = join(root, 'src', 'Platform', 'Crooked.cs');
  const crooked = `namespace Trackbed.Platform
{
    static class Crooked
    {
        static int Half(int value)
        {
            var half = value / 2; half += 0;
            if (half > 1)
                return half;
            return 1;
        }
    }
}
`;
  try {
    writeFileSync(file, crooked);
    const found = faultsNow().filter(line => line.includes('Crooked.cs'));
    return [
      ['two statements on one line', found.some(line => line.includes('(7,'))],
      ['an if without brackets', found.some(line => line.includes('(8,'))],
    ];
  } finally {
    rmSync(file);
  }
}

if (process.argv.includes('--fix')) {
  // Brackets first, because they make new lines that the layout puts straight.
  [...LOOKS].reverse().forEach(way => look(way, true));
}
const faults = faultsNow();
faults.forEach(line => console.error(line));
const proofs = process.argv.includes('--prove') ? prove() : [];
proofs.forEach(([what, isFound]) => console.log(`${isFound ? 'ok  ' : 'FAIL'} ${what}`));
if (faults.length) {
  console.error('Run npm run format to repair these.');
} else {
  console.log('All C# of our own keeps to its layout.');
}
process.exit(faults.length || proofs.some(([, isFound]) => !isFound) ? 1 : 0);
