// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Checks that no two tracks meet without a switch.

/** Tracks that cross or come too close with nothing in the track database to join them there. */
export function checkCrossings(railway, tracks, space) {
  const need = space.half * 2;
  const high = space.height + 0.4;
  const cell = Math.max(need, 1);
  const grid = new Map();
  const faults = [];
  const seen = new Set();
  const all = tracks.flatMap(track => track.points.map(p => ({ ...p, length: track.length })));
  all.forEach(p => {
    const key = `${Math.floor(p.x / cell)},${Math.floor(p.z / cell)}`;
    if (!grid.has(key)) {
      grid.set(key, []);
    }
    grid.get(key).push(p);
  });
  // The distance of a point from each switch that its part touches.
  const touching = new Map();
  railway.switches.forEach((s, i) => {
    for (const [role, list] of [
      ['stem', s.stems],
      ['branch', s.branches],
    ]) {
      for (const { part, end } of list) {
        if (!touching.has(part)) {
          touching.set(part, []);
        }
        touching.get(part).push({ i, role, end, clearance: s.clearance });
      }
    }
  });
  const joined = (p, q) =>
    (touching.get(p.part) ?? []).some(a =>
      (touching.get(q.part) ?? []).some(b => {
        if (a.i !== b.i || (p.part === q.part && a.end === b.end)) {
          return false;
        }
        const da = a.end === 'start' ? p.s : p.length - p.s;
        const db = b.end === 'start' ? q.s : q.length - q.s;
        // Two branches may be close until the point where a train stands clear. A stem and a branch are one track running on.
        return a.role === 'branch' && b.role === 'branch'
          ? Math.max(da, db) <= a.clearance + 0.5
          : da + db < need * 4;
      }),
    );
  for (const p of all) {
    const cx = Math.floor(p.x / cell);
    const cz = Math.floor(p.z / cell);
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        for (const q of grid.get(`${cx + i},${cz + j}`) ?? []) {
          if (q.part < p.part || (q.part === p.part && q.s - p.s < need * 4)) {
            continue;
          }
          const apart = Math.hypot(p.x - q.x, p.z - q.z);
          const above = Math.abs(p.y - q.y);
          if (apart >= need || above >= high || joined(p, q)) {
            continue;
          }
          const key = `${p.part},${q.part},${Math.floor(p.s / 25)}`;
          const known = seen.has(key) && faults.find(f => f.key === key);
          if (known) {
            if (apart < known.apart) {
              Object.assign(known, { apart, above, x: p.x, z: p.z });
            }
            continue;
          }
          seen.add(key);
          faults.push({
            check: 'track over track',
            key,
            apart,
            above,
            parts: [p.part, q.part],
            x: p.x,
            z: p.z,
          });
        }
      }
    }
  }
  return faults.map(({ check, apart, above, parts, x, z }) => ({
    check,
    text: `track parts ${parts.join(' and ')} come within ${apart.toFixed(2)} m of each other with ${above.toFixed(2)} m of height between them, and trains need ${need.toFixed(2)} m, or ${high.toFixed(1)} m of height`,
    x,
    z,
  }));
}
