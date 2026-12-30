// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// A platform with its building, furniture, lamps and people.

import * as THREE from 'three';
import { platformSize } from '../scenery.js';
import { person } from '../people.js';
import { hash, seeded } from '../random.js';

/** Builds the platform of a station. Across runs from the track to the back, up from the rails, and along from the middle of the platform. */
export function platform(site, { station, side, from, to }, index) {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const length = a.distanceTo(b);
  if (length < 1 || length > 600) {
    return;
  }
  const sizes = sizesOf(site.small, side, length);
  const random = seeded(hash(index, station.length, 3));
  const middle = a.clone().lerp(b, 0.5);
  const kit = site.kit(
    middle.x,
    middle.y + site.size.top,
    middle.z,
    -Math.atan2(b.x - a.x, -(b.z - a.z)),
  );
  base(kit, site.m, sizes);
  canopy(kit, site.m, sizes);
  building(kit, site.m, sizes);
  doorsAndWindows(kit, site, sizes);
  benchesAndPeople(site, kit, sizes, random);
  lamps(site, kit, sizes);
  names(site, kit, sizes, station);
  fence(kit, site.m, sizes);
  kit.done();
  keepPlantsAway(site, kit, sizes);
}

/** Every size that more than one part needs, in metres. s is the side of the track, -1 for left, and k makes furniture smaller on a miniature line. */
function sizesOf(small, side, length) {
  const s = side === 'left' ? -1 : 1;
  const { depth, height, gap } = platformSize(small);
  const back = gap + depth;
  const wide = Math.min(length * 0.5, small ? 9 : 34);
  const deep = depth * 0.78;
  const rear = back + (small ? 1.05 : 2.4);
  return {
    small,
    length,
    s,
    k: small ? 0.8 : 1,
    depth,
    height,
    gap,
    back,
    sink: small ? 0.4 : 1.6, // how far walls go below the rails, so that no gap shows on a slope
    // The canopy: its length along the platform, the height of its posts, its depth and its middle.
    wide,
    high: small ? 2.45 : 3.7,
    deep,
    x: back - deep / 2 - 0.12,
    // The building: its length along the platform, its height, its depth and its middle.
    hall: Math.min(wide * 0.62, small ? 4.6 : 15),
    tall: small ? 2.4 : 3.6,
    thick: small ? 2 : 4.8,
    house: s * (rear + 0.05),
  };
}

/** The platform itself: its top, its wall, and the edge with a line that people stay behind. */
function base(kit, m, sizes) {
  const { box } = kit;
  const { small, length, s, depth, height, gap, sink } = sizes;
  box(m.asphalt, depth, 0.05, length, s * (gap + depth / 2), height - 0.025, 0);
  box(
    m.brick,
    depth - 0.04,
    height + sink,
    length - 0.04,
    s * (gap + depth / 2),
    (height - sink) / 2 - 0.03,
    0,
  );
  const edge = small ? 0.16 : 0.42;
  box(m.stone, edge, small ? 0.06 : 0.13, length, s * (gap + edge / 2 - 0.02), height - 0.01, 0);
  box(
    m.platformEdge,
    small ? 0.045 : 0.12,
    0.006,
    length,
    s * (gap + edge + 0.06),
    height + 0.004,
    0,
  );
}

/** Posts with brackets, a corrugated roof that slopes to the back, and a cut valance. */
function canopy(kit, m, sizes) {
  const { box, add } = kit;
  const { small, s, k, height, back, wide, high, deep, x } = sizes;
  const bays = Math.max(2, Math.round(wide / (small ? 2.2 : 4.6)));
  box(m.roof, deep + 0.5, 0.05, wide + 0.7, s * (x - 0.1), height + high + 0.12, 0, {
    turnZ: s * 0.11,
  });
  for (let i = 0; i <= bays; i++) {
    for (const post of [x - deep / 2 + 0.18, back - 0.22]) {
      const z = (i / bays - 0.5) * wide;
      add(
        m.steel,
        new THREE.CylinderGeometry(0.045 * k, 0.06 * k, high, 10),
        s * post,
        height + high / 2,
        z,
      );
      box(m.steel, 0.05 * k, 0.05 * k, 0.62 * k, s * post, height + high - 0.24, z + 0.2 * k, {
        turnX: 0.75,
      });
      box(m.steel, 0.05 * k, 0.05 * k, 0.62 * k, s * post, height + high - 0.24, z - 0.2 * k, {
        turnX: -0.75,
      });
    }
  }
  for (const face of [x - deep / 2 - 0.12]) {
    for (let i = 0, count = Math.round((wide + 0.6) / 0.15); i < count; i++) {
      box(
        i % 2 ? m.white : m.boards,
        0.018,
        0.2 + (i % 2) * 0.05,
        0.14,
        s * face,
        height + high + 0.02 - (i % 2) * 0.025,
        ((i + 0.5) / count) * (wide + 0.6) - (wide + 0.6) / 2,
      );
    }
  }
}

/** The station building at the back, weatherboard on a brick base. */
function building(kit, m, sizes) {
  const { box } = kit;
  const { s, k, height, sink, hall, tall, thick, house } = sizes;
  box(m.brick, thick, 0.5 * k + sink, hall, house, height + 0.25 * k - sink / 2, 0);
  box(
    m.boards,
    thick - 0.06,
    tall - 0.5 * k,
    hall - 0.06,
    house,
    height + 0.5 * k + (tall - 0.5 * k) / 2,
    0,
  );
  for (const slope of [-1, 1]) {
    box(
      m.roof,
      thick * 0.62,
      0.06,
      hall + 0.7,
      house + slope * thick * 0.27,
      height + tall + thick * 0.14,
      0,
      { turnZ: -slope * 0.5 },
    );
  }
  box(m.steel, 0.16, 0.08, hall + 0.72, house, height + tall + thick * 0.29, 0);
  box(
    m.brick,
    0.42 * k,
    thick * 0.42,
    0.42 * k,
    house + s * thick * 0.18,
    height + tall + thick * 0.3,
    hall * 0.28,
  );
}

/** A door in the middle of the building, and windows beside it. */
function doorsAndWindows(kit, site, sizes) {
  const { box } = kit;
  const { small, s, k, height, hall, thick, house } = sizes;
  const { m } = site;
  const front = house - s * (thick / 2);
  for (let i = 0, count = small ? 3 : 5; i < count; i++) {
    const z = (i / (count - 1) - 0.5) * hall * 0.74;
    const door = i === Math.floor(count / 2);
    const w = 0.82 * k;
    const h = (door ? 1.95 : 1.05) * k;
    const base = height + (door ? 0.02 : 0.95 * k);
    box(m.white, 0.06, h + 0.16 * k, w + 0.16 * k, front - s * 0.015, base + h / 2, z);
    box(door ? m.sleeper : site.window, 0.05, h, w, front - s * 0.03, base + h / 2, z);
    if (!door) {
      box(m.white, 0.06, h, 0.03 * k, front - s * 0.035, base + h / 2, z);
      box(m.white, 0.06, 0.03 * k, w, front - s * 0.035, base + h / 2, z);
    }
  }
}

/** A bench with its back to the building. */
function bench(kit, m, sizes, z) {
  const { box } = kit;
  const { s, k, height, back } = sizes;
  for (let n = 0; n < 4; n++) {
    box(m.sleeper, 0.085 * k, 0.03 * k, 1.6 * k, s * (back - 0.75 + n * 0.1), height + 0.45 * k, z);
  }
  for (let n = 0; n < 3; n++) {
    box(
      m.sleeper,
      0.03 * k,
      0.085 * k,
      1.6 * k,
      s * (back - 0.36),
      height + (0.58 + n * 0.11) * k,
      z,
    );
  }
  for (const e of [-0.6, 0.6]) {
    box(m.steel, 0.42 * k, 0.04 * k, 0.05 * k, s * (back - 0.58), height + 0.42 * k, z + e * k);
    for (const f of [-0.72, -0.4]) {
      box(m.steel, 0.045 * k, 0.45 * k, 0.05 * k, s * (back + f), height + 0.22 * k, z + e * k);
    }
  }
}

/** Benches, the people on them, and others who stand and wait. */
function benchesAndPeople(site, kit, sizes, random) {
  const { small, length, s, k, depth, height, gap, back } = sizes;
  const { m } = site;
  const people = [];
  const seats = [];
  for (const t of small ? [-0.18, 0.18] : [-0.2, -0.05, 0.12, 0.22]) {
    bench(kit, m, sizes, t * length);
    if (random() < 0.75) {
      seats.push(t * length);
    }
  }
  for (const z of seats) {
    for (const e of [-0.4, 0.42]) {
      if (random() < 0.7) {
        people.push([
          person(random, { pose: 'sit' }),
          s * (back - 0.55),
          height + 0.36 * k,
          z + e * k,
          (s * Math.PI) / 2,
        ]);
      }
    }
  }
  for (
    let i = 0, count = small ? 5 + Math.floor(random() * 5) : 9 + Math.floor(random() * 8);
    i < count;
    i++
  ) {
    people.push([
      person(random),
      s * (gap + 0.62 + random() * (depth - 1.5)),
      height,
      (random() - 0.5) * length * 0.72,
      (s * Math.PI) / 2 + (random() - 0.5) * 2.2,
    ]);
  }
  site.crowd(kit, people, { besideTrack: true });
}

/** Lamps on posts, or under the canopy where there is one. */
function lamps(site, kit, sizes) {
  const { add } = kit;
  const { small, length, s, k, height, back, wide, high, deep, x } = sizes;
  const { m } = site;
  const posts = Math.max(2, Math.round(length / (small ? 7 : 22)));
  for (let i = 0; i < posts; i++) {
    const z = ((i + 0.5) / posts - 0.5) * length;
    const h = small ? 2.3 : 4.3;
    const at = s * (back - 0.16);
    if (Math.abs(z) < wide / 2) {
      add(
        site.lit,
        new THREE.SphereGeometry(0.1 * k, 14, 10),
        s * (x - deep * 0.1),
        height + high - 0.22,
        z,
      );
      site.lamps.push([kit, s * (x - deep * 0.1), height + high - 0.35, z]);
      continue;
    }
    add(m.steel, new THREE.CylinderGeometry(0.035 * k, 0.06 * k, h, 10), at, height + h / 2, z);
    add(m.steel, new THREE.ConeGeometry(0.2 * k, 0.16 * k, 6), at, height + h + 0.3 * k, z);
    add(
      site.lit,
      new THREE.CylinderGeometry(0.13 * k, 0.09 * k, 0.28 * k, 6),
      at,
      height + h + 0.1 * k,
      z,
    );
    site.lamps.push([kit, at, height + h, z]);
  }
}

/** Two boards with the name of the station. */
function names(site, kit, sizes, station) {
  const { box } = kit;
  const { small, length, s, k, height, back } = sizes;
  const { m } = site;
  for (const place of [-0.38, 0.38]) {
    const w = small ? 1.5 : 2.7;
    const board = nameBoard(site, station, w);
    const z = place * length;
    const at = s * (back - 0.28);
    const y = height + (small ? 1.25 : 1.95);
    board.position.set(at, y, z);
    board.rotation.y = (-s * Math.PI) / 2;
    kit.group.add(board);
    for (const e of [-1, 1]) {
      box(
        m.steel,
        0.05 * k,
        y - height + 0.22 * k,
        0.05 * k,
        at + s * 0.03,
        height + (y - height + 0.22 * k) / 2,
        z + e * w * 0.42,
      );
    }
  }
}

/** A picket fence behind, open where the building stands. */
function fence(kit, m, sizes) {
  const { box } = kit;
  const { length, s, k, height, back, hall } = sizes;
  for (let z = -length / 2; z < length / 2; z += 0.17 * k) {
    if (Math.abs(z) > hall / 2 + 0.2) {
      box(m.white, 0.02 * k, 0.86 * k, 0.075 * k, s * (back - 0.04), height + 0.46 * k, z);
    }
  }
  for (const y of [0.3, 0.7]) {
    for (const e of [-1, 1]) {
      const run = (length - hall) / 2 - 0.2;
      if (run > 0) {
        box(
          m.white,
          0.03 * k,
          0.06 * k,
          run,
          s * (back - 0.02),
          height + y * k,
          e * (hall / 2 + 0.2 + run / 2),
        );
      }
    }
  }
}

/** Nothing grows on the platform or in the building. */
function keepPlantsAway(site, kit, sizes) {
  const { small, length, s, depth, gap, hall, thick, house } = sizes;
  for (let i = 0; i <= 8; i++) {
    const p = new THREE.Vector3(s * (gap + depth / 2), 0, (i / 8 - 0.5) * length)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), kit.group.rotation.y)
      .add(kit.group.position);
    site.land.keepClear.push([p.x, p.z, small ? 2.6 : 8]);
  }
  const home = new THREE.Vector3(house, 0, 0)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), kit.group.rotation.y)
    .add(kit.group.position);
  site.land.keepClear.push([home.x, home.z, Math.max(hall, thick) * 0.6]);
}

function nameBoard(site, text, width) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 200;
  const c = canvas.getContext('2d');
  c.fillStyle = '#f3eddc';
  c.fillRect(0, 0, 1024, 200);
  c.strokeStyle = '#17382c';
  c.lineWidth = 14;
  c.strokeRect(12, 12, 1000, 176);
  c.fillStyle = '#17382c';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = '700 104px "Gill Sans", "Gill Sans MT", "Trebuchet MS", sans-serif';
  c.fillText(text, 512, 106, 940);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, (width * 200) / 1024),
    new THREE.MeshStandardMaterial({
      map,
      roughness: 0.5,
      side: THREE.DoubleSide,
      emissive: '#fff',
      emissiveMap: map,
      emissiveIntensity: site.night ? 0.12 : 0,
    }),
  );
  mesh.castShadow = true;
  return mesh;
}
