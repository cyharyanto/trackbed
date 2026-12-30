// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The track plan that follows the train shows all of it, however long it is and whichever way it lies.
//
//   node tests/plan.mjs

import { frameOf } from '../web/plan.js';

const PANEL = { width: 325, height: 170 };
let faults = 0;
const check = (what, true_, found) => {
  console.log(`${true_ ? 'ok  ' : 'FAIL'} ${what}: ${found}`);
  faults += true_ ? 0 : 1;
};

/** A train of vehicles 14.3 m apart, from its front at 0, 0. turn: how much the line bends for each, in degrees. */
function train(count, { heading = 0, turn = 0 } = {}) {
  const places = [[0, 0]];
  let angle = (heading * Math.PI) / 180;
  while (places.length < count) {
    const [x, y] = places.at(-1);
    places.push([x - 14.3 * Math.cos(angle), y - 14.3 * Math.sin(angle)]);
    angle += (turn * Math.PI) / 180;
  }
  return places;
}

function outside(places, least) {
  const { middle, scale } = frameOf(places, { ...PANEL, least });
  const beyond = (place, i, size) => Math.abs((place[i] - middle[i]) * scale) > size / 2;
  return places.filter(place => beyond(place, 0, PANEL.width) || beyond(place, 1, PANEL.height))
    .length;
}

for (const [name, places] of Object.entries({
  'a coal train along the panel': train(45),
  'a coal train across the panel': train(45, { heading: 90 }),
  'a coal train in a curve': train(45, { heading: 30, turn: 3 }),
  'a train of 120 wagons': train(120, { heading: 20 }),
  'one engine': train(1),
})) {
  check(
    `${name} is on the plan`,
    outside(places, 900) === 0,
    `${outside(places, 900)} of ${places.length} vehicles outside`,
  );
}

// The plan of a short train is not blown up: it still shows the usual stretch of line.
const { scale } = frameOf(train(4), { ...PANEL, least: 900 });
check(
  'a short train has the usual scale',
  Math.abs(scale - PANEL.width / 900) < 1e-9,
  scale.toFixed(3),
);

process.exitCode = faults ? 1 : 0;
