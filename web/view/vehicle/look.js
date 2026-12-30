// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Builds a vehicle from its look: a list of paints and parts that comes with the content. This file knows no vehicle by name.

import * as THREE from 'three';
import { hash, seeded } from '../random.js';
import { join } from '../join.js';
import { peopleMaterial, person } from '../people.js';
import { BOGIES } from './bogies.js';
import { addDesk, addDriver, addHeadlight } from './cab.js';
import { SEATS } from './materials.js';
import { BUILD, faceOf } from './parts.js';
import { at, makeKit } from './shapes.js';
import { footplate, gear, rider } from './steam.js';

/** Fills "CC {13-25} {01-30}" with numbers that belong to one vehicle and are always the same for it. */
const numbered = (pattern, seed) => {
  let turn = 0;
  return pattern.replace(/\{(\d+)-(\d+)\}/g, (_, low, high) =>
    String(Number(low) + (hash(seed, ++turn, 7) % (Number(high) - Number(low) + 1))).padStart(
      low.length,
      '0',
    ),
  );
};

/** People astride the bench of a ride-on car. Whoever sits in front of the player is a child, so that the player sees over them. */
function seatRiders(v, { at: seats, taken = 1 }, scale, random) {
  const people = seats
    .filter(() => random() < taken)
    .map(([x, y, z]) => {
      const inFront = v.ahead > 0 || (v.ahead === 0 && z < 0);
      const pose = { pose: 'astride', ...(inFront ? { child: true } : {}) };
      return person(random, pose).translate(x * scale, y * scale, z * scale);
    });
  if (people.length) {
    const kit = makeKit();
    kit.put(peopleMaterial, join(people));
    kit.done(v.body);
  }
}

/** trains: owner of the materials, wheels, lamps and cabs. v: the vehicle, as the engine describes it, with its place in the roster and its look. */
// eslint-disable-next-line max-lines-per-function -- TODO: It builds what a look may have, one after another. Give each its own function in a table by name.
export function buildLook(trains, v) {
  const { look } = v;
  const { coats } = trains;
  const seed = hash(v.slot, v.train, 9);
  const random = seeded(seed);
  const materials = {
    glass: trains.paint.room,
    bright: trains.m.bright,
    brass: trains.m.brass,
    lamp: trains.paint.lamp,
    darkLamp: trains.paint.darkLamp,
    coal: trains.paint.coal,
    saloon: trains.paint.saloon,
    seats: SEATS,
  };
  // Paint fades in the sun and each vehicle was painted on another day: vary says how much hue, strength and light may differ.
  const paints = Object.fromEntries(
    Object.entries(look.paints).map(([name, { colour, dust, vary }]) => {
      const paint = coats.paint(colour, dust);
      if (vary) {
        paint.colour.offsetHSL(...vary.map(most => (random() - 0.5) * 2 * most));
      }
      return [name, paint];
    }),
  );
  const numbers = Object.fromEntries(
    Object.entries(look.numbers ?? {}).map(([name, pattern]) => [name, numbered(pattern, seed)]),
  );
  const say = text => text.replace(/\{(\w+)\}/g, (_, name) => numbers[name] ?? '');
  // A model of an engine is the engine at another scale, but its wheels must fit their own rails.
  const S = look.scale ?? 1;
  const rail = trains.gauge / 2 / S;
  const assemble = (parts, group, from = 0) => {
    const kit = makeKit(S);
    for (const part of parts) {
      if (part.when && part.when !== look.load) {
        continue;
      }
      for (const e of part.ends ? [1, -1] : [1]) {
        for (const s of part.both ? [1, -1] : [1]) {
          for (let n = 0; n < (part.repeat?.times ?? 1); n++) {
            const [dx, dy, dz] = (part.repeat?.step ?? [0, 0, 0]).map(step => step * n);
            const out = part.rail ? rail : 0;
            const p = ([x, y, z]) => at((x + dx + out) * s, y + dy, (z + dz) * e - from);
            const way = ([x, y, z]) => at(x * s, y, z * e);
            BUILD[part.part](
              {
                kit,
                coats,
                materials,
                random,
                say,
                p,
                way,
                s,
                e,
                leads: v.leads,
                paint: paints[part.paint] ?? materials[part.paint],
                face: (face, point) => faceOf(face, p(point), s, e),
              },
              part,
            );
          }
        }
      }
    }
    kit.done(group);
  };
  const place = one => at(...one.at).multiplyScalar(S);
  const run = (holder, { paint, ...bogies }, from = 0) =>
    BOGIES[bogies.kind](trains, holder, {
      at: bogies.at.map(z => (z - from) * S),
      spread: bogies.spread * S,
      under: bogies.under * S,
      paint: paints[paint],
    });
  assemble(look.parts, v.body);
  if (look.riders) {
    seatRiders(v, look.riders, S, random);
  }
  if (look.bogies) {
    run(v, look.bogies);
  }
  if (look.gear) {
    gear(trains, v, look.gear, S);
  }
  if (look.tender) {
    const { from, parts, bogies, rider: person } = look.tender;
    const tender = (v.tender = new THREE.Group());
    tender.position.z = from * S;
    v.group.add(tender);
    assemble(parts, tender, from);
    run({ group: tender, turning: v.turning, wheelRadius: bogies.wheel * S }, bogies, from);
    if (person) {
      const { x, y, z } = place(person);
      rider(tender, [x, y, z - from * S]);
    }
  }
  if (look.backhead) {
    footplate(trains, v, look, S);
  }
  const { smoke, headlight, driver, cab, valve, eye } = look;
  if (smoke) {
    v.chimney = place(smoke);
  }
  if (valve) {
    v.dome = place(valve);
  }
  if (headlight) {
    const { y, z } = place(headlight);
    addHeadlight(trains, v, y, -z);
  }
  if (driver) {
    addDriver(trains, v, driver.at);
  }
  if (cab) {
    addDesk(trains, v, { ...cab, eye: at(...cab.eye) });
  }
  if (eye) {
    v.eye = place(eye);
  }
}
