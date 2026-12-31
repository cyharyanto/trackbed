// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Checks that the ballast lies on the ground for its whole length: the ground neither covers it nor falls away under it.
// It measures the triangles that are drawn, because a coarse one can cut through ballast that the exact height clears.

import { SpaceCheck } from './space.mjs';

const EVERY = 1; // metres between two measurements on a full-size railway
const SLIGHT = 0.05; // metres that the ground may be too high, which nobody sees

const BELONGS = new Set(['buffer stop', 'crossing', 'footcrossing', 'switch lever']);

/** What may be drawn on the ballast, by the name of its shape in the scene. */
export const belongsOnBed = name => BELONGS.has(name);

/** Finds whatever else is drawn on the ballast, up to the top of the rail. Above that begins the space of a train. */
export function bedSpace(tracks, { crest, bed }, railTop, every) {
  const high = railTop - bed;
  const box = { half: crest, from: high * 0.15, to: high };
  return new SpaceCheck(
    tracks,
    { half: crest, height: high, boxes: [box], swing: () => 0 },
    bed,
    every,
    { check: 'the ballast', text: 'lies on the ballast' },
  );
}

/** The triangles of the ground beside the track, found again by where they are. */
class DrawnGround {
  constructor(squares, isNear, cell) {
    this.cell = cell;
    this.grid = new Map();
    for (const {
      shape: { position: p, index },
    } of squares) {
      const near = new Uint8Array(p.length / 3);
      for (let i = 0; i < near.length; i++) {
        near[i] = isNear(p[i * 3], p[i * 3 + 2]) ? 1 : 0;
      }
      for (let n = 0; n < index.length; n += 3) {
        const corners = [index[n], index[n + 1], index[n + 2]];
        if (corners.some(i => near[i])) {
          this.add(corners.flatMap(i => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]));
        }
      }
    }
  }

  add(t) {
    const { cell, grid } = this;
    const span = k => [Math.min(t[k], t[k + 3], t[k + 6]), Math.max(t[k], t[k + 3], t[k + 6])];
    const [[x0, x1], [z0, z1]] = [span(0), span(2)];
    for (let i = Math.floor(x0 / cell); i <= Math.floor(x1 / cell); i++) {
      for (let j = Math.floor(z0 / cell); j <= Math.floor(z1 / cell); j++) {
        const key = `${i},${j}`;
        (grid.get(key) ?? grid.set(key, []).get(key)).push(t);
      }
    }
  }

  /** The highest ground drawn at a place, or null where there is none. */
  height(x, z) {
    let highest = null;
    for (const t of this.grid.get(`${Math.floor(x / this.cell)},${Math.floor(z / this.cell)}`) ??
      []) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = t;
      const area = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (!area) {
        continue;
      }
      const a = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / area;
      const b = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / area;
      if (a >= -1e-6 && b >= -1e-6 && a + b <= 1 + 1e-6) {
        highest = Math.max(highest ?? -Infinity, a * ay + b * by + (1 - a - b) * cy);
      }
    }
    return highest;
  }
}

/** Neighbouring faults of one kind are one fault to a person: its worst place, and how long it is. */
function gathered(found, small) {
  const faults = [];
  for (const { part, s, off, x, z, text } of found) {
    const last = faults.at(-1);
    if (last && last.part === part && last.text === text && s - last.to < (small ? 1 : 6)) {
      last.to = s;
      if (off > last.off) {
        Object.assign(last, { off, x, z });
      }
    } else {
      faults.push({ part, text, off, x, z, from: s, to: s });
    }
  }
  return faults.map(({ part, text, off, x, z, from, to }) => ({
    check: 'the ballast',
    text: `${text} by up to ${off.toFixed(2)} m, on track part ${part}, from ${from.toFixed(0)} to ${to.toFixed(0)} m along it`,
    x,
    z,
  }));
}

/**
 * Ballast that the ground covers, and ballast that hangs above it. tracks: from measureTrack. squares: the ground that is
 * drawn. section: the cross-section of the ballast, from bedSection().
 */
export function checkBed(land, tracks, squares, { crest, bed, toe, floor }) {
  const drawn = new DrawnGround(
    squares,
    (x, z) => land.nearest(x, z).distance < toe + 2,
    land.small ? 1 : 4,
  );
  // The flat top, and the middle of each slope. Only what is lower than that lies in the earth.
  const middle = (crest + toe) / 2;
  const surface = [
    ...[-crest, -crest / 2, 0, crest / 2, crest].map(side => [side, bed]),
    ...[-middle, middle].map(side => [side, (bed + floor) / 2]),
  ];
  // At the end of a bridge the ground falls away behind the abutment, and one triangle spans that step.
  const step = (land.square / land.finest) * Math.SQRT2;
  const isAtBridge = ({ x, z }) =>
    land.bridgeEnds.some(end => Math.hypot(end.x - x, end.z - z) < step);
  const covered = [];
  const hanging = [];
  for (const { part, points } of tracks) {
    let next = 0;
    for (const p of points) {
      const { kind } = land.nearest(p.x, p.z);
      if (p.s < next || kind === 1) {
        continue; // a tunnel has a floor of its own
      }
      next = p.s + EVERY * land.scale - 1e-6;
      const level = side =>
        drawn.height(p.x + Math.cos(p.heading) * side, p.z + Math.sin(p.heading) * side);
      const feet = [level(-toe), level(toe)];
      if (feet.includes(null)) {
        continue; // no ground is drawn here: checkGround() tells where it has a gap
      }
      const high = Math.max(...surface.map(([side, height]) => level(side) - p.y - height));
      const low = floor - Math.min(...feet) + p.y;
      const at = { part, s: p.s, x: p.x, z: p.z };
      if (high > SLIGHT * land.scale) {
        covered.push({ ...at, off: high, text: 'the ground covers the ballast' });
      }
      if (low > 0 && kind !== 2 && !isAtBridge(p)) {
        hanging.push({ ...at, off: low, text: 'the ballast hangs above the ground' });
      }
    }
  }
  return [...gathered(covered, land.small), ...gathered(hanging, land.small)];
}
