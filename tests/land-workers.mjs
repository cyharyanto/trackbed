// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Drives with the workers that make the land, without them, and with workers that do not start. The land must be there each time, and a player hears of
// the fault. tests/helpers.mjs compares what they make, number for number.
//
//   node tests/land-workers.mjs

import { openBrowser, startDrive } from './browser.mjs';

const SETTLED = 60_000; // milliseconds in which all the land around must have come
let failed = 0;
const say = (right, text) => {
  failed += right ? 0 : 1;
  console.log(`${right ? 'ok  ' : 'FAIL'} ${text}`);
};

const lookAt = page =>
  page.evaluate(() => {
    const { land } = trackbed.world;
    return {
      helped: !!land.helpers,
      squares: land.squares.size,
      cells: land.closeGrass.cells.size,
      drawn: land.closeGrass.meshes.reduce((sum, mesh) => sum + mesh.count, 0),
      patches: land.farGrass.patches.size,
      told: document.querySelector('#faults').innerText.includes('without helpers'),
    };
  });
const settle = page =>
  page.waitForFunction(
    () => {
      const { land } = trackbed.world;
      return !land.queue.length && !land.making && !land.farGrass.due.length && land.closeGrass.key;
    },
    null,
    { timeout: SETTLED },
  );
const isWhole = ({ squares, cells, drawn, patches }) =>
  squares > 40 && cells > 100 && drawn > 1000 && patches > 10;

/** prepare: changes the browser before the drive. expected: { helped, told }. */
async function drive(
  name,
  expected,
  { prepare = async () => {}, route = 'WattleCreek', consist = 'branch-steam' } = {},
) {
  const browser = await openBrowser({ width: 640, height: 360 });
  try {
    await prepare(browser.context);
    const { page, errors } = await startDrive(browser, {
      route,
      consist,
      light: 'day',
      level: 'medium',
    });
    const first = await lookAt(page);
    say(
      isWhole({ ...first, squares: 99 }) && first.squares > 20,
      `${name}: land in the first picture ${JSON.stringify(first)}`,
    );
    await settle(page);
    const later = await lookAt(page);
    say(isWhole(later), `${name}: all the land around ${JSON.stringify(later)}`);
    say(
      later.helped === expected.helped && later.told === expected.told,
      `${name}: helped ${later.helped}, told ${later.told}`,
    );
    if (expected.helped) {
      await page.evaluate(() => trackbed.world.setLevel('low'));
      await settle(page);
      const low = await lookAt(page);
      say(
        low.helped && low.squares > 20 && low.drawn > 100,
        `${name}: after a change of quality ${JSON.stringify(low)}`,
      );
    }
    say(!errors.length || expected.told, `${name}: no errors in the page ${errors.join(' | ')}`);
  } finally {
    await browser.close();
  }
}

for (const [route, consist] of [
  ['WattleCreek', 'branch-steam'],
  ['Gilas', 'coal-loaded'],
  ['PossumPark', 'ride-on-steam'],
]) {
  await drive(`${route} with workers`, { helped: true, told: false }, { route, consist });
}
await drive(
  'with two cores',
  { helped: false, told: false },
  {
    prepare: context =>
      context.addInitScript(() => {
        Object.defineProperty(navigator, 'hardwareConcurrency', { value: 2 });
      }),
  },
);
await drive(
  'with workers that do not start',
  { helped: false, told: true },
  { prepare: context => context.route('**/land-worker.js', route => route.abort()) },
);
process.exitCode = failed ? 1 : 0;
