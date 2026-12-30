// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Checks that a wrong look file is refused with a message that says what to change, and that every look in template/looks is right.
//
//   node tests/looks.mjs

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { root } from '../tools/lib/engine.mjs';
import { readBeside } from '../web/beside.js';
import { inFull } from '../web/likes.js';
import { faults } from '../web/view/vehicle/format.js';

const folder = join(root, 'template', 'looks');
const looks = Object.fromEntries(
  readdirSync(folder).map(file => [
    file.slice(0, -5),
    JSON.parse(readFileSync(join(folder, file), 'utf8')),
  ]),
);
let failed = 0;
const ok = (what, right, found = '') => {
  console.log(`${right ? 'ok    ' : 'FAILED'} ${what}${right ? '' : `: ${found}`}`);
  if (!right) {
    failed++;
  }
};
for (const name of Object.keys(looks)) {
  const found = faults(inFull(name, looks, 'look'));
  ok(`${name} is right`, !found.length, found.join('; '));
}

const good = () => ({
  paints: { red: { colour: '#aa2211' } },
  parts: [{ part: 'box', paint: 'red', size: [1, 1, 1], at: [0, 1, 0] }],
  bogies: { kind: 'cast', at: [-1, 1], spread: 1, under: 0.8 },
});
ok('a small look is right', !faults(good()).length, faults(good()).join('; '));
const wrong = [
  [
    'a part that does not exist',
    look => {
      look.parts[0].part = 'wing';
    },
    /no such part.*box/,
  ],
  [
    'a paint that does not exist',
    look => {
      look.parts[0].paint = 'blue';
    },
    /no paint called blue/,
  ],
  [
    'a word that is missing',
    look => {
      delete look.parts[0].size;
    },
    /needs size: three numbers/,
  ],
  [
    'a word that nothing knows',
    look => {
      look.parts[0].colour = 'red';
    },
    /nothing is known about colour/,
  ],
  [
    'a number that is a text',
    look => {
      look.parts[0].at = ['0', 1, 0];
    },
    /at must be three numbers/,
  ],
  [
    'a colour by name',
    look => {
      look.paints.red.colour = 'red';
    },
    /paint red needs a colour/,
  ],
  [
    'a plate that does not exist',
    look => {
      look.parts[0] = { part: 'plate', paint: 'red', name: 'gate', size: [1, 1], at: [0, 1, 0] };
    },
    /no plate called gate/,
  ],
  [
    'a number without a pattern',
    look => {
      look.parts[0] = { part: 'text', paint: 'red', text: '{number}', height: 1, at: [0, 1, 0] };
    },
    /numbers does not have number/,
  ],
  [
    'no bogies',
    look => {
      delete look.bogies;
    },
    /bogies is missing/,
  ],
];
for (const [what, spoil, message] of wrong) {
  const look = good();
  spoil(look);
  const found = faults(look).join('; ');
  ok(`refused: ${what}`, message.test(found), found || 'accepted');
}

const said = [];
const files = {
  'SET\\Engine.trackbed-look.json': '{"parts":[]}',
  'SET/engine.trackbed-sound.json': '{"engine":"x"}',
  'SET/other.trackbed-look.json': '{oops',
};
const described = readBeside(
  Object.keys(files),
  path => files[path],
  message => said.push(message),
);
const engine = described({ name: 'engine' });
ok(
  'a vehicle gets what lies beside its file, whatever the letters or slashes',
  engine.look?.parts && engine.sound?.engine === 'x',
);
ok(
  'a file that cannot be read is named, and the vehicle goes without',
  said.length === 1 && /other/.test(said[0]) && !described({ name: 'other' }).look,
);
console.log(failed ? `${failed} failed` : 'all ok');
process.exitCode = failed ? 1 : 0;
