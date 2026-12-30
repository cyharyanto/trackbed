// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// A device that cannot keep up gets a softer picture, and a sharp one again when it can. Made-up devices stand in for real ones here.
//
//   node tests/sharpness.mjs

import { Sharpness } from '../web/view/sharpness.js';
import { ratioOf } from '../web/view/quality.js';

let faults = 0;
const check = (what, true_, found) => {
  console.log(`${true_ ? 'ok  ' : 'FAIL'} ${what}: ${found}`);
  faults += true_ ? 0 : 1;
};

/** Runs a device for some frames. frame: how long one takes at a share of the sharpness. Gives the shares that it went through. */
function run(sharpness, frames, frame) {
  const shares = [sharpness.share];
  for (let i = 0; i < frames; i++) {
    if (sharpness.after(frame(sharpness.share, i))) {
      shares.push(sharpness.share);
    }
  }
  return shares;
}

const strong = run(new Sharpness(), 5000, () => 16);
check('a quick device stays sharp', strong.length === 1, strong);

const hitch = run(new Sharpness(), 2000, (_, i) => (i % 100 < 5 ? 90 : 16));
check('a few late frames change nothing', hitch.length === 1, hitch);

const weak = run(new Sharpness(), 5000, share => 20 + 40 * share * share);
check('a weak device gets softer, and stops there', weak.at(-1) < 1 && weak.length <= 4, weak);

const busy = new Sharpness();
const during = run(busy, 300, () => 80);
const after = run(busy, 3000, () => 16);
check('sharp again when the device is free', during.at(-1) < 1 && after.at(-1) === 1, after);

const between = run(new Sharpness(), 20000, share => (share > 0.9 ? 60 : 16));
check(
  'it does not go to and fro',
  between.length <= 9,
  `${between.length - 1} changes in 20,000 frames`,
);

const phone = ratioOf({ pixels: 1 }, { width: 360, height: 675, dense: 3 });
check('a small, dense screen is not drawn coarsely', phone >= 1.9 && phone <= 3, phone.toFixed(2));
const desktop = ratioOf({ pixels: 1 }, { width: 1920, height: 1080, dense: 1.5 });
check('a large screen keeps the number of its level', desktop === 1, desktop);

process.exitCode = faults ? 1 : 0;
