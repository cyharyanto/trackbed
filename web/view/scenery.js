// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.

import { Cover } from './land/cover.js';

/**
 * What the route's trackbed-scenery.json says, in the picture's own coordinates. The file gives places east and north of
 * its own centre. The engine's origin is where the train starts.
 */
export function placeScenery({ scenery, origin }) {
  const empty = { features: [], terrain: null, around: null };
  if (!scenery) {
    return empty;
  }
  const ox = (origin.tileX - scenery.tile.x) * 2048 + origin.x;
  const oz = (origin.tileZ - scenery.tile.z) * 2048 + origin.z;
  const terrain = scenery.terrain && {
    ...scenery.terrain,
    x: scenery.terrain.x - ox,
    z: -(scenery.terrain.z - oz),
  };
  const { around } = scenery;
  return {
    ...empty,
    ...scenery,
    terrain,
    around: around && {
      cover: around.cover && new Cover(terrain, around.cover),
      houses: around.houses.map(([x, z, heading, long, deep]) => ({
        x: x - ox,
        z: -(z - oz),
        heading: (heading * Math.PI) / 180,
        long,
        deep,
      })),
      roads: around.roads.map(({ kind, points }) => ({
        kind,
        points: points.map(([x, z]) => [x - ox, -(z - oz)]),
      })),
    },
    features: scenery.features.map(f => ({
      ...f,
      points: f.points.map(([x, y, z, heading]) => [x - ox, y, -(z - oz), heading]),
    })),
  };
}

/** How far platforms and their buildings reach from the track, in metres. */
export const platformSize = small => ({
  gap: small ? 0.5 : 1.74,
  depth: small ? 2.5 : 5.2,
  height: small ? 0.12 : 0.95,
  behind: small ? 2.6 : 5.8,
});

/** Half the length and half the width of a building beside the line, or nothing where a feature is no building. */
const halfSizes = (type, small, length) =>
  ({
    signalbox: small ? { long: 1.55, wide: 0.992 } : { long: 2.5, wide: 1.6 },
    shed: { long: length / 2, wide: small ? 2.2 : 5.28 },
    silos: { long: 22, wide: 11 },
  })[type];

/**
 * The level places that buildings stand on: { name, x, z, y, ux, uz, long, wide }, with the middle, the height of the track
 * beside it, the direction of the longer side, and half of each side. solid is the part that hides what is behind it.
 */
export function levelPlaces(railway, scenery) {
  const small = railway.gauge < 0.7;
  const places = [];
  const { gap, depth, behind } = platformSize(small);
  const spare = small ? 0.5 : 1.5;
  for (const { station, side, from, to } of railway.platforms) {
    const length = Math.hypot(to[0] - from[0], to[2] - from[2]);
    if (length < 1 || length > 600) {
      continue;
    }
    const ux = (to[0] - from[0]) / length;
    const uz = (to[2] - from[2]) / length;
    const s = side === 'left' ? -1 : 1;
    const wide = (gap + depth + behind) / 2;
    places.push({
      name: station,
      x: (from[0] + to[0]) / 2 - uz * s * wide,
      z: (from[2] + to[2]) / 2 + ux * s * wide,
      y: (from[1] + to[1]) / 2,
      ux,
      uz,
      long: length / 2 + spare,
      wide: wide + spare,
      solid: { off: (s * gap) / 2, long: length / 4 + spare, wide: wide - gap / 2 },
    });
  }
  for (const { type, points, length } of scenery.features) {
    if (type === 'crossing') {
      const [x, y, z, heading] = points[Math.floor(points.length / 2)];
      places.push({
        name: 'the road crossing',
        x,
        z,
        y,
        ux: Math.sin(heading),
        uz: -Math.cos(heading),
        long: 6,
        wide: 34,
        solid: { off: 0, long: -99, wide: -99 },
      });
    }
    const size = halfSizes(type, small, length);
    if (!size) {
      continue;
    }
    const [[x, y, z, heading]] = points;
    const ux = Math.sin(heading);
    const uz = -Math.cos(heading);
    const ahead = type === 'shed' ? length * 0.9 + 6 : 0;
    places.push({
      name: `the ${type}`,
      x: x + ux * ahead,
      z: z + uz * ahead,
      y,
      ux,
      uz,
      long: size.long + spare,
      wide: size.wide + spare,
      solid: { off: 0, ...size },
    });
  }
  return places;
}
