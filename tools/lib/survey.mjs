// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Turns mapped track and measured ground into something a railway can be built on. The plan becomes straights and arcs that
// touch each other. The height becomes slopes that a train can climb, which change a little at a time.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const turnOf = a => Math.atan2(Math.sin(a), Math.cos(a));

/** East and north of a middle, in metres. Good to a few centimetres over a few tens of kilometres. */
export function projection(lat0, lon0) {
  const r = Math.PI / 180;
  const s = Math.sin(lat0 * r) ** 2;
  const a = 6378137;
  const e = 0.00669437999014;
  const north = ((a * (1 - e)) / (1 - e * s) ** 1.5) * r;
  const east = (a / Math.sqrt(1 - e * s)) * Math.cos(lat0 * r) * r;
  return {
    to: (lat, lon) => [(lon - lon0) * east, (lat - lat0) * north],
    from: (x, z) => [lat0 + z / north, lon0 + x / east],
  };
}

/** A line of [x, z] points with its length along the way. at(s) gives x, z. near(x, z, about) gives the closest place. */
export class Trace {
  constructor(points) {
    this.p = points.filter(
      (p, i) => !i || Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) > 0.05,
    );
    this.s = [0];
    for (let i = 1; i < this.p.length; i++) {
      this.s.push(
        this.s[i - 1] +
          Math.hypot(this.p[i][0] - this.p[i - 1][0], this.p[i][1] - this.p[i - 1][1]),
      );
    }
    this.length = this.s.at(-1);
  }
  index(s) {
    let a = 0;
    let b = this.s.length - 2;
    while (a < b) {
      const m = (a + b + 1) >> 1;
      if (this.s[m] <= s) {
        a = m;
      } else {
        b = m - 1;
      }
    }
    return a;
  }
  at(s) {
    const i = this.index(s);
    const t = (s - this.s[i]) / (this.s[i + 1] - this.s[i]);
    return [
      this.p[i][0] + (this.p[i + 1][0] - this.p[i][0]) * t,
      this.p[i][1] + (this.p[i + 1][1] - this.p[i][1]) * t,
    ];
  }
  near(x, z, about = null, within = 200) {
    let best = { d: Infinity };
    const from = about === null ? 0 : this.index(Math.max(0, about - within));
    const to =
      about === null ? this.p.length - 2 : this.index(Math.min(this.length, about + within));
    for (let i = from; i <= to; i++) {
      const [ax, az] = this.p[i];
      const dx = this.p[i + 1][0] - ax;
      const dz = this.p[i + 1][1] - az;
      const long = dx * dx + dz * dz;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / long, 0, 1);
      const ex = x - ax - dx * t;
      const ez = z - az - dz * t;
      const d = Math.hypot(ex, ez);
      if (d < best.d) {
        best = { d, s: this.s[i] + Math.sqrt(long) * t, side: Math.sign(ex * dz - ez * dx) || 1 };
      }
    }
    return best;
  }
}

/** Solves A x = b for a matrix that is symmetric and positive. */
function solve(A, b) {
  const n = b.length;
  const L = A.map(row => Float64Array.from(row));
  const x = Float64Array.from(b);
  for (let j = 0; j < n; j++) {
    for (let k = 0; k < j; k++) {
      const f = L[j][k];
      if (f) {
        for (let i = j; i < n; i++) {
          L[i][j] -= L[i][k] * f;
        }
      }
    }
    const d = Math.sqrt(Math.max(L[j][j], 1e-12));
    for (let i = j; i < n; i++) {
      L[i][j] /= d;
    }
  }
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < i; k++) {
      x[i] -= L[i][k] * x[k];
    }
    x[i] /= L[i][i];
  }
  for (let i = n - 1; i >= 0; i--) {
    for (let k = i + 1; k < n; k++) {
      x[i] -= L[k][i] * x[k];
    }
    x[i] /= L[i][i];
  }
  return x;
}

/**
 * Fits straights and arcs to a trace. straights: [from, to] stretches that have to be straight, for loops and switches.
 * Returns { start: { x, z, heading }, pieces: [{ length, bend }], off }, where bend is one over the radius, positive to the
 * right, and heading is clockwise from north. off tells how far the result lies from the trace.
 */
export function fitPlan(trace, { minRadius, straights = [], step = 20 }) {
  const sorted = [...straights].sort((a, b) => a[0] - b[0]);
  const way = headings(trace, Math.floor(trace.length / step));
  const pieces = roughPieces(trace, way, sorted, minRadius);
  const plan = settle(trace, { pieces, heading: way[0], minRadius, straights: sorted, step });
  const off = [...walk(plan, 10)]
    .map(p => trace.near(p.x, p.z, clamp(p.s, 0, trace.length)).d)
    .sort((a, b) => a - b);
  return { ...plan, off: { middle: off[off.length >> 1], most: off.at(-1) } };
}

/** The heading at n + 1 places along a trace, as the direction between a point behind and one ahead. It never jumps by a full turn. */
function headings(trace, n) {
  const reach = 45;
  const way = [];
  for (let i = 0; i <= n; i++) {
    const s = (i * trace.length) / n;
    const a = trace.at(Math.max(0, s - reach));
    const b = trace.at(Math.min(trace.length, s + reach));
    const h = Math.atan2(b[0] - a[0], b[1] - a[1]);
    way.push(i ? way[i - 1] + turnOf(h - way[i - 1]) : h);
  }
  return way;
}

/** Straights and arcs that follow the headings: [{ length, bend, fixed }]. A fixed one is a stretch that has to be straight. */
function roughPieces(trace, way, straights, minRadius) {
  const n = way.length - 1;
  const ds = trace.length / n;
  const isFixed = (a, b) => straights.some(([f, t]) => a * ds < t - 1 && b * ds > f + 1);
  const ends = straights.flatMap(([f, t]) => [Math.round(f / ds), Math.round(t / ds)]);
  const pieces = [];
  for (const [a, b] of fewestPieces(way, ds, ends, minRadius)) {
    const turn = way[b] - way[a];
    const bend = turn / ((b - a) * ds);
    const fixed = isFixed(a, b);
    const straight = fixed || Math.abs(bend) < 1 / 6000 || Math.abs(turn) < 0.006;
    const piece = {
      length: (b - a) * ds,
      bend: straight ? 0 : clamp(bend, -1 / minRadius, 1 / minRadius),
      fixed,
    };
    const last = pieces.at(-1);
    if (last && last.bend === 0 && piece.bend === 0 && last.fixed === fixed) {
      last.length += piece.length;
    } else {
      pieces.push(piece);
    }
  }
  // A fixed stretch is exactly as long as asked.
  pieces
    .filter(p => p.fixed)
    .forEach((p, k) => {
      const [f, t] = straights[k];
      p.length = t - f;
    });
  return pieces;
}

/** The fewest pieces, as [from, to] in steps, that follow the headings. No piece may cross one of the ends. */
function fewestPieces(way, ds, ends, minRadius) {
  const n = way.length - 1;
  // The heading over the distance is flat on a straight and rises evenly on an arc. Find the fewest pieces that follow it.
  const S0 = [0];
  const S1 = [0];
  const S2 = [0];
  way.forEach((v, i) => {
    S0.push(S0[i] + v);
    S1.push(S1[i] + v * i);
    S2.push(S2[i] + v * v);
  });
  const sum = (S, a, b) => S[b + 1] - S[a];
  const I1 = (a, b) => (b * (b + 1) - (a - 1) * a) / 2;
  const I2 = (a, b) => (b * (b + 1) * (2 * b + 1) - (a - 1) * a * (2 * a - 1)) / 6;
  const price = 0.006;
  const best = [0];
  const from = [0];
  for (let b = 1; b <= n; b++) {
    best[b] = Infinity;
    for (let a = Math.max(0, b - 160); a < b; a++) {
      if (ends.some(w => w > a && w < b)) {
        continue;
      }
      const g = (way[b] - way[a]) / (b - a);
      const c = way[a] - g * a;
      const wrong =
        sum(S2, a, b) -
        2 * (g * sum(S1, a, b) + c * sum(S0, a, b)) +
        g * g * I2(a, b) +
        2 * g * c * I1(a, b) +
        c * c * (b - a + 1);
      const over = Math.max(0, Math.abs(g / ds) - 1 / minRadius) * 1e3;
      const cost = best[a] + Math.max(0, wrong) + price + over;
      if (cost < best[b]) {
        best[b] = cost;
        from[b] = a;
      }
    }
  }
  const pieces = [];
  for (let b = n; b > 0; b = from[b]) {
    pieces.unshift([from[b], b]);
  }
  return pieces;
}

/** Moves all pieces together until the whole lies on the map. */
function settle(trace, { pieces, heading, minRadius, straights, step }) {
  const [x0, z0] = trace.at(0);
  const values = [x0, z0, heading];
  const uses = pieces.map(p => ({
    length: p.fixed ? -1 : values.push(p.length / 100) - 1,
    bend: p.bend ? values.push(p.bend * 1000) - 1 : -1,
  }));
  const lengths = new Set(uses.map(u => u.length).filter(i => i > 0));
  const read = v => ({
    start: { x: v[0], z: v[1], heading: v[2] },
    pieces: pieces.map((p, i) => ({
      ...p,
      length: uses[i].length < 0 ? p.length : v[uses[i].length] * 100,
      bend: uses[i].bend < 0 ? 0 : v[uses[i].bend] / 1000,
    })),
  });
  const most = 1000 / minRadius;
  const problem = {
    // Lengths and bends stay near what the headings said, so that no curve wanders off along the line.
    grip: i => (i < 3 ? 0 : lengths.has(i) ? 100 : 0.1),
    nudge: i => (i < 2 ? 0.01 : i === 2 ? 1e-5 : 1e-4),
    limit: (v, i) => (lengths.has(i) ? Math.max(0.12, v) : i > 2 ? clamp(v, -most, most) : v),
    allowed: v =>
      read(v).pieces.every(p => p.length > 8 && Math.abs(p.bend) <= 1 / minRadius + 1e-9),
  };
  // First by place along the way, which finds the line from any distance. Then by distance to the side alone.
  let now = Float64Array.from(values);
  for (const measure of [missByPlace, missToTheSide]) {
    const miss = v => distances(trace, read(v), { measure, straights, step });
    now = leastSquares(now, Float64Array.from(values), { ...problem, miss });
  }
  return read(now);
}

const missByPlace = (trace, x, z, s) => {
  const [qx, qz] = trace.at(s);
  return [(x - qx) * 0.1, (z - qz) * 0.1];
};
const missToTheSide = (trace, x, z, s) => {
  const { d, side } = trace.near(x, z, s);
  return [d * side];
};

/** How far a plan lies from the trace, as many numbers that should all be zero.
 * The end and every fixed stretch count too: they stay where the map has them, or a shorter plan would seem the better one. */
function distances(trace, plan, { measure, straights, step }) {
  const n = Math.floor(trace.length / step);
  const long = plan.pieces.reduce((a, p) => a + p.length, 0);
  const all = [...walk(plan, step)];
  const out = [];
  let at = along(all);
  for (let i = 0; i <= n; i++) {
    const [x, z] = at((i * long) / n);
    out.push(...measure(trace, x, z, (i * trace.length) / n));
  }
  const end = all.at(-1);
  const last = trace.at(trace.length);
  out.push(end.x - last[0], end.z - last[1]);
  at = along(all);
  let s = 0;
  let k = 0;
  for (const p of plan.pieces) {
    if (p.fixed) {
      const [x, z] = at(s + p.length / 2);
      const [from, to] = straights[k++];
      const pin = trace.at((from + to) / 2);
      out.push((x - pin[0]) * 0.3, (z - pin[1]) * 0.3);
    }
    s += p.length;
  }
  return out;
}

/** Reads x, z at a distance from places in order. Each distance must be at least as far as the one asked before. */
function along(places) {
  let j = 0;
  return s => {
    while (j < places.length - 2 && places[j + 1].s < s) {
      j++;
    }
    const a = places[j];
    const b = places[j + 1];
    const t = (s - a.s) / (b.s - a.s);
    return [a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t];
  };
}

/**
 * Finds the values that make the sum of the squares of miss(values) small (the method of Levenberg and Marquardt): try how each value changes the
 * result, solve for the step that would be right if everything were linear, and take a smaller step whenever that made it worse.
 * grip(i) holds a value near where it began, nudge(i) is the change to try, limit(v, i) keeps a value in its range, allowed(values) may refuse a step.
 */
function leastSquares(now, began, { miss, grip, nudge, limit, allowed }) {
  const squares = list => list.reduce((a, v) => a + v * v, 0);
  const hold = v => v.reduce((a, x, i) => a + (i > 2 ? grip(i) * (x - began[i]) ** 2 : 0), 0);
  let off = miss(now);
  let total = squares(off);
  let damp = 1e-2;
  for (let turn = 0; turn < 60 && damp < 1e8; turn++) {
    const { A, b } = slopes(now, began, off, { miss, grip, nudge });
    let better = false;
    while (!better && damp < 1e8) {
      const damped = A.map((row, i) => row.map((v, j) => (i === j ? v * (1 + damp) + 1e-9 : v)));
      const step = solve(damped, b);
      const next = now.map((v, i) => v + step[i]).map(limit);
      if (allowed(next)) {
        const nextOff = miss(next);
        const nextTotal = squares(nextOff);
        if (nextTotal + hold(next) < total + hold(now) - 1e-6) {
          better = true;
          const gain = total - nextTotal;
          now = next;
          off = nextOff;
          total = nextTotal;
          damp = gain < 1e-3 ? 1e9 : Math.max(1e-6, damp / 5);
        }
      }
      if (!better) {
        damp *= 4;
      }
    }
  }
  return now;
}

/** The equations A x = b for the next step, from how much each value changes the result when it is nudged. */
function slopes(now, began, off, { miss, grip, nudge }) {
  const rows = [...now].map((_, i) => {
    const v = Float64Array.from(now);
    const h = nudge(i);
    v[i] += h;
    return miss(v).map((x, k) => (x - off[k]) / h);
  });
  const dot = (r, q) => r.reduce((t, x, k) => t + x * q[k], 0);
  return {
    A: rows.map((r, i) => rows.map((q, j) => dot(r, q) + (i === j ? grip(i) : 0))),
    b: rows.map((r, i) => -dot(r, off) - grip(i) * (now[i] - began[i])),
  };
}

/** Places along a plan, at least every so many metres and at the end of each piece: x, z, s, heading. */
export function* walk({ start, pieces }, every) {
  let { x, z, heading } = start;
  let s = 0;
  yield { x, z, s, heading };
  for (const { length, bend } of pieces) {
    const count = Math.max(1, Math.ceil(length / every));
    const d = length / count;
    for (let i = 0; i < count; i++) {
      const turn = bend * d;
      const chord = Math.abs(turn) > 1e-9 ? (2 * Math.sin(turn / 2)) / bend : d;
      x += Math.sin(heading + turn / 2) * chord;
      z += Math.cos(heading + turn / 2) * chord;
      heading += turn;
      s += d;
      yield { x, z, s, heading };
    }
  }
}

/**
 * Fits heights to the ground, given every `every` metres. steepest: the ruling slope. change: how much the slope may change
 * from one interval to the next. level: [from, to] stretches without a slope.
 */
export function fitHeights(ground, every, { steepest, change, level = [], weight = () => 1 }) {
  const n = ground.length;
  const most = Array.from({ length: n - 1 }, (_, i) =>
    level.some(([f, t]) => (i + 1) * every > f && i * every < t) ? 0 : steepest * every,
  );
  const turn = change * every;
  const stiff = 40;
  const rs = 2;
  const rc = 60;
  const h = Float64Array.from(ground);
  const w = ground.map((_, i) => weight(i * every));
  const slopes = new Float64Array(n - 1);
  const us = new Float64Array(n - 1);
  const turns = new Float64Array(n - 2);
  const ut = new Float64Array(n - 2);
  // A band of five numbers beside the diagonal, factored once.
  const B = Array.from({ length: n }, (_, i) => [w[i], 0, 0]);
  const add = (row, col, v) => {
    if (col >= row) {
      B[row][col - row] += v;
    }
  };
  for (let i = 0; i < n - 1; i++) {
    for (const [a, p] of [
      [i, -1],
      [i + 1, 1],
    ]) {
      for (const [b, q] of [
        [i, -1],
        [i + 1, 1],
      ]) {
        add(a, b, rs * p * q);
      }
    }
  }
  for (let i = 0; i < n - 2; i++) {
    for (const [a, p] of [
      [i, 1],
      [i + 1, -2],
      [i + 2, 1],
    ]) {
      for (const [b, q] of [
        [i, 1],
        [i + 1, -2],
        [i + 2, 1],
      ]) {
        add(a, b, (rc + stiff) * p * q);
      }
    }
  }
  const D = new Float64Array(n);
  const L = Array.from({ length: n }, () => [0, 0]); // L[i][k]: row i, column i - k - 1
  for (let i = 0; i < n; i++) {
    const two = i > 1 ? B[i - 2][2] / D[i - 2] : 0;
    const one = i > 0 ? (B[i - 1][1] - (i > 1 ? two * L[i - 1][0] * D[i - 2] : 0)) / D[i - 1] : 0;
    L[i] = [one, two];
    D[i] = B[i][0] - (i > 0 ? one * one * D[i - 1] : 0) - (i > 1 ? two * two * D[i - 2] : 0);
  }
  for (let round = 0; round < 6000; round++) {
    const r = Float64Array.from(ground, (g, i) => g * w[i]);
    for (let i = 0; i < n - 1; i++) {
      const v = rs * (slopes[i] - us[i]);
      r[i] -= v;
      r[i + 1] += v;
    }
    for (let i = 0; i < n - 2; i++) {
      const v = rc * (turns[i] - ut[i]);
      r[i] += v;
      r[i + 1] -= 2 * v;
      r[i + 2] += v;
    }
    for (let i = 0; i < n; i++) {
      r[i] -= (i > 0 ? L[i][0] * r[i - 1] : 0) + (i > 1 ? L[i][1] * r[i - 2] : 0);
    }
    for (let i = 0; i < n; i++) {
      r[i] /= D[i];
    }
    for (let i = n - 1; i >= 0; i--) {
      r[i] -= (i + 1 < n ? L[i + 1][0] * r[i + 1] : 0) + (i + 2 < n ? L[i + 2][1] * r[i + 2] : 0);
    }
    h.set(r);
    for (let i = 0; i < n - 1; i++) {
      const v = h[i + 1] - h[i] + us[i];
      slopes[i] = clamp(v, -most[i], most[i]);
      us[i] = v - slopes[i];
    }
    for (let i = 0; i < n - 2; i++) {
      const v = h[i + 2] - 2 * h[i + 1] + h[i] + ut[i];
      turns[i] = clamp(v, -turn, turn);
      ut[i] = v - turns[i];
    }
  }
  return h;
}
