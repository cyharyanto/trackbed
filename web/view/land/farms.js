// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Finds the places where people farm beside the line. The landscape file says how many homes, sheds, dams and herds there are on a square
// kilometre. Each gets its place for a reason: a home on gentle ground, a dam where water gathers, a herd near its water.

import { damAt } from './dams.js';
import { hash, noise, seeded } from '../random.js';

const GRID = 80; // metres between the places that are looked at
const CLOSE = 200; // metres from the track that count as close to it
const CROWD = 1.6; // on gentle ground between hills there are so many times more, and no more than that
const YARD = 24; // metres around a home that have to be gentle
const TRACK_ROOM = 55; // metres between a building and any track
const EARTHWORKS = 66; // metres from the track within which its cuttings and banks shape the ground
const FINE = 320; // metres from the track within which the ground at a farm is drawn finely
const WATER = 300; // metres that a herd walks to a dam. One that has none gets a windmill

const between = ([from, to], random) => from + random() * (to - from);
const apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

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

/** The slope of the natural ground over so many metres around a place. */
function slopeAt(land, { x, z }, radius) {
  const heights = [land.natural(x, z)];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 2 * Math.PI;
    heights.push(land.natural(x + Math.sin(a) * radius, z + Math.cos(a) * radius));
  }
  return (Math.max(...heights) - Math.min(...heights)) / (2 * radius);
}

/** Whether a circle of land is free of track, streams, stations, bridges and tunnels. */
function isFree(land, { x, z }, room) {
  return (
    land.nearest(x, z).distance > room &&
    !land.isWet(x, z) &&
    land.towns.every(town => Math.hypot(town.x - x, town.z - z) > town.room + room) &&
    land.level.every(p => Math.hypot(p.x - x, p.z - z) > room + p.long) &&
    land.features.every(f => f.points.every(p => Math.hypot(p[0] - x, p[2] - z) > room))
  );
}

/** One place in each cell of a grid along the line, as far out as people are looked for. */
function placesAlong(land, { track }, within) {
  const cells = new Map();
  const reach = Math.ceil(within / GRID);
  for (const [x, , z] of land.far) {
    const [ci, cj] = [Math.floor(x / GRID), Math.floor(z / GRID)];
    for (let i = ci - reach - 1; i <= ci + reach + 1; i++) {
      for (let j = cj - reach - 1; j <= cj + reach + 1; j++) {
        cells.set(`${i},${j}`, [i, j]);
      }
    }
  }
  return [...cells.values()]
    .map(([i, j]) => {
      const random = seeded(hash(i, j, land.seed + 5309));
      const [x, z] = [(i + random()) * GRID, (j + random()) * GRID];
      const nearest = closestTrack(track, x, z);
      return { x, z, random, track: nearest, far: Math.hypot(nearest[0] - x, nearest[2] - z) };
    })
    .filter(({ far }) => far < within);
}

/**
 * Draws so many places for each square kilometre of the ones offered, first from the land close to the line, then from the rest, so that
 * a train passes as many as it should. weight: how much likelier one is than another. take: makes the thing at a place, or returns nothing
 * where it does not suit.
 */
function draw(places, density, weight, take) {
  const taken = [];
  let wanted = 0;
  for (const isIn of [({ far }) => far < CLOSE, ({ far }) => far >= CLOSE]) {
    const ring = places.filter(isIn);
    wanted += (density * ring.length * GRID ** 2) / 1e6;
    const order = ring
      .map(place => [-Math.log(place.random() + 1e-9) / weight(place), place])
      .sort((a, b) => a[0] - b[0]);
    for (const [, place] of order) {
      if (taken.length >= Math.round(wanted)) {
        break;
      }
      const made = take(place, taken);
      if (made) {
        taken.push(made);
      }
    }
  }
  return taken;
}

/**
 * How likely each place is, beside others. People settle around stations: gather says how many times likelier a place is there, and how many
 * metres away that has mostly worn off.
 */
function aroundStations({ platforms = [] }, gather) {
  const stations = platforms.map(({ from, to }) => [(from[0] + to[0]) / 2, (from[2] + to[2]) / 2]);
  return ({ x, z }) => {
    const away = Math.min(Infinity, ...stations.map(([sx, sz]) => Math.hypot(sx - x, sz - z)));
    return gather ? 1 + (gather.times - 1) * Math.exp(-((away / gather.metres) ** 2)) : 1;
  };
}

/** Farms lie together where the land is good and the roads are, with empty country between. */
const settled =
  (seed, peopled) =>
  ({ x, z }) =>
    Math.exp(2.4 * noise(x / 800, z / 800, seed + 613)) * peopled({ x, z });

/** One of the numbers in a mix such as { "1": 23, "2": 24 }, where the second number says how often. */
function numberFrom(mix, random) {
  const all = Object.entries(mix);
  let left = random() * all.reduce((sum, [, often]) => sum + often, 0);
  return Number(all.find(([, often]) => (left -= often) < 0)?.[0] ?? all[0][0]);
}

/** The end of a farm's road: the nearest road across the line within a kilometre, or the open country behind the house. */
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

/** A home looks towards the line, more or less. inland points away from the track. */
function homeAt(land, place, { buildings }) {
  const { x, z, track, far, random } = place;
  const inland = [(x - track[0]) / far, (z - track[2]) / far];
  const home = { x, z, track, far, random, inland, buildings: numberFrom(buildings, random) };
  home.heading = Math.atan2(-inland[0], inland[1]) + (random() - 0.5) * 1.6;
  home.road = roadFrom(home, land.features);
  return home;
}

/** The sheds of a home stand about it, wherever the ground suits. The first one is beside the house. */
function shedsAbout(land, home, rise) {
  const sheds = [];
  for (let i = 0; i < 40 && sheds.length < home.buildings - 2; i++) {
    const angle = home.random() * 2 * Math.PI;
    const away = 42 + 90 * home.random() ** 1.6;
    const place = { x: home.x + Math.sin(angle) * away, z: home.z + Math.cos(angle) * away };
    if (
      sheds.every(other => apart(other, place) > 32) &&
      isFree(land, place, 32) &&
      slopeAt(land, place, 12) < rise * 1.3
    ) {
      sheds.push({ ...place, heading: home.heading + (home.random() < 0.5 ? 0 : Math.PI / 2) });
    }
  }
  return sheds;
}

/** How far a place lies from the straight way between a home and the end of its road. */
function fromRoad({ x, z }, home) {
  const [dx, dz] = [home.road[0] - home.x, home.road[1] - home.z];
  const t = ((x - home.x) * dx + (z - home.z) * dz) / (dx * dx + dz * dz);
  const s = Math.min(1, Math.max(0, t));
  return Math.hypot(home.x + dx * s - x, home.z + dz * s - z);
}

const room = (list, place, metres) => list.every(other => apart(other, place) > metres);

function damsOn(land, places, { count, size: sizes, crowd, peopled }, homes, sheds) {
  // Water gathers where the ground around a place is higher than the place itself.
  const hollow = ({ x, z }) => {
    const around = [0, 1, 2, 3, 4, 5].map(i =>
      land.natural(x + Math.sin(i * 1.047) * 55, z + Math.cos(i * 1.047) * 55),
    );
    const higher = around.reduce((sum, height) => sum + height, 0) / 6 - land.natural(x, z);
    return Math.exp(Math.max(-3, Math.min(3, higher * 1.5))) * peopled({ x, z });
  };
  return draw(places, count * crowd, hollow, ({ x, z, far, random }, taken) => {
    const size = sizes[0] + (sizes[1] - sizes[0]) * random() ** 2.2;
    const place = { x, z };
    const suits =
      far > EARTHWORKS + size &&
      room(taken, place, 130) &&
      room(homes, place, size + 62) &&
      homes.every(home => fromRoad(place, home) > size + 32) &&
      room(sheds, place, size + 45) &&
      isFree(land, place, size + 20) &&
      slopeAt(land, place, size + 6) < 0.09;
    return suits && damAt(land, { x, z, far }, size, random() * 6);
  });
}

function herdsOn(land, places, spec, { homes, sheds, dams, peopled }) {
  const water = place => dams.find(dam => apart(dam, place) < WATER);
  const likely = place => (water(place) ? 3 : 1) * peopled(place);
  const { count, kinds } = spec.herds;
  return draw(places, count, likely, ({ x, z, far, random, track }, taken) => {
    const kind = kinds[Math.floor(random() * kinds.length)];
    const { spread } = kind;
    const place = { x, z };
    const suits =
      far > spread * 0.7 + 14 &&
      taken.every(other => apart(other, place) > other.spread + spread) &&
      room(homes, place, spread * 0.7 + 34) &&
      room(sheds, place, spread * 0.5 + 12) &&
      isFree(land, place, Math.min(spread * 0.6, 40)) &&
      slopeAt(land, place, spread) < 0.16;
    return (
      suits && {
        ...place,
        spread,
        track,
        far,
        animal: kind.animal,
        count: Math.round(between(kind.count, random)),
        pumped: !water(place),
      }
    );
  });
}

/**
 * The farmland of a railway, or null where the landscape has none.
 * homes: { x, z, heading, track, far, inland, buildings, road, sheds, random }. The house looks along heading.
 * sheds: those that stand alone. dams: see dams.js. herds: { x, z, spread, animal, count, pumped }; a pumped one drinks from a windmill.
 */
export function farmSites(land, railway, spec) {
  if (!spec || land.small) {
    return null;
  }
  const { rise, within } = spec;
  const places = placesAlong(land, railway, within);
  const gentle = places.filter(place => slopeAt(land, place, YARD) < rise);
  const crowd = Math.min(CROWD, places.length / Math.max(1, gentle.length));
  const peopled = aroundStations(railway, spec.gather);
  const good = settled(land.seed, peopled);
  const homes = draw(gentle, spec.homes * crowd, good, (place, taken) =>
    room(taken, place, 125) && isFree(land, place, TRACK_ROOM) ? homeAt(land, place, spec) : null,
  );
  homes.forEach(home => {
    home.sheds = shedsAbout(land, home, rise).filter(shed =>
      homes.every(other => other === home || apart(other, shed) > 60),
    );
  });
  const known = homes.flatMap(({ sheds }) => sheds);
  const alone = draw(gentle, spec.sheds * crowd, good, (place, taken) =>
    room([...taken, ...homes, ...known], place, 125) && isFree(land, place, TRACK_ROOM)
      ? { ...place, heading: place.random() * 2 * Math.PI }
      : null,
  );
  const sheds = [...known, ...alone];
  const dams = damsOn(land, gentle, { ...spec.dams, crowd, peopled }, homes, sheds);
  const herds = herdsOn(land, gentle, spec, { homes, sheds, dams, peopled });
  return { homes, sheds: alone, dams, herds };
}

/** Tells the land about its farms, before any ground is drawn: the hollows of the dams, and where the ground needs small triangles. */
export function settle(land, { homes, dams }) {
  land.dams.push(...dams);
  land.homes.push(...homes);
  land.fine.push(...[...homes, ...dams].filter(({ far }) => far < FINE));
}
