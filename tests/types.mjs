// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Proves scripts/check-types.mjs: it accepts the project as it is, and names each fault that is put into a copy of it in memory. Nothing on the disk is
// changed. The first ones really happened here.
//
//   node tests/types.mjs [words in an example's name]

// @ts-check

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { typeFaults } from '../scripts/check-types.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const RAILWAY = 'template/railways/wattle-creek.json';
const LANDSCAPE = 'template/climates/dry-gum-country.json';

/**
 * The text of a file with one place changed. A place that is not there any more must not make an example pass.
 * @param {string} path
 * @param {string | RegExp} from
 * @param {string} to
 */
function broken(path, from, to) {
  const text = readFileSync(join(root, path), 'utf8');
  const after = text.replace(from, to);
  if (after === text) {
    throw new Error(`${path} has no ${from} to break`);
  }
  return { [path]: after };
}

/** @type {[name: string, expected: RegExp | null, changed: () => Record<string, string>][]} */
const examples = [
  ['the project as it is', null, () => ({})],
  [
    'a town without the place of its main street, which once made every farm and house vanish',
    /wattle-creek\.json.*'along' is missing.*'Town'/,
    () => broken(RAILWAY, /,\s*"along": -55/, ''),
  ],
  [
    'a call of a function that a class does not have, which once stopped every drive',
    /example\.js:5: Property 'live' does not exist on type 'Structures'/,
    () => ({
      'web/view/example.js': `// @ts-check
/** @import { Structures } from './structures.js' */
/** @param {Structures} structures */
export function draw(structures) {
  structures.live(0.1);
}
`,
    }),
  ],
  [
    'a name that the state of the engine does not have',
    /lineside\.js:\d+: Property 'clock' does not exist on type 'State'/,
    () => broken('web/view/camera/lineside.js', 'state.time', 'state.clock'),
  ],
  [
    'a number of the state under another name in C#',
    /StateReport\.cs: engineRevs is missing in StateNumbers/,
    () => broken('src/Engine/StateReport.cs', '"engineSpeed"', '"engineRevs"'),
  ],
  [
    'a function of the engine under another name in C#',
    /Bridge has Joints, which src\/Hosts\/Browser\/Program\.cs does not have/,
    () => broken('src/Hosts/Browser/Program.cs', ' Joints()', ' Seams()'),
  ],
  [
    'a message that nobody knows',
    /engine-worker\.js:\d+: Argument of type '"signal"'/,
    () => broken('web/engine-worker.js', "say('signals'", "say('signal'"),
  ],
  [
    'a message with the wrong thing in it',
    /engine-worker\.js:\d+: Argument of type 'string' is not assignable to parameter of type 'number\[\]'/,
    () =>
      broken('web/engine-worker.js', "say('signals', numbers(signals))", "say('signals', signals)"),
  ],
  [
    'a command that the engine does not know',
    /drive\.mjs:\d+: Argument of type '"brake"'/,
    () => broken('tools/lib/drive.mjs', "'trainBrake'", "'brake'"),
  ],
  [
    'a rule of growth without the words that it needs',
    /dry-gum-country\.json.*'thicket' is missing.*'WoodRule'/,
    () => broken(LANDSCAPE, '"thicket": [0.02, 0.3],', ''),
  ],
  [
    'a word of a landscape with a slip of the pen',
    /dry-gum-country\.json, at "telegraf".*does not exist in type 'Verge'/,
    () => broken(LANDSCAPE, '"telegraph": {', '"telegraf": {'),
  ],
  [
    'null where a landscape must have something',
    /dry-gum-country\.json, at "hills": null.*'null' is not assignable/,
    () => broken(LANDSCAPE, /"hills": \{[^}]*\}/, '"hills": null'),
  ],
  [
    'a step of the track with a word in the place of a number',
    /wattle-creek\.json, at .*'string' is not assignable to type 'number'/,
    () => broken(RAILWAY, '["straight", 120]', '["straight", "120"]'),
  ],
  [
    'a word that the check at run time asks for, and the type does not have',
    /climate\.js:\d+: Type '"thickness"' is not assignable/,
    () => broken('web/view/land/climate.js', "'thicket'", "'thickness'"),
  ],
  [
    'a kind of tree that the check at run time does not know',
    /climate\.js:\d+: Property 'bush' is missing/,
    () =>
      broken(
        'types/content.ts',
        'export type Tree = LimbTree | PalmTree;',
        "export type Tree = LimbTree | PalmTree | (TreeSizes & { form: 'bush' });",
      ),
  ],
  [
    'a file that quietly stops being checked',
    /random\.js: tsconfig\.json lists it/,
    () => broken('web/view/random.js', '// @ts-check\n', ''),
  ],
  [
    'a checked file that nobody lists',
    /space\.js: it says "\/\/ @ts-check" and is missing in tsconfig\.json/,
    () => broken('web/view/space.js', /^/, '// @ts-check\n'),
  ],
];

const wanted = process.argv[2] ?? '';
const chosen = examples.filter(([name]) => name.includes(wanted));
let failed = 0;
for (const [name, expected, changed] of chosen) {
  const faults = typeFaults({ changed: changed() });
  const right = expected ? faults.some(fault => expected.test(fault)) : !faults.length;
  if (!right) {
    failed++;
  }
  const said = faults.join(' | ').slice(0, 600) || 'no fault found';
  console.log(`${right ? 'ok  ' : 'FAIL'} ${name}${right ? '' : `: ${said}`}`);
}
console.log(`${chosen.length - failed} of ${chosen.length}`);
process.exitCode = failed ? 1 : 0;
