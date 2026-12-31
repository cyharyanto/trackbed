// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Turns the land into triangles, one square at a time: fine near the track, coarse elsewhere, and cut open at tunnel mouths.

import { layered, noise, step } from '../random.js';

export class GroundSquares {
  constructor(land) {
    this.land = land;
    this.busyKnown = new Map();
  }

  /** Whether a square needs small triangles: the track runs through or beside it, or a farm is in it. */
  busy(cx, cz) {
    const key = this.land.cellKey(cx, cz);
    let busy = this.busyKnown.get(key);
    if (busy === undefined) {
      const { square } = this.land;
      const span = square / 4;
      // On a small device the memory goes to the ground beside the track.
      const isRoomy = this.land.finest > this.land.detail * 4;
      busy =
        isRoomy &&
        this.land.fine.some(
          ({ x, z }) => Math.floor(x / square) === cx && Math.floor(z / square) === cz,
        );
      for (let i = 0; i <= 4 && !busy; i++) {
        for (let j = 0; j <= 4 && !busy; j++) {
          busy =
            this.land.nearest(cx * square + i * span, cz * square + j * span).distance <
            (this.land.small ? 16 : 60);
        }
      }
      this.busyKnown.set(key, busy);
    }
    return busy;
  }

  /**
   * One square of ground, as shapes without a screen: positions, colours, normals and triangles. Every edge inside it and
   * between it and its neighbours is shared by exactly two triangles, except where a tunnel mouth is left open.
   * Written as a generator, so that the work can be spread over several pictures.
   */
  // eslint-disable-next-line max-lines-per-function -- TODO: It hands back control in the middle of its work, so that no frame is late. Make each stage a generator of its own.
  *shape(cx, cz) {
    const { square, detail } = this.land;
    const fine = this.busy(cx, cz);
    const cells = fine ? this.land.finest : detail;
    const m = cells + 1;
    const size = square / cells;
    const x0 = cx * square;
    const z0 = cz * square;
    const wide = m + 2;
    // One row more on every side, so that slopes agree with the neighbours at the edges.
    const heights = new Float64Array(wide * wide);
    const nears = new Array(wide * wide);
    const position = [];
    const colour = [];
    const normal = [];
    const index = [];
    for (let j = 0; j < wide; j++) {
      for (let k = 0; k < wide; k++) {
        const x = x0 + (k - 1) * size;
        const z = z0 + (j - 1) * size;
        const near = (nears[j * wide + k] = this.land.nearest(x, z));
        heights[j * wide + k] = this.land.height(x, z, near);
      }
      yield;
    }
    for (let j = 0; j < m; j++) {
      for (let k = 0; k < m; k++) {
        const x = x0 + k * size;
        const z = z0 + j * size;
        const i = (j + 1) * wide + k + 1;
        const near = nears[i];
        position.push(x, heights[i], z);
        const nx = heights[i - 1] - heights[i + 1];
        const nz = heights[i - wide] - heights[i + wide];
        const long = Math.hypot(nx, 2 * size, nz);
        normal.push(nx / long, (2 * size) / long, nz / long);
        const worn = this.land
          .clearings(x, z)
          .some(([ax, az, r, type]) => type === 'path' && (ax - x) ** 2 + (az - z) ** 2 < r * r)
          ? 0.85
          : 0;
        const wet = this.land.isWet(x, z) ? 0.75 : 0;
        const patch = step(0.2, 0.55, layered(x / 14, z / 14, this.land.seed + 91, 3)) * 0.35;
        colour.push(
          this.land.dryness(x, z, near) / this.land.climate.ground.drought,
          Math.min(
            1,
            Math.max(
              worn,
              wet,
              patch,
              (near.kind === 1
                ? 0
                : 1 -
                  step(
                    this.land.flat * 0.7,
                    this.land.flat * 1.7,
                    near.distance +
                      noise(x / 1.7, z / 1.7, this.land.seed + 3) * this.land.flat * 0.3,
                  )) * 0.95,
            ),
          ),
          0.9 + noise(x / 21, z / 21, this.land.seed + 5) * 0.12,
        );
      }
      if (j % 2) {
        yield;
      }
    }
    // Beside a coarser neighbour, points on the edge are drawn together onto the points that it has.
    const ratio = fine ? this.land.finest / detail : 1;
    const snap = v => Math.round(v / ratio) * ratio;
    const edges =
      ratio > 1
        ? {
            w: !this.busy(cx - 1, cz),
            e: !this.busy(cx + 1, cz),
            n: !this.busy(cx, cz - 1),
            s: !this.busy(cx, cz + 1),
          }
        : {};
    const point = (j, k) => {
      if ((j === 0 && edges.n) || (j === cells && edges.s)) {
        k = snap(k);
      }
      if ((k === 0 && edges.w) || (k === cells && edges.e)) {
        j = snap(j);
      }
      return j * m + k;
    };
    const face = (a, b, c) => {
      if (a !== b && b !== c && a !== c) {
        index.push(a, b, c);
      }
    };
    for (let j = 0; j < cells; j++) {
      for (let k = 0; k < cells; k++) {
        const a = point(j, k);
        const b = point(j, k + 1);
        const c = point(j + 1, k);
        const d = point(j + 1, k + 1);
        if ((j + k) % 2) {
          face(a, c, b);
          face(b, c, d);
        } else {
          face(a, c, d);
          face(a, d, b);
        }
      }
    }
    const ground = { position, colour, normal, index, openings: [] };
    for (const portal of this.land.portals) {
      if (
        portal.x > x0 - portal.reach - size &&
        portal.x < x0 + square + portal.reach + size &&
        portal.z > z0 - portal.reach - size &&
        portal.z < z0 + square + portal.reach + size
      ) {
        yield* this.cutMouth(ground, portal);
      }
    }
    return ground;
  }

  // Cuts the ground along the plane of a tunnel mouth. In front it lies at the foot of the cutting, behind it is the hill.
  // The step between the two is closed by upright faces, except where the stone front with the opening stands.
  *cutMouth(ground, portal) {
    const { position: p, colour, normal, index } = ground;
    const { x, z, ox, oz, reach, face } = portal;
    const made = new Map();
    const out = [];
    const ahead = i => {
      const d = (p[i * 3] - x) * ox + (p[i * 3 + 2] - z) * oz;
      return d === 0 ? 1e-9 : d;
    };
    const across = i => (p[i * 3] - x) * -oz + (p[i * 3 + 2] - z) * ox;
    const add = (px, py, pz, from) => {
      p.push(px, py, pz);
      colour.push(colour[from * 3], 0.9, colour[from * 3 + 2]);
      normal.push(normal[from * 3], normal[from * 3 + 1], normal[from * 3 + 2]);
      return p.length / 3 - 1;
    };
    // Where the plane meets the edge from i to j: one point for each side of it, or null when it does not cut here.
    const meet = (i, j) => {
      if (p[i * 3] > p[j * 3] || (p[i * 3] === p[j * 3] && p[i * 3 + 2] > p[j * 3 + 2])) {
        [i, j] = [j, i];
      }
      const key = i * 1e7 + j;
      if (made.has(key)) {
        return made.get(key);
      }
      const a = ahead(i);
      const b = ahead(j);
      let points = null;
      if (a * b < 0) {
        const t = a / (a - b);
        const px = p[i * 3] + (p[j * 3] - p[i * 3]) * t;
        const pz = p[i * 3 + 2] + (p[j * 3 + 2] - p[i * 3 + 2]) * t;
        if (Math.hypot(px - x, pz - z) < reach * 0.96) {
          const near = this.land.nearest(px, pz);
          points = [
            add(px, this.land.height(px, pz, near, 1), pz, i),
            add(px, this.land.height(px, pz, near, -1), pz, i),
          ];
        }
      }
      made.set(key, points);
      return points;
    };
    const stand = (a, b) => {
      // a and b are [in front, behind]
      const from = across(a[0]);
      const to = across(b[0]);
      if (Math.max(Math.abs(from), Math.abs(to)) <= face) {
        return ground.openings.push([a, b]);
      }
      const facing =
        from > to ? [a[0], b[0], b[1], a[0], b[1], a[1]] : [b[0], a[0], a[1], b[0], a[1], b[1]];
      for (let n = 0; n < 6; n += 3) {
        if (new Set(facing.slice(n, n + 3)).size === 3) {
          out.push(...facing.slice(n, n + 3));
        }
      }
    };
    for (let n = 0; n < index.length; n += 3) {
      if (n % 1500 === 1497) {
        yield;
      }
      const t = [index[n], index[n + 1], index[n + 2]];
      if (t.every(i => Math.hypot(p[i * 3] - x, p[i * 3 + 2] - z) > reach * 1.4)) {
        out.push(...t);
        continue;
      }
      const cuts = [0, 1, 2].map(k => meet(t[k], t[(k + 1) % 3]));
      const count = cuts.filter(Boolean).length;
      if (!count) {
        out.push(...t);
        continue;
      }
      if (count === 2) {
        const k = cuts.findIndex((c, i) => c && cuts[(i + 2) % 3]);
        const top = t[k];
        const b = t[(k + 1) % 3];
        const c = t[(k + 2) % 3];
        const s = ahead(top) > 0 ? 0 : 1;
        const P = cuts[k];
        const Q = cuts[(k + 2) % 3];
        out.push(top, P[s], Q[s], P[1 - s], b, c, P[1 - s], c, Q[1 - s]);
        stand(P, Q);
      } else {
        const k = cuts.findIndex(Boolean);
        const a = t[k];
        const b = t[(k + 1) % 3];
        const c = t[(k + 2) % 3];
        const s = ahead(a) > 0 ? 0 : 1;
        const P = cuts[k];
        out.push(a, P[s], c, P[1 - s], b, c);
        if (P[0] !== P[1]) {
          out.push(P[s], P[1 - s], c);
        }
      }
    }
    ground.index = out;
  }
}
