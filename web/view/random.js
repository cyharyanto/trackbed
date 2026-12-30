// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Repeatable randomness: the same place always grows the same landscape.

export function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash(x, y, seed = 0) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

export const seedOf = text =>
  [...text].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;

const smooth = t => t * t * t * (t * (t * 6 - 15) + 10);

/** Value noise from -1 to 1. */
export function noise(x, y, seed) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = smooth(x - xi);
  const v = smooth(y - yi);
  const at = (i, j) => hash(xi + i, yi + j, seed) / 2147483648 - 1;
  const a = at(0, 0);
  const b = at(1, 0);
  const c = at(0, 1);
  const d = at(1, 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function layered(x, y, seed, layers = 4) {
  let sum = 0;
  let size = 1;
  let total = 0;
  for (let i = 0; i < layers; i++) {
    sum += noise(x, y, seed + i * 101) * size;
    total += size;
    size *= 0.5;
    x = x * 2.03 + 17.1;
    y = y * 2.03 - 9.7;
  }
  return sum / total;
}

export const step = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
