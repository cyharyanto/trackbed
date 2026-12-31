// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Plans a small country town behind a station: the main street runs straight out from it, with the hotel on the corner, shops, the town hall
// and the church, and houses along the streets around. Only the places are decided here. structures/town.js builds them.
//
// The plan is drawn in metres from where the main street would meet the line: along the line, and out from it.

import { platformSize } from '../scenery.js';
import { hash, seeded, step } from '../random.js';

const FRONT = 46; // metres out to the street that passes the station
const CROSS = [130, 214, 298]; // the streets behind it
const SIDES = [-104, 104]; // metres along to the streets beside the main one
const HALF = { along: 178, from: 14, to: 326 }; // how far the town reaches
const FADE = 84; // metres in which its ground goes over into the land
const RISE = 0.019; // the ground climbs gently away from the line
const BELOW = 0.9; // metres that the town begins below the rails
const LOT = 25; // metres of street for a house

export const WIDTHS = { main: 14, street: 8, path: 2.6 };

const headingOf = ([dx, dz]) => Math.atan2(dx, -dz);

export class Plan {
  /** along: metres from the middle of the platform to the main street. */
  constructor({ from, to, side }, along, seed) {
    const long = Math.hypot(to[0] - from[0], to[2] - from[2]);
    const s = side === 'left' ? -1 : 1;
    this.along = [(to[0] - from[0]) / long, (to[2] - from[2]) / long];
    this.out = [-this.along[1] * s, this.along[0] * s];
    this.middle = [
      (from[0] + to[0]) / 2 + this.along[0] * along,
      (from[2] + to[2]) / 2 + this.along[1] * along,
    ];
    this.rail = (from[1] + to[1]) / 2;
    this.random = seeded(hash(Math.round(this.middle[0]), Math.round(this.middle[1]), seed + 41));
  }

  at(u, v) {
    return [
      this.middle[0] + this.along[0] * u + this.out[0] * v,
      this.middle[1] + this.along[1] * u + this.out[1] * v,
    ];
  }

  /** Where a place lies in the plan: along, and out. */
  from(x, z) {
    const [dx, dz] = [x - this.middle[0], z - this.middle[1]];
    return [dx * this.along[0] + dz * this.along[1], dx * this.out[0] + dz * this.out[1]];
  }

  /** A thing that looks to a side: 'station', 'away', 'up' the line or 'down'. */
  thing(u, v, facing, more = {}) {
    const [x, z] = this.at(u, v);
    const [ax, az] = this.along;
    const [ox, oz] = this.out;
    const ways = { station: [-ox, -oz], away: [ox, oz], up: [ax, az], down: [-ax, -az] };
    return { x, z, u, v, heading: headingOf(ways[facing]), ...more };
  }
}

/** The ground of a town lies even, so that streets and houses have an easy slope. */
export function townGround({ plan }, x, z, height) {
  const [u, v] = plan.from(x, z);
  const inside =
    (1 - step(HALF.along, HALF.along + FADE, Math.abs(u))) *
    step(0, HALF.from, v) *
    (1 - step(HALF.to, HALF.to + FADE, v));
  if (!inside) {
    return height;
  }
  const even = plan.rail - BELOW + Math.max(0, v - FRONT) * RISE;
  return height + (even - height) * inside;
}

/** Streets as { kind, from, to }, each end as [along, out]. */
const streets = () => [
  { kind: 'main', from: [0, FRONT], to: [0, HALF.to] },
  { kind: 'street', from: [-HALF.along, FRONT], to: [HALF.along, FRONT] },
  ...CROSS.map(v => ({ kind: 'street', from: [-HALF.along, v], to: [HALF.along, v] })),
  ...SIDES.map(u => ({ kind: 'street', from: [u, FRONT], to: [u, CROSS.at(-1)] })),
];

/** Shops stand wall to wall on both sides of the main street, from the first corner to the second street. */
function shops(plan) {
  const { random } = plan;
  const list = [];
  const face = WIDTHS.main / 2 + WIDTHS.path + 0.4;
  for (const s of [-1, 1]) {
    // The hotel takes the corner on one side.
    let v = FRONT + 8 + (s > 0 ? 25 : 0);
    while (v < CROSS[0] - 13) {
      const wide = 6 + random() * 3;
      const deep = 12 + random() * 5;
      const place = [s * (face + deep / 2), v + wide / 2];
      list.push(
        plan.thing(...place, s > 0 ? 'down' : 'up', {
          wide,
          deep,
          high: 3.9 + random(),
          isCorner: v < FRONT + 10,
        }),
      );
      v += wide + (random() < 0.15 ? 3.5 : 0.02);
    }
  }
  return list;
}

/** The buildings of which there is one. */
const landmarks = plan => ({
  hotel: plan.thing(WIDTHS.main / 2 + WIDTHS.path + 3.4 + 11, FRONT + 19, 'station'),
  hall: plan.thing(-24, CROSS[0] + 23, 'up'),
  church: plan.thing(34, CROSS[1] + 27, 'station'),
});

/** Whether a lot is free of the streets that cross its own, of the shops and of the landmarks. */
function isLot(u, v, taken) {
  const corner = [0, ...SIDES].some(street => Math.abs(u - street) < (street ? 15 : 20));
  const shopping = Math.abs(u) < 36 && v < CROSS[0] - 6;
  return !corner && !shopping && taken.every(t => Math.hypot(t.u - u, t.v - v) > 27);
}

/** Houses look at their street from both sides of it. Now and then a lot is empty. */
function houses(plan, taken) {
  const list = [];
  const back = WIDTHS.street / 2 + 13;
  const add = (u, v, facing) => {
    const near = list.some(h => Math.hypot(h.u - u, h.v - v) < 21);
    if (!near && isLot(u, v, taken) && plan.random() > 0.1) {
      list.push(
        plan.thing(u, v, facing, { random: seeded(hash(Math.round(u), Math.round(v), 3)) }),
      );
    }
  };
  for (let u = -HALF.along + 12; u < HALF.along - 8; u += LOT) {
    add(u, FRONT + back, 'station');
    for (const v of CROSS) {
      add(u, v - back, 'away');
      add(u, v + back, 'station');
    }
  }
  return list;
}

/** Trees by where people plant them: palms before the station, a row along the main street, and gardens behind the houses. */
function trees(plan, homes, buildings) {
  const { random } = plan;
  const list = [];
  const add = (role, u, v) => {
    const [x, z] = plan.at(u, v);
    list.push({ role, x, z });
  };
  for (const u of [-66, -51, -36, -21, 21, 36, 51, 66]) {
    add('palm', u, FRONT - 6.6);
  }
  for (let v = FRONT + 14; v < HALF.to; v += 17) {
    const isCrossing = CROSS.some(street => Math.abs(street - v) < 9);
    for (const s of isCrossing ? [] : [-1, 1]) {
      if (random() < 0.8) {
        add('street', s * (WIDTHS.main / 2 + 0.6), v);
      }
    }
  }
  for (const { u, v, heading } of homes) {
    const behind = Math.abs(heading - plan.thing(0, 0, 'station').heading) < 0.1 ? 1 : -1;
    for (const [du, dv, chance] of [
      [-12.4, 9, 0.75],
      [12.4, 8, 0.4],
      [-3, 13, 0.6],
      [6, 14, 0.5],
      [-11.8, -8.5, 0.45],
      [11.8, -9, 0.2],
    ]) {
      if (random() < chance) {
        add('garden', u + du + (random() - 0.5) * 2, v + (dv + (random() - 0.5) * 2) * behind);
      }
    }
  }
  const roomy = ({ u, v }) => buildings.every(b => Math.hypot(b.u - u, b.v - v) > 12.5);
  for (let i = 0; i < 420; i++) {
    const [u, v] = [(random() - 0.5) * 2 * HALF.along, FRONT + 10 + random() * (HALF.to - FRONT)];
    const onStreet =
      Math.abs(u) < 10 ||
      SIDES.some(s => Math.abs(u - s) < 7) ||
      [FRONT, ...CROSS].some(s => Math.abs(v - s) < 7);
    if (!onStreet && roomy({ u, v })) {
      add('garden', u, v);
    }
  }
  return list;
}

/** Cars nose in to the kerb on the main street, and before the station. */
function cars(plan) {
  const { random } = plan;
  const list = [];
  for (let v = FRONT + 12; v < CROSS[1] - 10; v += 3.1) {
    for (const s of [-1, 1]) {
      const free = CROSS.every(street => Math.abs(street - v) > 11) && Math.round(v * 3) % 17 > 4;
      if (free && random() < 0.42) {
        const car = plan.thing(s * (WIDTHS.main / 2 - 2.6), v, s > 0 ? 'up' : 'down');
        list.push({ ...car, heading: car.heading + s * 0.5 });
      }
    }
  }
  for (let u = -36; u < 38; u += 3) {
    if (Math.abs(u) > 8 && random() < 0.55) {
      list.push(plan.thing(u, FRONT - 12.2, 'station'));
    }
  }
  return list;
}

/** People on the footpaths of the main street. */
function walkers(plan) {
  const { random } = plan;
  return Array.from({ length: 22 }, () => {
    const s = random() < 0.5 ? -1 : 1;
    const v = FRONT + 12 + random() * (CROSS[1] - FRONT - 20);
    const place = plan.thing(s * (WIDTHS.main / 2 + 0.6 + random() * 1.4), v, 'away');
    return { ...place, heading: place.heading + (random() < 0.5 ? 0 : Math.PI) + random() * 0.8 };
  });
}

/** Whether a building stands on a street of its town, or two stand on one place. Answers with those that do. */
export function crowded({ streets, hotel, hall, church, shops, homes }) {
  const buildings = [
    ...[hotel, hall, church].map(b => ({ ...b, half: 11 })),
    ...shops.map(b => ({ ...b, half: 6 })),
    ...homes.map(b => ({ ...b, half: 7.5 })),
  ];
  const far = ({ from, to }, { u, v }) => {
    const [du, dv] = [to[0] - from[0], to[1] - from[1]];
    const t = ((u - from[0]) * du + (v - from[1]) * dv) / (du * du + dv * dv);
    const s = Math.min(1, Math.max(0, t));
    return Math.hypot(from[0] + du * s - u, from[1] + dv * s - v);
  };
  const isOnStreet = b => streets.some(s => far(s, b) < b.half * 0.8 + WIDTHS[s.kind] / 2);
  const isOnAnother = b =>
    buildings.some(
      o =>
        o !== b &&
        !(o.wide && b.wide) &&
        Math.hypot(o.u - b.u, o.v - b.v) < (o.half + b.half) * 0.9,
    );
  return buildings.filter(b => isOnStreet(b) || isOnAnother(b));
}

/** The towns of a railway: one at each station that the landscape names. */
export function townSites(land, railway, spec) {
  if (!spec || land.small) {
    return [];
  }
  const { depth, gap } = platformSize(false);
  return railway.platforms
    .filter(({ station }) => spec.at.includes(station))
    .map(platform => {
      const plan = new Plan(platform, spec.along, land.seed);
      const marks = landmarks(plan);
      const row = shops(plan);
      const taken = [...Object.values(marks), ...row];
      const homes = houses(plan, taken);
      const [x, z] = plan.at(0, (FRONT + HALF.to) / 2);
      return {
        plan,
        x,
        z,
        room: 265, // metres around the middle that farms and herds leave to the town
        yard: { from: gap + depth + 17, to: FRONT - WIDTHS.street / 2 - 5, along: 40 },
        streets: streets(),
        shops: row,
        ...marks,
        homes,
        trees: trees(plan, homes, [...taken, ...homes]),
        cars: cars(plan),
        walkers: walkers(plan),
      };
    });
}
