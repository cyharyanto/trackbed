// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// What stands around a real line: its houses and roads from OpenStreetMap, and what covers the ground from ESA WorldCover.

const MAIN = ['trunk', 'primary', 'secondary', 'tertiary'];
const LANES = ['residential', 'living_street', 'unclassified', 'service'];
const SMALLEST = 14; // square metres of a building that counts
const LARGEST = 2500;

/** The narrowest rectangle around the corners of a building: [x, z, heading of its longer side in degrees, long, deep]. */
export function rectangleOf(corners) {
  let best = null;
  for (let i = 1; i < corners.length; i++) {
    const [dx, dz] = [corners[i][0] - corners[i - 1][0], corners[i][1] - corners[i - 1][1]];
    const side = Math.hypot(dx, dz);
    if (side < 0.5) {
      continue;
    }
    const [ux, uz] = [dx / side, dz / side];
    const along = corners.map(([x, z]) => x * ux + z * uz);
    const across = corners.map(([x, z]) => z * ux - x * uz);
    const [a0, a1] = [Math.min(...along), Math.max(...along)];
    const [b0, b1] = [Math.min(...across), Math.max(...across)];
    const [long, deep] = [a1 - a0, b1 - b0];
    if (!best || long * deep < best.area) {
      const [a, b] = [(a0 + a1) / 2, (b0 + b1) / 2];
      best = { area: long * deep, x: a * ux - b * uz, z: a * uz + b * ux, ux, uz, long, deep };
    }
  }
  if (!best) {
    return null;
  }
  const turned = best.deep > best.long;
  const [ux, uz] = turned ? [-best.uz, best.ux] : [best.ux, best.uz];
  const heading = ((Math.atan2(ux, uz) * 180) / Math.PI + 360) % 180;
  const sizes = turned ? [best.deep, best.long] : [best.long, best.deep];
  return [best.x, best.z, heading, ...sizes];
}

/** Leaves out the points of a way that lie on the straight between their neighbours, give or take. */
function simpler(points, give) {
  if (points.length < 3) {
    return points;
  }
  const [a, b] = [points[0], points.at(-1)];
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  let most = 0;
  let at = 0;
  points.forEach(([x, z], i) => {
    const off = Math.abs((x - a[0]) * (b[1] - a[1]) - (z - a[1]) * (b[0] - a[0])) / long;
    if (off > most) {
      [most, at] = [off, i];
    }
  });
  return most > give
    ? [...simpler(points.slice(0, at + 1), give), ...simpler(points.slice(at), give).slice(1)]
    : [a, b];
}

const tenth = v => Math.round(v * 10) / 10;

/** away: how far a place lies from the line, in metres. within: how far out things are taken. */
export function housesAndRoads(map, flat, away, within) {
  const cornersOf = way => way.geometry.map(({ lat, lon }) => flat.to(lat, lon));
  const ways = map.elements.filter(({ type, geometry }) => type === 'way' && geometry);
  const houses = ways
    .filter(({ tags }) => tags?.building)
    .map(way => rectangleOf(cornersOf(way)))
    .filter(h => h && h[3] * h[4] > SMALLEST && h[3] * h[4] < LARGEST && away(h[0], h[1]) < within)
    .map(h => h.map(tenth));
  const roads = [];
  for (const way of ways.filter(({ tags }) => tags?.highway)) {
    const { highway } = way.tags;
    const kind = MAIN.includes(highway) ? 'main' : LANES.includes(highway) ? 'lane' : 'path';
    let run = [];
    const end = () => {
      if (run.length > 1) {
        roads.push({ kind, points: simpler(run, 1.5).map(p => p.map(tenth)) });
      }
      run = [];
    };
    // Points in between, so that a road ends where the edge of the strip is and not at its last bend before.
    const corners = cornersOf(way);
    corners.forEach((corner, i) => {
      const from = corners[i - 1] ?? corner;
      const steps = Math.max(
        1,
        Math.ceil(Math.hypot(corner[0] - from[0], corner[1] - from[1]) / 20),
      );
      for (let k = i ? 1 : steps; k <= steps; k++) {
        const place = [0, 1].map(n => from[n] + ((corner[n] - from[n]) * k) / steps);
        away(...place) < within ? run.push(place) : end();
      }
    });
    end();
  }
  return { houses, roads };
}

/** The cover on a grid like that of the heights, as runs of letters: "t120b3" is 120 places with trees and three with houses. */
export function coverGrid(cover, flat, { x, z, step, columns, rows }) {
  let runs = '';
  let [last, count] = ['', 0];
  for (let n = 0; n < rows * columns; n++) {
    const px = x + (n % columns) * step;
    const pz = z - Math.floor(n / columns) * step;
    const seen = {};
    for (const dx of [-1, 0, 1]) {
      for (const dz of [-1, 0, 1]) {
        const letter = cover.at(...flat.from(px + (dx * step) / 3, pz + (dz * step) / 3));
        seen[letter] = (seen[letter] ?? 0) + 1;
      }
    }
    const [[letter]] = Object.entries(seen).sort((a, b) => b[1] - a[1]);
    if (letter === last) {
      count++;
    } else {
      runs += count ? `${last}${count}` : '';
      [last, count] = [letter, 1];
    }
  }
  return `${runs}${last}${count}`;
}
