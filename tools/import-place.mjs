#!/usr/bin/env node
// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Brings a real stretch of railway into Trackbed: the plan of the track from OpenStreetMap and the ground from Copernicus
// GLO-30. It writes surveys/<id>.json beside the folder places/ of the description, which a railway lays that has "survey": "<id>".
//
//   node tools/import-place.mjs template/places/<id>.json      or the same in a folder of your own
//
// The description names two places on the line, the sizes, and what stands where along it:
//   from, to       [latitude, longitude] of the ends, near a mapped track
//   filter         tags that the track must have, such as { "gauge": "1067" }
//   turnout, pieceLength, gradeStep, minRadius, steepest     as in the railway file. steepest is the ruling slope
//   stops          [{ name, near: [lat, lon], length, loop, height }]. height is a published one, only to compare with. loop is the length of a second track. Without it, one platform
//   around         metres from the line within which its real houses and roads are taken, and the cover of the ground for all of it. Without it, none are
//   margin, cell   metres of measured ground beside the line, and the distance between its heights
//
// What was fetched is kept in artifacts/places/, so that a second run needs no network and gives the same result.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COPERNICUS, Elevation } from './lib/elevation.mjs';
import { WORLD_COVER, landCover } from './lib/land-cover.mjs';
import { coverGrid, housesAndRoads } from './lib/surroundings.mjs';
import { loopRun } from './lib/railway/turnouts.mjs';
import { Trace, fitHeights, fitPlan, projection, walk } from './lib/survey.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const cache = join(root, 'artifacts', 'places');
const agent = 'Trackbed/0.1 (open-source railway simulator; tools/import-place.mjs)';
if (!process.argv[2]) {
  console.error('Name a description: node tools/import-place.mjs template/places/<id>.json');
  process.exit(2);
}
const place = JSON.parse(readFileSync(process.argv[2], 'utf8'));
mkdirSync(cache, { recursive: true });

// --- the map ---
async function mapped([south, west, north, east], label, wanted) {
  const file = join(cache, `${place.id}-${label}.json`);
  if (existsSync(file)) {
    return JSON.parse(readFileSync(file, 'utf8'));
  }
  const box = `(${south},${west},${north},${east})`;
  const query = `[out:json][timeout:90];(${wanted.map(kind => `${kind}${box};`).join('')});out tags geom;`;
  for (let turn = 0; turn < 6; turn++) {
    for (const server of [
      'https://overpass-api.de/api/interpreter',
      'https://overpass.kumi.systems/api/interpreter',
    ]) {
      const reply = await fetch(server, {
        method: 'POST',
        headers: { 'User-Agent': agent },
        body: new URLSearchParams({ data: query }),
      }).catch(() => null);
      const text = reply?.ok ? await reply.text() : '';
      if (text.startsWith('{')) {
        writeFileSync(file, text);
        return JSON.parse(text);
      }
      await new Promise(done => setTimeout(done, 8000));
    }
  }
  throw new Error('No map server answered. Try again later.');
}
const wide = 0.02;
const lats = [place.from[0], place.to[0]].sort((a, b) => a - b);
const lons = [place.from[1], place.to[1]].sort((a, b) => a - b);
const area = [lats[0] - wide, lons[0] - wide, lats[1] + wide, lons[1] + wide];
const map = await mapped(area, 'osm', [
  'way["railway"~"^(rail|narrow_gauge)$"]',
  'node["railway"="level_crossing"]',
]);
const flat = projection((lats[0] + lats[1]) / 2, (lons[0] + lons[1]) / 2);
const ways = map.elements.filter(
  w =>
    w.type === 'way' &&
    Object.entries(place.filter ?? {}).every(
      ([k, v]) => w.tags[k] === undefined || w.tags[k] === v,
    ),
);

// The shortest way along the tracks from one end to the other. Sidings count double, so that the main track is chosen.
const spots = new Map();
const next = new Map();
const join2 = (a, b, cost, way) => {
  if (!next.has(a)) {
    next.set(a, []);
  }
  next.get(a).push([b, cost, way]);
};
for (const way of ways) {
  way.geometry.forEach(({ lat, lon }, i, all) => {
    const key = `${lat},${lon}`;
    spots.set(key, flat.to(lat, lon));
    if (!i) {
      return;
    }
    const before = `${all[i - 1].lat},${all[i - 1].lon}`;
    const a = spots.get(before);
    const b = spots.get(key);
    const cost = Math.hypot(a[0] - b[0], a[1] - b[1]) * (way.tags.service ? 2 : 1);
    join2(before, key, cost, way);
    join2(key, before, cost, way);
  });
}
const nearest = at => {
  const [x, z] = flat.to(...at);
  let best = null;
  let least = Infinity;
  for (const [key, p] of spots) {
    const d = Math.hypot(p[0] - x, p[1] - z);
    if (d < least) {
      least = d;
      best = key;
    }
  }
  if (least > 500) {
    throw new Error(`No track within 500 m of ${at}`);
  }
  return best;
};
const begin = nearest(place.from);
const finish = nearest(place.to);
const cost = new Map([[begin, 0]]);
const back = new Map();
const open = new Set([begin]);
while (open.size) {
  let here = null;
  for (const k of open) {
    if (here === null || cost.get(k) < cost.get(here)) {
      here = k;
    }
  }
  if (here === finish) {
    break;
  }
  open.delete(here);
  for (const [to, d, way] of next.get(here) ?? []) {
    const c = cost.get(here) + d;
    if (c < (cost.get(to) ?? Infinity)) {
      cost.set(to, c);
      back.set(to, [here, way]);
      open.add(to);
    }
  }
}
if (!back.has(finish)) {
  throw new Error('The map has no track that joins the two ends');
}
const chain = [];
const used = [];
for (let k = finish; k; k = back.get(k)?.[0]) {
  chain.unshift(spots.get(k));
  used.unshift(back.get(k)?.[1]);
}
const trace = new Trace(chain);

// --- the plan ---
const stops = place.stops
  .map(stop => {
    const [x, z] = flat.to(...stop.near);
    const long = stop.loop ? loopRun(place, stop.loop) : stop.length;
    const about = trace.near(x, z).s;
    // A loop has to be straight. Move it along the line to where the real track is straightest.
    const bent = at => {
      const [ax, az] = trace.at(at - long / 2);
      const [bx, bz] = trace.at(at + long / 2);
      const d = Math.hypot(bx - ax, bz - az);
      let most = 0;
      for (let i = 1; i < 20; i++) {
        const [px, pz] = trace.at(at + (i / 20 - 0.5) * long);
        most = Math.max(most, Math.abs((px - ax) * (bz - az) - (pz - az) * (bx - ax)) / d);
      }
      return most;
    };
    let at = null;
    for (let shift = -500; shift <= 500; shift += 20) {
      const s = about + shift;
      if (
        s > long / 2 + 30 &&
        s < trace.length - long / 2 - 30 &&
        (at === null || bent(s) + Math.abs(shift) * 0.004 < bent(at) + Math.abs(at - about) * 0.004)
      ) {
        at = s;
      }
    }
    if (at === null) {
      throw new Error(`${stop.name} is too close to the end of the line`);
    }
    return { ...stop, from: at - long / 2, to: at + long / 2 };
  })
  .sort((a, b) => a.from - b.from);
stops.forEach((s, i) => {
  if (i && s.from < stops[i - 1].to + 40) {
    throw new Error(`${stops[i - 1].name} and ${s.name} are too close together`);
  }
});
const plan = fitPlan(trace, {
  minRadius: place.minRadius,
  straights: stops.map(s => [s.from, s.to]),
});
// Where each stop came to lie: its own straight has kept its length.
const laid = [];
{
  let s = 0;
  for (const p of plan.pieces) {
    laid.push({ ...p, from: s, to: s + p.length });
    s += p.length;
  }
}
const total = laid.at(-1).to;
const runs = laid.filter(p => p.fixed);
if (runs.length !== stops.length) {
  throw new Error('Two stops were laid as one');
}
stops.forEach((s, i) => {
  s.from = runs[i].from;
  s.to = runs[i].to;
});
const crossed = [];
{
  let s = 0;
  for (let i = 1; i < chain.length; i++) {
    const d = Math.hypot(chain[i][0] - chain[i - 1][0], chain[i][1] - chain[i - 1][1]);
    const kind = used[i]?.tags.tunnel ? 'tunnel' : used[i]?.tags.bridge ? 'bridge' : null;
    if (kind) {
      const last = crossed.at(-1);
      if (last?.kind === kind && s - last.to < 5) {
        last.to = s + d;
      } else {
        crossed.push({ kind, from: s, to: s + d });
      }
    }
    s += d;
  }
}
const works = crossed
  .map(c => {
    const middle = (((c.from + c.to) / 2) * total) / trace.length;
    const long = Math.max(c.to - c.from, place.leastBridge ?? 16);
    return { kind: c.kind, from: middle - long / 2, to: middle + long / 2 };
  })
  .filter(
    w =>
      !stops.some(s => w.from < s.to + 60 && w.to > s.from - 60) &&
      w.from > 60 &&
      w.to < total - 60,
  );
// Roads that cross on the level. Where the real line has several tracks, the map has a crossing on each.
for (const node of map.elements.filter(e => e.type === 'node')) {
  const q = trace.near(...flat.to(node.lat, node.lon));
  const at = (q.s * total) / trace.length;
  const half = (place.road ?? 6) / 2 + 1;
  if (
    q.d < 15 &&
    at > 60 &&
    at < total - 60 &&
    !stops.some(s => at > s.from - 40 && at < s.to + 40) &&
    !works.some(w => at > w.from - 40 && at < w.to + 40)
  ) {
    works.push({ kind: 'crossing', from: at - half, to: at + half });
  }
}
works.sort((a, b) => a.from - b.from);

// --- the ground ---
const margin = place.margin ?? 2000;
const cell = place.cell ?? 45;
const points = [...walk(plan, 10)];
const xs = points.map(p => p.x);
const zs = points.map(p => p.z);
const west = Math.floor((Math.min(...xs) - margin) / cell) * cell;
const north = Math.ceil((Math.max(...zs) + margin) / cell) * cell;
const columns = Math.ceil((Math.max(...xs) + margin - west) / cell) + 1;
const rows = Math.ceil((north - Math.min(...zs) + margin) / cell) + 1;
const corner = [
  flat.from(west - 200, north - rows * cell - 200),
  flat.from(west + columns * cell + 200, north + 200),
];
const model = await new Elevation(join(root, 'artifacts', 'elevation')).load(
  corner[0][0],
  corner[0][1],
  corner[1][0],
  corner[1][1],
);
// The model shows the tops of trees and roofs. Low values around a place are nearer to the ground.
const ground = (x, z) => {
  const list = [];
  for (let i = -2; i <= 2; i++) {
    for (let j = -2; j <= 2; j++) {
      list.push(model.at(...flat.from(x + i * 30, z + j * 30)));
    }
  }
  return list.sort((a, b) => a - b)[7];
};
const raw = Array.from({ length: rows * columns }, (_, n) =>
  ground(west + (n % columns) * cell, north - Math.floor(n / columns) * cell),
);
const heights = raw.map((_, n) => {
  const c = n % columns;
  const r = Math.floor(n / columns);
  let sum = 0;
  let weight = 0;
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      if (c + i >= 0 && c + i < columns && r + j >= 0 && r + j < rows) {
        const w = (2 - Math.abs(i)) * (2 - Math.abs(j));
        sum += raw[n + j * columns + i] * w;
        weight += w;
      }
    }
  }
  return Math.round((sum / weight) * 10) / 10;
});

// --- the slope of the track ---
const every = place.pieceLength;
const count = Math.ceil(total / every);
const along = Array.from({ length: count + 1 }, (_, i) => {
  const p = points.reduce((best, q) =>
    Math.abs(q.s - i * every) < Math.abs(best.s - i * every) ? q : best,
  );
  return ground(p.x, p.z);
});
const track = fitHeights(along, every, {
  steepest: place.steepest * 0.98,
  change: place.gradeStep * 0.95,
  level: stops.map(s => [s.from - every, s.to + every]),
  weight: s =>
    works.some(w => w.kind !== 'crossing' && s > w.from - 60 && s < w.to + 60) ? 0.05 : 1,
});
const slope = s => {
  const i = Math.min(count - 1, Math.max(0, Math.floor(s / every)));
  return stops.some(q => s > q.from - every && s < q.to + every)
    ? 0
    : (track[i + 1] - track[i]) / every;
};

// --- what to lay ---
const cuts = [
  ...new Set([
    0,
    ...laid.map(p => p.to),
    ...works.flatMap(w => [w.from, w.to]),
    ...Array.from({ length: count }, (_, i) => i * every),
    total,
  ]),
]
  .sort((a, b) => a - b)
  .filter((s, i, all) => !i || s - all[i - 1] > 0.5);
const parts = [];
for (let i = 1; i < cuts.length; i++) {
  const middle = (cuts[i] + cuts[i - 1]) / 2;
  const stop = stops.find(s => middle > s.from && middle < s.to);
  const work = works.find(w => middle > w.from && middle < w.to);
  const bend = laid.find(p => middle < p.to)?.bend ?? 0;
  if (stop) {
    if (parts.at(-1)?.name !== stop.name) {
      parts.push({
        kind: stop.loop ? 'loop' : 'station',
        name: stop.name,
        length: stop.length,
        loop: stop.loop,
      });
    }
    continue;
  }
  const kind = work?.kind ?? 'track';
  if (parts.at(-1)?.kind !== kind || (kind !== 'track' && parts.at(-1).at !== work.from)) {
    parts.push({
      kind,
      at: work?.from,
      pieces: [],
      ...(work && work.kind !== 'crossing'
        ? {
            depth: Math.max(
              4,
              Math.round(
                track[Math.round(middle / every)] -
                  Math.min(
                    ...along.slice(
                      Math.max(0, Math.floor(work.from / every) - 1),
                      Math.ceil(work.to / every) + 2,
                    ),
                  ),
              ),
            ),
          }
        : {}),
    });
  }
  parts
    .at(-1)
    .pieces.push([
      Math.round((cuts[i] - cuts[i - 1]) * 1000) / 1000,
      bend ? Math.round((1 / bend) * 10) / 10 : 0,
      Math.round(slope(middle) * 1e6) / 1e6,
    ]);
}
for (const p of parts) {
  delete p.at;
}
const terrain = { x: west, z: north, step: cell, columns, rows, heights };
let around;
if (place.around) {
  const built = await mapped(area, 'around', ['way["building"]', 'way["highway"]']);
  const away = (x, z) =>
    points.reduce((least, p) => Math.min(least, Math.hypot(p.x - x, p.z - z)), Infinity);
  const cover = await landCover(join(root, 'artifacts', 'cover'), [...corner[0], ...corner[1]]);
  around = {
    ...housesAndRoads(built, flat, away, place.around),
    cover: coverGrid(cover, flat, terrain),
  };
}
const data = {
  id: place.id,
  sources: [
    {
      name: 'OpenStreetMap',
      licence: 'ODbL 1.0',
      link: 'https://www.openstreetmap.org/copyright',
      notice: '© OpenStreetMap contributors',
      used: around
        ? 'the plan of the track, bridges and tunnels, houses and roads'
        : 'the plan of the track, bridges and tunnels',
      dated: map.osm3s?.timestamp_osm_base,
    },
    { ...COPERNICUS, used: 'the height of the ground' },
    ...(around ? [{ ...WORLD_COVER, used: 'what covers the ground' }] : []),
  ],
  middle: { lat: (lats[0] + lats[1]) / 2, lon: (lons[0] + lons[1]) / 2 },
  origin: {
    x: Math.round(plan.start.x * 1000) / 1000,
    y: Math.round(track[0] * 100) / 100,
    z: Math.round(plan.start.z * 1000) / 1000,
    heading: Math.round(((plan.start.heading * 180) / Math.PI) * 1e6) / 1e6,
  },
  parts,
  terrain,
  ...(around ? { around } : {}),
};
const out = join(dirname(resolve(process.argv[2])), '..', 'surveys', `${place.id}.json`);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(data) + '\n');
const cut = along.map((g, i) => track[i] - g);
const steep = Math.max(
  ...Array.from({ length: count }, (_, i) => Math.abs(track[i + 1] - track[i]) / every),
);
console.log(`${place.id}: ${(total / 1000).toFixed(2)} km, ${laid.filter(p => p.bend).length} curves, sharpest ${Math.min(...laid.filter(p => p.bend).map(p => Math.abs(1 / p.bend))).toFixed(0)} m
The plan lies within ${plan.off.middle.toFixed(1)} m of the map for half of its length, and ${plan.off.most.toFixed(1)} m at most
Height ${Math.min(...track).toFixed(0)} to ${Math.max(...track).toFixed(0)} m, steepest ${(steep * 1000).toFixed(1)} per mil, cuttings to ${(-Math.min(...cut)).toFixed(1)} m, banks to ${Math.max(...cut).toFixed(1)} m
Stops: ${stops.map(s => `${s.name} at ${(s.from / 1000).toFixed(1)} km`).join(', ')}. ${['bridge', 'tunnel', 'crossing'].map(k => `${works.filter(w => w.kind === k).length} ${k}s`).join(', ')}${
  stops.some(s => s.height)
    ? `\nHeights against published ones: ${stops
        .filter(s => s.height)
        .map(
          s =>
            `${s.name} ${track[Math.round((s.from + s.to) / 2 / every)].toFixed(0)} (${s.height})`,
        )
        .join(', ')}`
    : ''
}
${columns} x ${rows} heights, ${(readFileSync(out).length / 1024).toFixed(0)} KB, in ${relative(process.cwd(), out)}`);
