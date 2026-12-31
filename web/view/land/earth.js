// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The shape of the land: how high it is at each place, where the track, valleys, tunnel mouths and buildings lie, and where nothing may grow.
// Nothing is drawn here.

import { Euler, Matrix4, Quaternion, Vector3 } from '../maths.js';
import { layered, noise, step } from '../random.js';
import { levelPlaces } from '../scenery.js';
import { dammed, isInDam } from './dams.js';
import { townGround } from './towns.js';

const LEAN = 0.52; // how far cuttings and banks rise for each metre outwards
const CELL = 64;
const RELIEF = { hills: 34, above: 3 }; // metres that hills rise and fall, and that the land lies above the line on average

// What grows, and the colour of the earth and grass. dry: how far grass turns to straw. trees are kinds in makeTrees().
export class Earth {
  constructor(railway, scenery, seed) {
    Object.assign(this, { scenery, seed });
    this.small = railway.gauge < 0.7;
    this.climate = scenery.climate; // all of it: see climate.js
    this.scale = this.small ? 0.3 : 1; // small railways need small earthworks
    this.flat = 3.3 * this.scale; // half width of level ground beside the centre line
    this.drop = 0.5 * this.scale - railway.railTop; // ground below the track line
    this.wall = this.small ? 0.74 : 3.1; // half width inside a tunnel
    this.cell = this.small ? 8 : 32;
    this.cells = new Map();
    this.far = [];
    this.keepClear = [];
    this.clear = new Map();
    this.cleared = 0;
    this.lattice = new Map();
    this.candidates = new Map();
    this.features = scenery.features;
    this.cover = scenery.around?.cover ?? null; // what grows in a real place, where a map says so
    this.villages = [];
    this.terraces = null; // fields of rice: see rice-fields.js
    this.towns = [];
    this.dams = []; // settle() in farms.js fills these three
    this.homes = [];
    this.fine = []; // places where the ground is drawn finely, as it is beside the track
    this.tunnels = this.features.filter(f => f.type === 'tunnel');
    this.crossings = this.features
      .filter(f => f.type === 'bridge' || f.type === 'viaduct')
      .map(f => this.valley(f));
    this.index(railway.track);
    this.level = levelPlaces(railway, scenery).map(p => ({
      ...p,
      reach: Math.hypot(p.long, p.wide) + (this.small ? 16 : CELL),
    }));
    this.bridgeEnds = scenery.features
      .filter(f => f.type === 'bridge' || f.type === 'viaduct')
      .flatMap(f =>
        [
          [f.points[0], f.points[1]],
          [f.points.at(-1), f.points.at(-2)],
        ].map(([[x, y, z], [bx, , bz]]) => {
          const long = Math.hypot(bx - x, bz - z);
          return { x, y, z, ix: (bx - x) / long, iz: (bz - z) / long };
        }),
      );
    // The stone front of a tunnel: half its width, and its height above the track line.
    this.front = {
      face: this.wall - 0.04 + (this.small ? 1.6 : 4.4),
      high:
        railway.railTop + (this.small ? 1.3 : 3.3) + this.wall - 0.04 + (this.small ? 0.42 : 1.5),
    };
    this.portals = this.tunnels.flatMap(f =>
      [
        [f.points[0], f.points[1]],
        [f.points.at(-1), f.points.at(-2)],
      ].map(([[x, y, z], [bx, , bz]]) => {
        const long = Math.hypot(x - bx, z - bz);
        const ox = (x - bx) / long;
        const oz = (z - bz) / long; // points out of the tunnel
        return { x, y, z, ox, oz, reach: this.small ? 10 : 26, ...this.front };
      }),
    );
  }

  // A stream or dip that the line crosses. It wanders a little, and always the same way.
  valley(f) {
    const middle = f.points[Math.floor(f.points.length / 2)];
    const [x, y, z, heading] = middle;
    const turn = heading + ((f.angle ?? 90) * Math.PI) / 180;
    const k = this.small ? 1 : 5;
    const points = [];
    for (let s = -70; s <= 70; s += 2) {
      const bend = Math.sin(s * 0.09) * 1.6 + Math.sin(s * 0.041 + 1) * 3.2 - Math.sin(1) * 3.2;
      const along = s * k;
      const across = bend * k * Math.min(1, Math.abs(s) / 14);
      points.push([
        x + Math.sin(turn) * along + Math.cos(turn) * across,
        z - Math.cos(turn) * along + Math.sin(turn) * across,
      ]);
    }
    const span = Math.hypot(
      f.points.at(-1)[0] - f.points[0][0],
      f.points.at(-1)[2] - f.points[0][2],
    );
    return {
      points,
      bed: y - f.depth,
      half: f.water ? span * 0.09 : span * 0.05,
      slope: f.depth / (span * 0.36),
      water: f.water,
      reach: 70 * k,
    };
  }

  index(track) {
    const seen = new Set();
    const on = (list, x, z) =>
      list.some(f =>
        f.points.some((p, i) => {
          const q = f.points[i + 1];
          if (!q) {
            return false;
          }
          const dx = q[0] - p[0];
          const dz = q[2] - p[2];
          const t = ((x - p[0]) * dx + (z - p[2]) * dz) / (dx * dx + dz * dz);
          return (
            t >= -0.001 && t <= 1.001 && Math.hypot(p[0] + dx * t - x, p[2] + dz * t - z) < 0.4
          );
        }),
      );
    const bridges = this.features.filter(f => f.type === 'bridge' || f.type === 'viaduct');
    for (const points of track) {
      for (let i = 3; i < points.length; i += 3) {
        // Long parts are cut, so that a tunnel mouth falls where it should.
        const ax = points[i - 3];
        const ay = points[i - 2];
        const az = points[i - 1];
        const bx = points[i];
        const by = points[i + 1];
        const bz = points[i + 2];
        const cuts = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / (this.small ? 0.5 : 4)));
        for (let c = 0; c < cuts; c++) {
          const t = c / cuts;
          const u = (c + 1) / cuts;
          const at = v => [ax + (bx - ax) * v, ay + (by - ay) * v, az + (bz - az) * v];
          const from = at(t);
          const to = at(u);
          const mid = at((t + u) / 2);
          const part = [
            ...from,
            ...to,
            on(this.tunnels, mid[0], mid[2]) ? 1 : on(bridges, mid[0], mid[2]) ? 2 : 0,
          ];
          const key = this.cellKey(Math.floor(mid[0] / this.cell), Math.floor(mid[2] / this.cell));
          if (!this.cells.has(key)) {
            this.cells.set(key, []);
          }
          this.cells.get(key).push(part);
        }
        const wide = this.small ? 40 : 160;
        const place = `${Math.floor(ax / wide)},${Math.floor(az / wide)}`;
        if (!seen.has(place)) {
          seen.add(place);
          this.far.push([ax, ay, az]);
        }
      }
    }
  }

  cellKey(i, j) {
    return (i + 32768) * 65536 + j + 32768;
  }

  /** The nearest track within CELL metres or so: how far, how high, and whether it is in a tunnel (1) or on a bridge (2). */
  nearest(x, z) {
    const tile = this.small ? 2 : 8;
    const i = Math.floor(x / tile);
    const j = Math.floor(z / tile);
    const key = this.cellKey(i, j);
    let parts = this.candidates.get(key);
    if (parts === undefined) {
      parts = this.candidatesFor((i + 0.5) * tile, (j + 0.5) * tile, tile * Math.SQRT1_2);
      this.candidates.set(key, parts);
    }
    let best = Infinity;
    let height = 0;
    let kind = 0;
    for (let n = 0; n < parts.length; n += 7) {
      const ax = parts[n];
      const az = parts[n + 2];
      const dx = parts[n + 3] - ax;
      const dz = parts[n + 5] - az;
      const t = Math.min(
        1,
        Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)),
      );
      const d = (ax + dx * t - x) ** 2 + (az + dz * t - z) ** 2;
      if (d < best) {
        best = d;
        height = parts[n + 1] + (parts[n + 4] - parts[n + 1]) * t;
        kind = parts[n + 6];
      }
    }
    return { distance: Math.sqrt(best), height, kind };
  }

  // Every piece of track that could be the nearest to some place within reach of this one. A piece further from the middle
  // than the nearest piece is, by more than twice the reach, can never be.
  candidatesFor(x, z, reach) {
    const { cell, cells } = this;
    const wide = CELL + reach + 4;
    const found = [];
    let least = CELL + reach;
    for (let i = Math.floor((x - wide) / cell); i <= Math.floor((x + wide) / cell); i++) {
      for (let j = Math.floor((z - wide) / cell); j <= Math.floor((z + wide) / cell); j++) {
        for (const part of cells.get(this.cellKey(i, j)) ?? []) {
          const [ax, , az, bx, , bz] = part;
          const dx = bx - ax;
          const dz = bz - az;
          const t = Math.min(
            1,
            Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)),
          );
          const d = Math.hypot(ax + dx * t - x, az + dz * t - z);
          if (d <= least + 2 * reach) {
            found.push([d, part]);
            if (d < least) {
              least = d;
            }
          }
        }
      }
    }
    return Float64Array.from(
      found.filter(([d]) => d <= least + 2 * reach + 1e-9).flatMap(([, part]) => part),
    );
  }

  // The broad shape of the land changes slowly, so it is worked out on a wide lattice and blended smoothly between.
  broad(x, z) {
    const wide = this.small ? 10 : 24;
    const { hills, above } = this.climate.relief ?? RELIEF;
    const u = x / wide;
    const v = z / wide;
    const i = Math.floor(u);
    const j = Math.floor(v);
    const a = u - i;
    const b = v - j;
    const point = (m, n) => {
      const key = this.cellKey(m, n);
      let height = this.lattice.get(key);
      if (height === undefined) {
        const px = m * wide;
        const pz = n * wide;
        let sum = 0;
        let weight = 0;
        for (const [fx, fy, fz] of this.far) {
          const w = 1 / ((fx - px) ** 2 + (fz - pz) ** 2 + 900) ** 1.5;
          sum += fy * w;
          weight += w;
        }
        height =
          sum / weight +
          (layered(px / 620, pz / 620, this.seed, 4) * hills + above) * (this.small ? 0.25 : 1);
        this.lattice.set(key, height);
      }
      return height;
    };
    return cubic(
      b,
      cubic(a, point(i - 1, j - 1), point(i, j - 1), point(i + 1, j - 1), point(i + 2, j - 1)),
      cubic(a, point(i - 1, j), point(i, j), point(i + 1, j), point(i + 2, j)),
      cubic(a, point(i - 1, j + 1), point(i, j + 1), point(i + 1, j + 1), point(i + 2, j + 1)),
      cubic(a, point(i - 1, j + 2), point(i, j + 2), point(i + 1, j + 2), point(i + 2, j + 2)),
    );
  }

  natural(x, z) {
    const { terrain } = this.scenery;
    const bumps = layered(x / 90, z / 90, this.seed + 7, 3);
    const fine = noise(x / 7, z / 7, this.seed + 19) * 0.12 * (this.small ? 0.5 : 1);
    let height;
    const measured = terrain && this.measured(terrain, x, z);
    if (measured) {
      height =
        (measured[1] < 1
          ? measured[0] * measured[1] +
            (this.broad(x, z) + bumps * 3.2 * this.scale) * (1 - measured[1])
          : measured[0]) + fine;
    } else {
      height = this.broad(x, z) + bumps * 3.2 * this.scale + fine;
    }
    for (const tunnel of this.tunnels) {
      let best = Infinity;
      let base = 0;
      for (const [px, py, pz] of tunnel.points) {
        const d = (px - x) ** 2 + (pz - z) ** 2;
        if (d < best) {
          best = d;
          base = py;
        }
      }
      const width = tunnel.hill * (this.small ? 3.2 : 4.5);
      const d = Math.sqrt(best);
      if (d < width) {
        height = Math.max(
          height,
          base +
            (tunnel.hill + bumps * 0.25 * tunnel.hill) * (1 - step(0, width, d)) +
            (height - base) * step(width * 0.4, width, d),
        );
      }
    }
    for (const valley of this.crossings) {
      const [mx, mz] = valley.points[35];
      if (Math.hypot(mx - x, mz - z) > valley.reach) {
        continue;
      }
      let best = Infinity;
      for (let i = 1; i < valley.points.length; i++) {
        const [ax, az] = valley.points[i - 1];
        const [bx, bz] = valley.points[i];
        const dx = bx - ax;
        const dz = bz - az;
        const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
        best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z));
      }
      const fade = step(valley.reach, valley.reach * 0.7, Math.hypot(mx - x, mz - z));
      const carved =
        valley.bed +
        Math.max(0, best - valley.half) * valley.slope +
        step(0, valley.half * 1.4, best) * 0.3 * this.scale;
      height += Math.min(0, carved - height) * fade;
    }
    height = this.towns.reduce((ground, town) => townGround(town, x, z, ground), height);
    return this.dams.reduce((ground, dam) => dammed(dam, x, z, ground), height);
  }

  // Heights measured in the real place, as a grid the route supplies: the height, and how much it counts. At the edge of the
  // grid it gives way to invented land.
  measured({ x, z, step: size, columns, rows, heights }, px, pz) {
    const u = (px - x) / size;
    const v = (pz - z) / size;
    const i = Math.floor(u);
    const j = Math.floor(v);
    if (i < 0 || j < 0 || i >= columns - 1 || j >= rows - 1) {
      return null;
    }
    const a = u - i;
    const b = v - j;
    const at = (m, n) =>
      heights[Math.min(rows - 1, Math.max(0, n)) * columns + Math.min(columns - 1, Math.max(0, m))];
    const row = n => cubic(a, at(i - 1, n), at(i, n), at(i + 1, n), at(i + 2, n));
    const edge = Math.min(u, v, columns - 1 - u, rows - 1 - v) * size;
    return [cubic(b, row(j - 1), row(j), row(j + 1), row(j + 2)), step(0, 700, edge)];
  }

  /** The nearest tunnel mouth within wide metres, if any: the mouth, how far in front of it the place lies, and how far away it is. */
  portalAt(x, z, wide) {
    let best = null;
    let least = wide;
    for (const portal of this.portals) {
      const dx = x - portal.x;
      const dz = z - portal.z;
      const away = Math.hypot(dx, dz);
      if (away < least) {
        least = away;
        best = [portal, dx * portal.ox + dz * portal.oz, away];
      }
    }
    return best;
  }

  /** The height of the ground. At a tunnel mouth the ground is cut: side says which part is meant, 1 in front or -1 behind. */
  height(x, z, near = this.nearest(x, z), side = 0) {
    const ground = this.worked(x, z, near, side);
    return this.terraces ? this.terraces.shape(x, z, ground) : ground;
  }

  /** The ground with the earthworks of the railway and level places for buildings, but without terraces. */
  worked(x, z, near, side) {
    let natural = this.natural(x, z);
    // The land is level where buildings stand, and slopes away from there.
    for (const p of this.level) {
      const dx = x - p.x;
      const dz = z - p.z;
      if (dx * dx + dz * dz > p.reach * p.reach) {
        continue;
      }
      const away = Math.hypot(
        Math.max(0, Math.abs(dx * p.ux + dz * p.uz) - p.long),
        Math.max(0, Math.abs(dz * p.ux - dx * p.uz) - p.wide),
      );
      const level = p.y - this.drop;
      natural = Math.min(level + away * LEAN, Math.max(level - away * LEAN, natural));
    }
    if (near.distance > CELL * 0.95) {
      return natural;
    }
    // Under a bridge the land keeps its own shape, but never rises into the track. At each end the bank runs down under it.
    if (near.kind === 2) {
      let bank = -Infinity;
      for (const end of this.bridgeEnds) {
        const dx = x - end.x;
        const dz = z - end.z;
        const under = dx * end.ix + dz * end.iz;
        if (under >= 0 && under < CELL && dx * dx + dz * dz < CELL * CELL) {
          bank = Math.max(
            bank,
            end.y -
              this.drop -
              Math.max(0, near.distance - this.flat) * LEAN -
              under * 0.9 -
              Math.min(under * 2, 1.2 * this.scale),
          );
        }
      }
      return Math.max(
        bank,
        near.distance < this.flat ? Math.min(natural, near.height - this.drop) : natural,
      );
    }
    const mouth = this.portals.length ? this.portalAt(x, z, this.small ? 16 : CELL) : null;
    if (!mouth && near.kind === 1) {
      return natural;
    }
    // Cuttings and banks lean back, then run out into the land. Beside a tunnel mouth they stand steeper, so that they
    // reach the top of its stone front where the front ends.
    const formation = near.height - this.drop;
    const beyond = Math.max(0, near.distance - this.flat);
    let slope = beyond * LEAN;
    if (mouth) {
      const { face, high, reach } = mouth[0];
      const foot = face - this.flat;
      slope +=
        (high + this.drop - foot * LEAN) *
        Math.min(1, beyond / foot) *
        (1 - step(face, reach, mouth[2]));
    }
    const cut = formation + Math.min(slope, Math.max(-slope, natural - formation));
    const shaped = cut + (natural - cut) * step(CELL * 0.55, CELL * 0.95, near.distance);
    // Behind the mouth, the hill rises from the top of the stone front.
    const behind = mouth && (mouth[2] < mouth[0].reach ? (side || mouth[1]) < 0 : near.kind === 1);
    return behind
      ? Math.max(
          shaped,
          Math.min(
            natural,
            mouth[0].y + mouth[0].high - 0.05 * this.scale + Math.max(0, -mouth[1]) * 0.6,
          ),
        )
      : shaped;
  }

  // Places kept free of plants, found again by where they are.
  clearings(x, z) {
    for (; this.cleared < this.keepClear.length; this.cleared++) {
      const place = this.keepClear[this.cleared];
      const [px, pz, r] = place;
      const reach = r + 4;
      for (let i = Math.floor((px - reach) / 16); i <= Math.floor((px + reach) / 16); i++) {
        for (let j = Math.floor((pz - reach) / 16); j <= Math.floor((pz + reach) / 16); j++) {
          const key = this.cellKey(i, j);
          if (!this.clear.has(key)) {
            this.clear.set(key, []);
          }
          this.clear.get(key).push(place);
        }
      }
    }
    return this.clear.get(this.cellKey(Math.floor(x / 16), Math.floor(z / 16))) ?? [];
  }
  isClear(x, z, margin) {
    return this.clearings(x, z).every(
      ([ax, az, r]) => (ax - x) ** 2 + (az - z) ** 2 > (r + Math.min(margin, 4)) ** 2,
    );
  }
  isWet(x, z) {
    return (
      this.crossings.some(
        v =>
          v.water &&
          Math.hypot(v.points[35][0] - x, v.points[35][1] - z) < v.reach * 1.2 &&
          v.points.some(([ax, az]) => Math.hypot(ax - x, az - z) < v.half * 2.4),
      ) || this.dams.some(dam => isInDam(dam, x, z))
    );
  }

  /** Whether a place lies beyond the railway's fence, where stock keeps the grass short. */
  isGrazed(near) {
    const { paddock, verge } = this.climate;
    return !!paddock && near.distance > verge.fence;
  }

  /** How dry the grass is, from 0 to 1, by the pattern of the land. Between the track and its fence nothing grazes, so it stands dry there. */
  dryness(x, z, near, [from, to] = [-0.3, 0.42]) {
    const { paddock, ground } = this.climate;
    const arid = step(from, to, layered(x / 120, z / 120, this.seed + 31, 4));
    if (!paddock) {
      return arid * ground.drought;
    }
    return this.isGrazed(near) ? arid * paddock.drought : Math.max(0.6, arid) * ground.drought;
  }

  /** How thick grass grows, how high it is and how much of it wilts, beside grass that nobody grazes: 1 for each. */
  growth(near) {
    const { paddock, verge } = this.climate;
    if (!paddock) {
      return { thick: 0, height: 1, wilts: 1 };
    }
    return this.isGrazed(near)
      ? { thick: 0.1, height: paddock.height, wilts: 0.25 }
      : { thick: verge.thick, height: verge.height, wilts: 1 };
  }

  /** Where a plant stands: upright or a little askew, on the ground, and turned at random. */
  standing(x, z, near, scale, random, tint, lean = 0) {
    const turn = new Quaternion().setFromEuler(
      new Euler((random() - 0.5) * lean, random() * 6.283, (random() - 0.5) * lean),
    );
    return {
      matrix: new Matrix4().compose(
        new Vector3(x, this.height(x, z, near), z),
        turn,
        new Vector3(scale, scale * (0.88 + random() * 0.26), scale),
      ),
      tint,
    };
  }

  // --- ground ---
}

// A smooth curve through b and c, guided by their neighbours a and d.
const cubic = (t, a, b, c, d) =>
  b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
