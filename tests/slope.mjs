// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// On a slope whose height difference is measured from the track itself, the reported gradient and the slope force that
// Train stats shows must agree with it: a climb is "up" and holds the train back, a descent is "down" and helps it.

import { EngineSession, together } from '../tools/lib/engine.mjs';
import { forcesOf } from '../web/stats.js';

const cases = [
  ['PossumPark', 'ride-on-steam'],
  ['PossumPark', 'ride-on-train'],
  ['WattleCreek', 'branch-steam'],
  ['WattleCreek', 'branch-train'],
].flatMap(([route, consist]) => ['outbound', 'return'].map(path => ({ route, consist, path })));
const results = await together(
  cases.map(({ route, consist, path }) => async () => {
    const session = await new EngineSession().start({ route, path, consist });
    const faults = [];
    const small = route === 'PossumPark';
    let up = 0;
    let down = 0;
    try {
      for (let i = 0; i < 40 && !(up > 2 && down > 2); i++) {
        await session.call('drive', { seconds: 11, keep: 11, obey: true });
        const a = await session.state();
        await session.call('drive', { seconds: 0.5, keep: 1 });
        const b = await session.state();
        const details = await session.json('Details');
        const run = Math.hypot(
          b.vehicles[0].x - a.vehicles[0].x,
          b.vehicles[0].z - a.vehicles[0].z,
        );
        if (run < (small ? 0.5 : 2.5)) {
          continue;
        }
        const slopes = b.vehicles.map(
          (v, k) =>
            (100 * (v.y - a.vehicles[k].y)) /
            Math.hypot(v.x - a.vehicles[k].x, v.z - a.vehicles[k].z),
        );
        const measured = slopes[0];
        const force = forcesOf(details.train).find(([name]) => name === 'Slope')[1];
        // Judge only where the whole train is on one kind of slope.
        if (!slopes.every(s => s > 0.35) && !slopes.every(s => s < -0.35)) {
          continue;
        }
        const expected = -details.vehicles.reduce(
          (sum, v, k) => sum + (v.mass * 9.80665 * slopes[k]) / 100,
          0,
        );
        if (
          Math.sign(b.gradient) !== Math.sign(measured) ||
          Math.abs(b.gradient - measured) > 0.5
        ) {
          faults.push(
            `gradient says ${b.gradient.toFixed(2)}%, the track rises ${measured.toFixed(2)}%`,
          );
        }
        if (Math.abs(force - expected) > Math.abs(expected) * 0.25) {
          faults.push(`slope force ${force.toFixed(0)} N, expected about ${expected.toFixed(0)} N`);
        }
        if (measured > 0) {
          up++;
        } else {
          down++;
        }
      }
      if (!up || !down) {
        faults.push(`met ${up} climbs and ${down} descents, needs one of each`);
      }
    } finally {
      await session.close();
    }
    return { name: `${route} ${path} ${consist}`, up, down, faults };
  }),
  5,
);
for (const r of results) {
  console.log(
    `${r.faults.length ? 'FAULT' : 'ok   '} ${r.name}: ${r.up} climbs, ${r.down} descents${r.faults.map(f => `\n      ${f}`).join('')}`,
  );
}
process.exit(results.some(r => r.faults.length) ? 1 : 0);
