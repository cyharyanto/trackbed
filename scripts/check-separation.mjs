// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Content and program are apart: no program knows a railway, landscape, vehicle, look or sound of template/ by its name. So content can change, and
// live elsewhere, without a change to the program. Tests may name them, because they have to drive something.
//
//   node scripts/check-separation.mjs

import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PROGRAM = ['web', 'src', 'tools', 'scripts'];
const NOT_OURS = /(^|[\\/])(vendor|assets|assets-high|bin|obj)[\\/]/;
const READ = /\.(js|mjs|cs|html|css)$/;

const filesIn = kind =>
  readdirSync(join(root, 'template', kind)).filter(file => file.endsWith('.json'));

/** Names that can only mean one thing. A sound called "rain" is also a word, so of the file names only those of several parts count. */
function namesOfContent() {
  const railways = filesIn('railways').map(file =>
    JSON.parse(readFileSync(join(root, 'template', 'railways', file), 'utf8')),
  );
  const files = ['railways', 'vehicles', 'looks', 'climates', 'sounds', 'couplings'].flatMap(
    filesIn,
  );
  return [
    ...railways.flatMap(({ id, name }) => [id, name]),
    ...files.map(file => file.slice(0, -'.json'.length)).filter(name => name.includes('-')),
  ];
}

const names = [...new Set(namesOfContent())];
const wanted = new RegExp(`(?<![\\w-])(${names.join('|')})(?![\\w-])`, 'i');
let faults = 0;
for (const folder of PROGRAM) {
  for (const file of readdirSync(join(root, folder), { recursive: true })) {
    if (!READ.test(file) || NOT_OURS.test(file)) {
      continue;
    }
    const lines = readFileSync(join(root, folder, file), 'utf8').split('\n');
    lines.forEach((line, i) => {
      const [found] = line.match(wanted) ?? [];
      if (found) {
        faults++;
        console.error(
          `${folder}/${file.replaceAll('\\', '/')}:${i + 1} names "${found}", which is content of template/`,
        );
      }
    });
  }
}
console.log(
  faults ? `${faults} faults` : `The program knows none of the ${names.length} names of content.`,
);
process.exitCode = faults ? 1 : 0;
