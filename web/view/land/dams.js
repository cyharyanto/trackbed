// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Farm dams: a hollow dug into gentle ground, with the earth thrown up as a wall on the low side. The water stands level, so the wall
// is highest where the ground falls away, and the high side stays open for the rain to run in.

import { step } from '../random.js';

const WALL = 1.1; // metres from the water to the top of the wall
const CREST = 2.5; // metres across the top of the wall
const BATTER = 0.4; // how steeply its sides lean
const DEPTH = 2.4;
const AROUND = 22; // metres beyond the water that a dam may shape

/** How far the water reaches from the middle, in a direction. It is straight along the wall and round elsewhere. */
export function shoreOf({ size, fall, phase }, angle) {
  const towards = Math.cos(angle - fall);
  const round = size * (1 + 0.07 * Math.sin(3 * angle + phase));
  return towards > 0.1 ? Math.min(round, (size * 0.62) / towards) : round;
}

/** How far a place lies outside the water of a dam. Less than nothing is in the water. */
const outside = (dam, x, z) => {
  const [dx, dz] = [x - dam.x, z - dam.z];
  return Math.hypot(dx, dz) - shoreOf(dam, Math.atan2(dz, dx));
};

const isNear = ({ x, z, size }, px, pz) =>
  (px - x) ** 2 + (pz - z) ** 2 < (size * 1.1 + AROUND) ** 2;

export const isInDam = (dam, x, z) => isNear(dam, x, z) && outside(dam, x, z) < 1.5;

/** The ground with a dam in it, where it was so high before. */
export function dammed(dam, x, z, height) {
  if (!isNear(dam, x, z)) {
    return height;
  }
  const out = outside(dam, x, z);
  if (out < 0) {
    return dam.level - Math.min(DEPTH, -out * 0.3);
  }
  const angle = Math.atan2(z - dam.z, x - dam.x);
  const top = WALL * (0.4 + 0.6 * step(-0.35, 0.25, Math.cos(angle - dam.fall)));
  const wall = Math.min(out * BATTER, top, top - (out - top / BATTER - CREST) * BATTER);
  const dug = dam.level + out * 0.45;
  return Math.min(dug, Math.max(height, dam.level + wall));
}

/** A dam that suits the ground at a place: where the land falls, and how high the water can stand. */
export function damAt(land, { x, z, far }, size, phase) {
  const rim = Array.from({ length: 16 }, (_, i) => {
    const angle = (i / 16) * 2 * Math.PI;
    return [angle, land.natural(x + Math.cos(angle) * size, z + Math.sin(angle) * size)];
  });
  const pull = turn => rim.reduce((sum, [angle, height]) => sum - height * turn(angle), 0);
  const heights = rim.map(([, height]) => height).sort((a, b) => a - b);
  const fall = Math.atan2(pull(Math.sin), pull(Math.cos));
  return { x, z, far, size, phase, fall, level: heights[5] };
}
