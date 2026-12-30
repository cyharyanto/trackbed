// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Checks of the ground: that buildings stand on it, and that it has no gaps.

/** Buildings that the ground buries, or that stand above it. places: from levelPlaces. */
export function checkFooting(land, places, squares) {
  const faults = [];
  const allowed = land.small ? 0.12 : 0.45;
  for (const place of places) {
    let worst = 0;
    let where = null;
    for (const {
      shape: { position: p },
    } of squares) {
      for (let i = 0; i < p.length; i += 3) {
        const dx = p[i] - place.x;
        const dz = p[i + 2] - place.z;
        if (
          Math.abs(dx * place.ux + dz * place.uz) > place.long ||
          Math.abs(dz * place.ux - dx * place.uz) > place.wide
        ) {
          continue;
        }
        const off = p[i + 1] - (place.y - land.drop);
        if (Math.abs(off) > Math.abs(worst)) {
          worst = off;
          where = [p[i], p[i + 2]];
        }
      }
    }
    if (Math.abs(worst) > allowed) {
      faults.push({
        check: 'uneven footing',
        text: `the ground at ${place.name} is ${Math.abs(worst).toFixed(2)} m ${worst > 0 ? 'above' : 'below'} the level that its buildings stand on`,
        x: where[0],
        z: where[1],
      });
    }
  }
  return faults;
}

/** Buildings whose floor is not at the ground they stand on. stands: name, x, y, z of each floor. */
export function checkStanding(land, stands) {
  return stands
    .map(({ name, x, y, z }) => ({ name, x, z, off: y - land.height(x, z) }))
    .filter(({ off }) => Math.abs(off) > (land.small ? 0.12 : 0.45))
    .map(({ name, x, z, off }) => ({
      check: 'uneven footing',
      text: `the floor of ${name} is ${Math.abs(off).toFixed(2)} m ${off > 0 ? 'above' : 'below'} the ground`,
      x,
      z,
    }));
}

/** People beside the track who turn their back to it. watchers: how far each is to one side, and the turn, where 0 looks along the track. */
export function checkWatching(watchers) {
  return watchers
    .filter(({ side, turn }) => Math.sin(turn) * Math.sign(side) <= 0)
    .map(({ name, x, z }) => ({
      check: 'people who look away',
      text: `someone at ${name} stands with their back to the track`,
      x,
      z,
    }));
}

/** Edges of the ground that only one triangle has. shapes: from GroundSquares.shape, one for each [cx, cz]. */
export function checkGround(land, squares) {
  const single = new Map();
  const faults = [];
  const built = new Set(squares.map(({ cx, cz }) => `${cx},${cz}`));
  const { square } = land;
  for (const {
    shape: { position: p, index },
  } of squares) {
    // Inside a square, triangles share edges by number. What is left over is compared by place.
    const count = new Map();
    const points = p.length / 3;
    for (let n = 0; n < index.length; n += 3) {
      for (let k = 0; k < 3; k++) {
        const a = index[n + k];
        const b = index[n + ((k + 1) % 3)];
        const key = a < b ? a * points + b : b * points + a;
        const way = a < b ? 1 : -1;
        const was = count.get(key);
        if (
          was === way &&
          !faults.some(f => Math.hypot(f.x - p[a * 3], f.z - p[a * 3 + 2]) < land.square / 16)
        ) {
          faults.push({
            check: 'gap in the ground',
            text: 'neighbouring triangles face opposite ways, so one of them cannot be seen',
            x: p[a * 3],
            z: p[a * 3 + 2],
          });
        }
        if (was) {
          count.delete(key);
        } else {
          count.set(key, way);
        }
      }
    }
    for (const key of count.keys()) {
      const a = Math.floor(key / points);
      const b = key % points;
      const name = i =>
        `${Math.round(p[i * 3] * 2000)},${Math.round(p[i * 3 + 1] * 2000)},${Math.round(p[i * 3 + 2] * 2000)}`;
      const na = name(a);
      const nb = name(b);
      if (na === nb) {
        continue;
      }
      const place = na < nb ? `${na} ${nb}` : `${nb} ${na}`;
      if (single.has(place)) {
        single.delete(place);
      } else {
        single.set(place, [
          p[a * 3],
          p[a * 3 + 1],
          p[a * 3 + 2],
          p[b * 3],
          p[b * 3 + 1],
          p[b * 3 + 2],
        ]);
      }
    }
  }
  const outer = (v, w, other, axis) => {
    const edge = Math.round(v / square);
    if (Math.abs(v - edge * square) > 1e-3 || Math.abs(w - edge * square) > 1e-3) {
      return false;
    }
    const along = Math.floor(other / square);
    return [edge - 1, edge].some(c => !built.has(axis === 'x' ? `${c},${along}` : `${along},${c}`));
  };
  // A tunnel mouth may be open only where its stone front stands before it.
  const mouth = (x, y, z) =>
    land.portals.some(
      m =>
        y <= m.y + m.high &&
        Math.abs((x - m.x) * m.ox + (z - m.z) * m.oz) < 0.01 &&
        Math.abs((x - m.x) * -m.oz + (z - m.z) * m.ox) <= m.face + 1e-3,
    );
  for (const [ax, ay, az, bx, by, bz] of single.values()) {
    if (
      outer(ax, bx, (az + bz) / 2, 'x') ||
      outer(az, bz, (ax + bx) / 2, 'z') ||
      (mouth(ax, ay, az) && mouth(bx, by, bz))
    ) {
      continue;
    }
    const x = (ax + bx) / 2;
    const z = (az + bz) / 2;
    if (faults.some(f => Math.hypot(f.x - x, f.z - z) < land.square / 16)) {
      continue;
    }
    faults.push({
      check: 'gap in the ground',
      text: `an edge ${Math.hypot(ax - bx, ay - by, az - bz).toFixed(2)} m long has ground on one side only`,
      x,
      z,
    });
  }
  return faults;
}
