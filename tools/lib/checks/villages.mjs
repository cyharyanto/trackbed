// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Checks of the country around a real line: that no house stands in the way of a train or hangs over a slope, that no two
// stand in each other, that every part of a house touches the rest, and that rice stands on level ground.

import { overlaps } from '../../../web/view/land/villages.js';
import { looseParts } from '../vehicles.mjs';

const CLEAR = 4.5; // metres from the middle of a track to a wall at least
const BESIDE = 5; // metres from the middle of a track to a rice field at least, with its bank
const LEVEL = 0.12; // metres that the ground under a plot may differ from it

const cornersOf = ({ x, z, heading, wide, deep }) => {
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  return [-1, 1].flatMap(a =>
    [-1, 1].map(b => {
      const [r, f] = [(a * wide) / 2, (b * deep) / 2];
      return [x + cos * r + sin * f, z + sin * r - cos * f];
    }),
  );
};

/** foot: how deep the walls of a house go into the ground below its floor. */
export function checkVillages(land, houses, foot) {
  const fault = (text, { x, z }) => ({ check: 'a village', text, x, z });
  return houses.flatMap((house, n) => {
    const inside = houses.some(
      (other, m) =>
        m < n &&
        Math.hypot(other.x - house.x, other.z - house.z) < 60 &&
        overlaps(house, other, -0.2),
    );
    const corners = cornersOf(house);
    const close = corners.some(([x, z]) => land.nearest(x, z).distance < CLEAR);
    const hangs = corners.some(([x, z]) => land.height(x, z) < house.floor - foot);
    return [
      ...(inside ? [fault('two houses stand in each other', house)] : []),
      ...(close ? [fault('a house stands on the railway', house)] : []),
      ...(hangs ? [fault('a corner of a house hangs over the slope', house)] : []),
    ];
  });
}

/** Plots that a track runs over or close beside. tracks: from measureTrack. Their plants grow when the eye comes near, so nothing else can find them here. */
export const checkPlotsBesideTrack = (tracks, plots) =>
  plots.flatMap(({ x, z, wide, deep, heading }) => {
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    const isClose = p => {
      const [dx, dz] = [p.x - x, p.z - z];
      return (
        Math.abs(dx * cos + dz * sin) < wide / 2 + BESIDE &&
        Math.abs(dz * cos - dx * sin) < deep / 2 + BESIDE
      );
    };
    const hit = tracks.flatMap(({ points }) => points).find(isClose);
    return hit
      ? [{ check: 'a rice field', text: 'a plot lies on the railway', x: hit.x, z: hit.z }]
      : [];
  });

/** Plots whose ground stands out of the water, or lies far below it. */
export const checkTerraces = (land, plots) =>
  plots
    .filter(({ x, z, wide, deep, heading, floor }) =>
      cornersOf({ x, z, heading, wide: wide - 5, deep: deep - 5 }).some(
        ([px, pz]) => Math.abs(land.height(px, pz) - floor) > LEVEL,
      ),
    )
    .map(({ x, z }) => ({
      check: 'a rice field',
      text: 'the ground is not level under a plot',
      x,
      z,
    }));

/** Parts in the air. things: one house of each kind, each made on its own. */
export const checkHouses = things => things.flatMap(thing => looseParts(thing, thing.name, 8));
