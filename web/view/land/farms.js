// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Finds the places where people farm beside the line. Each thing gets its place for a reason: the house on gentle ground with a view of
// the track, its road to the nearest crossing, and the herds on open land beside the fence. The landscape file says how many and how far.

import { hash, seeded } from '../random.js';

const TRIES = 14; // places looked at for each farm
const YARD = 24; // metres around the house that have to be gentle
const TRACK_ROOM = 60; // metres between a house and any track
const between = ([from, to], random) => from + random() * (to - from);

/** The place on the line that is nearest: [x, y, z]. */
export function closestTrack(track, x, z) {
  let best = null;
  let least = Infinity;
  for (const points of track) {
    for (let i = 0; i < points.length; i += 3) {
      const d = (points[i] - x) ** 2 + (points[i + 2] - z) ** 2;
      if (d < least) {
        least = d;
        best = [points[i], points[i + 1], points[i + 2]];
      }
    }
  }
  return best;
}

/** How much the natural ground rises and falls within so many metres of a place. */
function relief(land, x, z, radius) {
  const heights = [land.natural(x, z)];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 2 * Math.PI;
    heights.push(land.natural(x + Math.sin(a) * radius, z + Math.cos(a) * radius));
  }
  return Math.max(...heights) - Math.min(...heights);
}

/** Whether a circle of land is free of track, streams, stations, bridges and tunnels. */
function isFree(land, x, z, room) {
  return (
    land.nearest(x, z).distance > room &&
    !land.isWet(x, z) &&
    land.level.every(p => Math.hypot(p.x - x, p.z - z) > room + p.long) &&
    land.features.every(f => f.points.every(p => Math.hypot(p[0] - x, p[2] - z) > room))
  );
}

function houseNear(land, { away, rise }, [px, py, pz], taken, random) {
  let best = null;
  for (let i = 0; i < TRIES; i++) {
    const angle = random() * 2 * Math.PI;
    const far = between(away, random);
    const x = px + Math.sin(angle) * far;
    const z = pz + Math.cos(angle) * far;
    const steep = relief(land, x, z, YARD) / (2 * YARD);
    const seen = Math.abs(land.natural(x, z) - py) < 16;
    const alone = taken.every(farm => Math.hypot(farm.x - x, farm.z - z) > 500);
    if (steep < (best?.steep ?? rise) && seen && alone && isFree(land, x, z, TRACK_ROOM)) {
      best = { x, z, steep };
    }
  }
  return best;
}

/** Open land for a herd, on the side of the line where the house is. */
function pasture(land, farm, { spread }, random) {
  for (let i = 0; i < TRIES; i++) {
    const along = (random() < 0.5 ? -1 : 1) * between([70, 170], random);
    const back = between([spread + 14, spread + 60], random);
    const x = farm.track[0] + farm.inland[0] * back - farm.inland[1] * along;
    const z = farm.track[2] + farm.inland[1] * back + farm.inland[0] * along;
    const apart = farm.herds.every(h => Math.hypot(h.x - x, h.z - z) > h.spread + spread);
    const gentle = relief(land, x, z, spread) / (2 * spread) < 0.16;
    const fromHouse = Math.hypot(farm.x - x, farm.z - z) > spread + YARD;
    if (apart && gentle && fromHouse && isFree(land, x, z, Math.min(spread, 40))) {
      return { x, z, spread };
    }
  }
  return null;
}

/** The end of the farm's road: the nearest road across the line within a kilometre, or the open country behind the house. */
function roadFrom(farm, features) {
  const crossings = features
    .filter(f => f.type === 'crossing')
    .map(f => f.points[Math.floor(f.points.length / 2)])
    .map(([x, , z, heading]) => {
      const side =
        Math.sign((farm.x - x) * Math.cos(heading) + (farm.z - z) * Math.sin(heading)) || 1;
      return [x + Math.cos(heading) * side * 60, z + Math.sin(heading) * side * 60];
    })
    .map(place => [Math.hypot(place[0] - farm.x, place[1] - farm.z), place])
    .sort((a, b) => a[0] - b[0]);
  return crossings[0]?.[0] < 1000
    ? crossings[0][1]
    : [farm.x + farm.inland[0] * 260, farm.z + farm.inland[1] * 260];
}

/**
 * The farms of a railway: { x, z, heading, track, inland, herds, road, random }. The house looks along heading, towards the track.
 * inland points away from the track. A herd has { x, z, spread, animal, count }.
 */
export function farmSites(land, railway, spec) {
  if (!spec || land.small) {
    return [];
  }
  const farms = [];
  const every = Math.max(1, Math.round(spec.every / 160)); // land.far has a place about every 160 m
  for (let i = Math.floor(every / 2); i < land.far.length; i += every) {
    const random = seeded(hash(i, 5309, land.seed));
    const house = houseNear(land, spec, land.far[i], farms, random);
    if (!house) {
      continue;
    }
    const track = closestTrack(railway.track, house.x, house.z);
    const dx = house.x - track[0];
    const dz = house.z - track[2];
    const long = Math.hypot(dx, dz);
    const farm = {
      ...house,
      track,
      random,
      inland: [dx / long, dz / long],
      heading: Math.atan2(-dx, dz),
      herds: [],
    };
    const kinds = [...spec.herds].sort(() => random() - 0.5).slice(0, 2);
    for (const { animal, count, spread } of kinds) {
      const place = pasture(land, farm, { spread }, random);
      if (place) {
        farm.herds.push({ ...place, animal, count: Math.round(between(count, random)) });
      }
    }
    farm.road = roadFrom(farm, land.features);
    farms.push(farm);
  }
  return farms;
}
