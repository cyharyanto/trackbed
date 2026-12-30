// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The first screen offers what the index says. This checks that the engine finds the same trains, ways, activities and timetables in the files.
//
//   node tests/offers.mjs

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { EngineSession, root } from '../tools/lib/engine.mjs';

const { railways } = JSON.parse(readFileSync(join(root, 'content', 'index.json'), 'utf8'));
const byFile = list => [...list].sort((a, b) => a.file.localeCompare(b.file));
const engine = new EngineSession();
await engine.call('PrepareScenery');
const { trains } = JSON.parse(await engine.call('Offered'));
let failed = false;
for (const { route, offer } of railways) {
  const found = { trains, ...JSON.parse(await engine.call('Runs', route)) };
  for (const kind of ['trains', 'paths', 'activities', 'timetables']) {
    const offered = byFile(offer[kind]);
    // The engine sees the trains of all railways, and also the ways by the loops on a line without loops.
    const known = byFile(found[kind].filter(({ file }) => offered.some(one => one.file === file)));
    const same = isDeepStrictEqual(offered, known);
    failed ||= !same;
    console.log(`${same ? 'ok  ' : 'FAIL'} ${route}: ${offered.length} ${kind}`);
    if (!same) {
      console.log(`  offered ${JSON.stringify(offered)}\n  found   ${JSON.stringify(known)}`);
    }
  }
}
await engine.close();
process.exitCode = failed ? 1 : 0;
