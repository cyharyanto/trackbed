#!/usr/bin/env node
// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Records a scripted drive with the page's own sound, faster than real time, into test-results/sound/, to listen to.
// It also checks that nothing clips, that work is louder than rest, that horn and whistle are heard, and that the revs heard are
// the revs of the engine: the lines in the spectrum of a two-stroke stand one turn apart, those of a four-stroke half a turn.
//
//   node tests/sound.mjs

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { root } from '../tools/lib/engine.mjs';
import { openBrowser } from './browser.mjs';
import { bandsInTime } from './sound/bands-in-time.mjs';
import { air } from './sound/air.mjs';
import { beats } from './sound/beats.mjs';
import { choosing } from './sound/choosing.mjs';
import { pure } from './sound/clicks.mjs';
import { cost } from './sound/cost.mjs';
import { drives } from './sound/drives.mjs';
import { revs } from './sound/engine-speed.mjs';
import { highNotes } from './sound/high-notes.mjs';
import { others } from './sound/others.mjs';
import { passing } from './sound/passing.mjs';
import { rain } from './sound/rain.mjs';
import { measured } from './sound/recordings.mjs';
import { rolling } from './sound/wheels.mjs';

const browser = await openBrowser();
const out = join(root, 'test-results', 'sound');
mkdirSync(out, { recursive: true });
let failed = 0;
const check = (good, text) => {
  console.log(`${good ? 'ok    ' : 'FAILED'} ${text}`);
  if (!good) {
    failed++;
  }
};
const open = async () => {
  const page = await browser.context.newPage();
  await page.goto(browser.url);
  return page;
};

const tools = { open, check, out };

// Pages side by side: the parts do not depend on each other.
try {
  const parts = [
    air,
    revs,
    drives,
    passing,
    others,
    pure,
    rolling,
    choosing,
    measured,
    beats,
    bandsInTime,
    rain,
    highNotes,
  ];
  await Promise.all(parts.map(part => part(tools)));
  await cost(tools);
} finally {
  await browser.close();
}
process.exitCode = failed ? 1 : 0;
