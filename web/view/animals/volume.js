// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Living shapes. A body is a volume: muscles and bones, each a round cone, that melt into each other. One skin is laid over all of it, so
// every part is joined by the way it is made. A distance function tells how far a place is from the surface, below zero inside.

const NUMBERS = 11; // for each part, in one list, because this is asked for millions of times

/** Parts ready to be asked for distances. Each has { a, b, r1, r2, of } and may have flat, which squeezes it sideways, and melt. */
export function volumeOf(parts, melt) {
  const groups = [...new Set(parts.map(({ of }) => of))];
  const numbers = new Float64Array(parts.length * NUMBERS);
  parts.forEach(({ a, b, r1, r2, flat = 1, melt: own = 1 }, i) => {
    const way = [(b[0] - a[0]) / flat, b[1] - a[1], b[2] - a[2]];
    const long = way[0] ** 2 + way[1] ** 2 + way[2] ** 2 || 1;
    numbers.set([...a, ...way, long, r1, r2 - r1, flat, melt * own], i * NUMBERS);
  });
  return { numbers, count: parts.length, groups, group: parts.map(({ of }) => groups.indexOf(of)) };
}

/** How far a place is from the round cone with the number i. */
function toCone(n, i, x, y, z) {
  const at = i * NUMBERS;
  const flat = n[at + 9];
  const px = (x - n[at]) / flat;
  const py = y - n[at + 1];
  const pz = z - n[at + 2];
  const wx = n[at + 3];
  const wy = n[at + 4];
  const wz = n[at + 5];
  let t = (px * wx + py * wy + pz * wz) / n[at + 6];
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = px - wx * t;
  const dy = py - wy * t;
  const dz = pz - wz * t;
  const d = Math.sqrt(dx * dx + dy * dy + dz * dz) - n[at + 7] - n[at + 8] * t;
  return flat < 1 ? d * flat : d;
}

/** The volume of all parts, melted together: how deep a place lies. Below zero is inside. */
export function depthAt({ numbers, count }, x, y, z) {
  let depth = 1e9;
  for (let i = 0; i < count; i++) {
    const d = toCone(numbers, i, x, y, z);
    const soft = numbers[i * NUMBERS + 10];
    const apart = depth > d ? depth - d : d - depth;
    const h = apart < soft ? (soft - apart) / soft : 0;
    depth = (depth < d ? depth : d) - (h * h * soft) / 4;
  }
  return depth;
}

/** How much a place belongs to each named group of parts, from 0 to 1, by how near they are. */
export function shares({ numbers, count, groups, group }, blur, x, y, z) {
  const near = new Array(groups.length).fill(1e9);
  let least = 1e9;
  for (let i = 0; i < count; i++) {
    const d = toCone(numbers, i, x, y, z);
    near[group[i]] = Math.min(near[group[i]], d);
    least = Math.min(least, d);
  }
  const weight = near.map(d => Math.exp((least - d) / blur));
  const sum = weight.reduce((a, b) => a + b, 0);
  return Object.fromEntries(groups.map((name, i) => [name, weight[i] / sum]));
}

const BLOCK = 4; // cells along a block

/** The depth at every corner of the cells. A block whose middle is far from the surface is filled with that one value, which saves most of the work. */
function sampled(depth, low, cell, [nx, ny, nz], at) {
  const values = new Float32Array(nx * ny * nz).fill(1);
  const reach = cell * BLOCK * 1.1; // from the middle of a block to beyond its corners
  const place = (i, axis) => low[axis] + i * cell;
  for (let k = 0; k < nz; k += BLOCK) {
    for (let j = 0; j < ny; j += BLOCK) {
      for (let i = 0; i < nx; i += BLOCK) {
        const half = BLOCK / 2;
        const middle = depth(place(i + half, 0), place(j + half, 1), place(k + half, 2));
        const far = Math.abs(middle) > reach * 1.5;
        for (let c = k; c < Math.min(nz, k + BLOCK); c++) {
          for (let b = j; b < Math.min(ny, j + BLOCK); b++) {
            for (let a = i; a < Math.min(nx, i + BLOCK); a++) {
              values[at(a, b, c)] = far ? middle : depth(place(a, 0), place(b, 1), place(c, 2));
            }
          }
        }
      }
    }
  }
  return values;
}

/**
 * Lays a skin over a volume: { position, index }. The space is cut into cubes. Each cube that the surface passes through gets one point,
 * where the surface crosses its edges on average, and neighbours are joined. The method is known as surface nets.
 */
export function skinOver(depth, [low, high], cell) {
  const count = low.map((v, i) => BLOCK * Math.ceil((high[i] - v) / cell / BLOCK) + 1);
  const [nx, ny, nz] = count;
  const at = (i, j, k) => i + nx * (j + ny * k);
  const values = sampled(depth, low, cell, count, at);
  const points = new Int32Array(values.length).fill(-1);
  const position = [];
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const place = crossing(values, at, i, j, k);
        if (place) {
          points[at(i, j, k)] = position.length / 3;
          position.push(...place.map((v, axis) => low[axis] + v * cell));
        }
      }
    }
  }
  return { position, index: faces(values, points, at, count) };
}

const EDGES = [0, 1, 2, 3, 4, 5, 6, 7].flatMap(a =>
  [1, 2, 4].filter(bit => !(a & bit)).map(bit => [a, a | bit]),
);

/** The middle of the places where the surface crosses the edges of a cube, or null. */
function crossing(values, at, i, j, k) {
  const corner = Array.from(
    { length: 8 },
    (_, n) => values[at(i + (n & 1), j + ((n >> 1) & 1), k + ((n >> 2) & 1))],
  );
  const sum = [0, 0, 0];
  let found = 0;
  for (const [a, b] of EDGES) {
    if (corner[a] < 0 !== corner[b] < 0) {
      const t = corner[a] / (corner[a] - corner[b]);
      for (let axis = 0; axis < 3; axis++) {
        const from = (a >> axis) & 1;
        sum[axis] += from + (((b >> axis) & 1) - from) * t;
      }
      found++;
    }
  }
  return found ? [i + sum[0] / found, j + sum[1] / found, k + sum[2] / found] : null;
}

/** Two triangles for each edge that the surface crosses, between the points of the four cubes around it. */
function faces(values, points, at, [nx, ny, nz]) {
  const index = [];
  const across = [
    [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ],
    [
      [0, 1, 0],
      [0, 0, 1],
      [1, 0, 0],
    ],
    [
      [0, 0, 1],
      [1, 0, 0],
      [0, 1, 0],
    ],
  ];
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const inside = values[at(i, j, k)] < 0;
        for (const [along, u, v] of across) {
          if (inside === values[at(i + along[0], j + along[1], k + along[2])] < 0) {
            continue;
          }
          const cube = (p, q) =>
            points[at(i - u[0] * p - v[0] * q, j - u[1] * p - v[1] * q, k - u[2] * p - v[2] * q)];
          const [a, b, c, d] = [cube(0, 0), cube(1, 0), cube(1, 1), cube(0, 1)];
          inside ? index.push(a, b, c, a, c, d) : index.push(a, c, b, a, d, c);
        }
      }
    }
  }
  return index;
}
