// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The villages of a real place: every house where the map has one, turned to its road. The map gives the ground that a house covers. What
// stands on it, a home, a row of shops or a mosque, is chosen here by its size and place.

import { hash, seeded } from '../random.js';

const CLEAR = 6.5; // metres between a house and the middle of any track
const SHOP = 26; // metres from a main road within which shops stand
const MOSQUES = 700; // metres between two mosques
const HALL = 260; // square metres: more than a family builds
const EAVES = 0.75; // metres that a roof needs on every side

const nearestRoad = (roads, x, z) => {
  let best = { d: Infinity };
  for (const road of roads) {
    for (let i = 1; i < road.points.length; i++) {
      const [ax, az] = road.points[i - 1];
      const [bx, bz] = road.points[i];
      const [dx, dz] = [bx - ax, bz - az];
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      const place = [ax + dx * t, az + dz * t];
      const d = Math.hypot(place[0] - x, place[1] - z);
      if (d < best.d && (road.kind !== 'path' || d < best.d - 15)) {
        best = { d, place, kind: road.kind };
      }
    }
  }
  return best;
};

/** The side of a house that looks at its road becomes its front: { heading, wide, deep }. */
function turned({ heading, long, deep }, x, z, [rx, rz]) {
  const sides = [0, 1, 2, 3].map(n => heading + (n * Math.PI) / 2);
  const towards = angle => Math.sin(angle) * (rx - x) - Math.cos(angle) * (rz - z);
  const front = sides.reduce((a, b) => (towards(b) > towards(a) ? b : a));
  const isAlong = sides.indexOf(front) % 2 === 0;
  return { heading: front, wide: isAlong ? deep : long, deep: isAlong ? long : deep };
}

function kindOf(home, road, random) {
  const area = home.wide * home.deep;
  if (road.kind === 'main' && road.d < SHOP && area > 50 && random() < 0.45) {
    return 'shops';
  }
  return area < 34 ? 'hut' : area > HALL ? 'hall' : 'home';
}

/** The largest square buildings, far enough from each other, are mosques. */
function chooseMosques(homes) {
  const taken = [];
  const likely = homes
    .filter(
      ({ wide, deep }) =>
        wide * deep > 120 && wide * deep < 700 && Math.max(wide, deep) < 1.6 * Math.min(wide, deep),
    )
    .sort((a, b) => b.wide * b.deep - a.wide * a.deep);
  for (const home of likely) {
    if (taken.every(other => Math.hypot(other.x - home.x, other.z - home.z) > MOSQUES)) {
      home.kind = 'mosque';
      taken.push(home);
    }
  }
}

/** Whether two rectangles on the ground meet, when each is made wider by so much on every side. */
export function overlaps(a, b, wider) {
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  const axes = [a, b].flatMap(({ heading }) => [
    [Math.cos(heading), Math.sin(heading)],
    [Math.sin(heading), -Math.cos(heading)],
  ]);
  const reach = ({ heading, wide, deep }, [ux, uz]) =>
    Math.abs(Math.cos(heading) * ux + Math.sin(heading) * uz) * (wide / 2 + wider) +
    Math.abs(Math.sin(heading) * ux - Math.cos(heading) * uz) * (deep / 2 + wider);
  return axes.every(
    axis => Math.abs(dx * axis[0] + dz * axis[1]) < reach(a, axis) + reach(b, axis),
  );
}

/** Leaves out what stands in a larger building, and marks those that touch another as tight: their roofs end at the wall. */
function apart(homes) {
  const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) < 60;
  const kept = [];
  for (const home of [...homes].sort((a, b) => b.wide * b.deep - a.wide * a.deep)) {
    const others = kept.filter(other => near(home, other));
    if (others.some(other => overlaps(home, other, -0.15))) {
      continue;
    }
    for (const other of others.filter(one => overlaps(home, one, EAVES))) {
      home.tight = other.tight = true;
    }
    kept.push(home);
  }
  return kept;
}

/** Houses that have room: { x, z, heading, wide, deep, kind, tight, random }. The front looks along heading. */
export function villageHouses(land, { houses, roads }) {
  const homes = houses
    .filter(({ x, z, long, deep }) => {
      const reach = Math.hypot(long, deep) / 2;
      return (
        land.nearest(x, z).distance > CLEAR + reach &&
        !land.isWet(x, z) &&
        land.level.every(p => {
          const [dx, dz] = [x - p.x, z - p.z];
          return (
            Math.abs(dx * p.ux + dz * p.uz) > p.long + reach ||
            Math.abs(dz * p.ux - dx * p.uz) > p.wide + reach
          );
        })
      );
    })
    .map(house => {
      const { x, z } = house;
      const random = seeded(hash(Math.round(x * 10), Math.round(z * 10), 17));
      const road = nearestRoad(roads, x, z);
      const home = { x, z, random, ...turned(house, x, z, road.place ?? [x, z - 1]) };
      return { ...home, kind: kindOf(home, road, random) };
    });
  const free = apart(homes);
  chooseMosques(free);
  return free;
}
