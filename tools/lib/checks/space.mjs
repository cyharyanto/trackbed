// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Checks that nothing stands where trains pass.

// Whether a triangle, given as nine numbers, touches a box around the origin with these half sizes.
function touches(t, hx, hy, hz) {
  const e = [
    t[3] - t[0],
    t[4] - t[1],
    t[5] - t[2],
    t[6] - t[3],
    t[7] - t[4],
    t[8] - t[5],
    t[0] - t[6],
    t[1] - t[7],
    t[2] - t[8],
  ];
  const parted = (x, y, z) => {
    const a = t[0] * x + t[1] * y + t[2] * z;
    const b = t[3] * x + t[4] * y + t[5] * z;
    const c = t[6] * x + t[7] * y + t[8] * z;
    const r = hx * Math.abs(x) + hy * Math.abs(y) + hz * Math.abs(z);
    return Math.min(a, b, c) > r || Math.max(a, b, c) < -r;
  };
  if (parted(1, 0, 0) || parted(0, 1, 0) || parted(0, 0, 1)) {
    return false;
  }
  for (let i = 0; i < 9; i += 3) {
    if (
      parted(0, -e[i + 2], e[i + 1]) ||
      parted(e[i + 2], 0, -e[i]) ||
      parted(-e[i + 1], e[i], 0)
    ) {
      return false;
    }
  }
  return !parted(e[1] * e[5] - e[2] * e[4], e[2] * e[3] - e[0] * e[5], e[0] * e[4] - e[1] * e[3]);
}

const TRAIN = { check: 'inside the train space', text: 'stands in the space of a passing train' };

/**
 * Collects everything that stands in a space along every track, by default that of a passing train. railTop: how high above
 * the line of the track the space begins. says: what a fault is called.
 */
export class SpaceCheck {
  constructor(tracks, space, railTop, every, says = TRAIN) {
    Object.assign(this, { space, railTop, every, says, cell: 6 });
    Object.assign(this, { grid: new Map(), found: new Map() });
    for (const { points } of tracks) {
      for (const p of points) {
        const key = this.key(Math.floor(p.x / this.cell), Math.floor(p.z / this.cell));
        if (!this.grid.has(key)) {
          this.grid.set(key, []);
        }
        this.grid.get(key).push(p);
      }
    }
    this.wide = space.half + every;
  }
  key(i, j) {
    return (i + 32768) * 65536 + j + 32768;
  }

  near(x0, z0, x1, z1) {
    const { cell, wide } = this;
    const found = [];
    for (let i = Math.floor((x0 - wide) / cell); i <= Math.floor((x1 + wide) / cell); i++) {
      for (let j = Math.floor((z0 - wide) / cell); j <= Math.floor((z1 + wide) / cell); j++) {
        const list = this.grid.get(this.key(i, j));
        if (list) {
          for (const p of list) {
            if (p.x > x0 - wide && p.x < x1 + wide && p.z > z0 - wide && p.z < z1 + wide) {
              found.push(p);
            }
          }
        }
      }
    }
    return found;
  }

  /** The points of the track that a buffer stop closes, beside which it may stand: the last ones of a track that ends there. */
  closedBy({ x, z, long }) {
    const all = [...this.grid.values()].flat();
    const away = p => Math.hypot(p.x - x, p.z - z);
    const part = all.reduce((best, p) => (away(p) < away(best) ? p : best)).part;
    const own = [];
    let first = Infinity;
    let last = -Infinity;
    let end = null;
    for (const p of all) {
      if (p.part === part) {
        first = Math.min(first, p.s);
        last = Math.max(last, p.s);
        const d = away(p);
        if (d < long + this.every) {
          own.push(p);
        }
        if (!end || d < end.d) {
          end = { d, s: p.s };
        }
      }
    }
    return new Set(
      end && end.d <= this.every && (end.s - first < this.every || last - end.s < this.every)
        ? own
        : [],
    );
  }

  triangle(what, t, closed = null) {
    const x0 = Math.min(t[0], t[3], t[6]);
    const x1 = Math.max(t[0], t[3], t[6]);
    const z0 = Math.min(t[2], t[5], t[8]);
    const z1 = Math.max(t[2], t[5], t[8]);
    const low = Math.min(t[1], t[4], t[7]);
    const high = Math.max(t[1], t[4], t[7]);
    for (const p of this.near(x0, z0, x1, z1)) {
      if (closed?.has(p)) {
        continue;
      }
      const base = p.y + this.railTop;
      if (low > base + this.space.height || high < base) {
        continue;
      }
      const c = Math.cos(p.heading);
      const s = Math.sin(p.heading);
      const local = [];
      for (let i = 0; i < 9; i += 3) {
        const dx = t[i] - p.x;
        const dz = t[i + 2] - p.z;
        local.push(dx * c + dz * s, t[i + 1] - base, dx * s - dz * c);
      }
      for (const box of this.space.boxes) {
        const half = box.half + this.space.swing(p.radius);
        const middle = (box.from + box.to) / 2;
        const moved = local.map((v, i) => (i % 3 === 1 ? v - middle : v));
        if (!touches(moved, half, (box.to - box.from) / 2, this.every * 0.6)) {
          continue;
        }
        const name = `${what} ${p.part} ${Math.round(p.s / 12)}`;
        if (!this.found.has(name)) {
          this.found.set(name, {
            check: this.says.check,
            text: `${what} ${this.says.text}, on track part ${p.part}, ${p.s.toFixed(1)} m along it`,
            x: p.x,
            z: p.z,
          });
        }
        return true;
      }
    }
    return false;
  }

  /** Tests a mesh, instanced or not. nearest: how far a place is from any track, so that far things are passed over quickly. */
  mesh(what, mesh, THREE, nearest, closed = null) {
    const shape = mesh.geometry;
    const p = shape.attributes.position;
    const index = shape.index;
    if (!p) {
      return;
    }
    shape.boundingSphere ?? shape.computeBoundingSphere();
    const count = mesh.isInstancedMesh ? mesh.count : 1;
    const matrix = new THREE.Matrix4();
    const v = new THREE.Vector3();
    const sphere = new THREE.Sphere();
    mesh.updateWorldMatrix(true, false);
    for (let n = 0; n < count; n++) {
      if (mesh.isInstancedMesh) {
        mesh.getMatrixAt(n, matrix);
        matrix.premultiply(mesh.matrixWorld);
      } else {
        matrix.copy(mesh.matrixWorld);
      }
      sphere.copy(shape.boundingSphere).applyMatrix4(matrix);
      if (
        sphere.radius < 40 &&
        nearest(sphere.center.x, sphere.center.z) > sphere.radius + this.space.half + 2
      ) {
        continue;
      }
      const moved = new Float64Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(matrix);
        moved[i * 3] = v.x;
        moved[i * 3 + 1] = v.y;
        moved[i * 3 + 2] = v.z;
      }
      const total = index ? index.count : p.count;
      const t = new Float64Array(9);
      for (let i = 0; i < total; i += 3) {
        for (let k = 0; k < 3; k++) {
          const a = (index ? index.getX(i + k) : i + k) * 3;
          t[k * 3] = moved[a];
          t[k * 3 + 1] = moved[a + 1];
          t[k * 3 + 2] = moved[a + 2];
        }
        if (this.triangle(what, t, closed) && mesh.isInstancedMesh) {
          break;
        }
      }
    }
  }

  faults() {
    return [...this.found.values()];
  }
}
