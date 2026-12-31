// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The buildings of a country town of which there is one, or one after the other: the hotel on the corner with its verandas, shops with awnings
// over the footpath, the town hall with its clock, and the church. The sizes are assumed, from the look of photographs.
// In a kit x is to the right, and -z is ahead, towards the street.

import * as THREE from 'three';
import { at, hippedRoof, sheet, strut } from './iron.js';

const FOOT = 1.2; // metres that walls go into the ground, so that no gap shows on a slope

/** A wall block with its foot in the ground. */
const block = ({ box }, material, wide, high, deep, x = 0, z = 0) =>
  box(material, wide, high + FOOT, deep, x, (high - FOOT) / 2, z);

/** A window or a door with a frame, on a wall that looks ahead, or to a side when turned. */
function opening({ box }, site, trim, [x, y, z], [w, h], { side = false, door = null } = {}) {
  const size = (extra, thick) =>
    side ? [thick, h + extra, w + extra] : [w + extra, h + extra, thick];
  box(trim, ...size(0.22, 0.1), x, y + h / 2, z);
  box(door ?? site.window, ...size(0, 0.16), x, y + h / 2, z);
  if (!door) {
    box(trim, ...(side ? [0.18, 0.05, w] : [w, 0.05, 0.18]), x, y + h / 2, z);
  }
}

const HOTEL = { wide: 19, deep: 15, storey: 4, veranda: 3.2 };

/** One floor of the veranda around the front and the two sides: floor, posts, lace under its beam, and a railing upstairs. */
function gallery(kit, m, paints, y, upstairs) {
  const { box } = kit;
  const { wide, deep, storey, veranda } = HOTEL;
  const [w, d] = [wide / 2 + veranda - 0.15, deep / 2 + veranda - 0.15];
  const back = deep / 2;
  const runs = [
    { from: [-w, -d], to: [w, -d], bays: 8 },
    { from: [-w, -d], to: [-w, back], bays: 6 },
    { from: [w, -d], to: [w, back], bays: 6 },
  ];
  for (const { from, to, bays } of runs) {
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const long = Math.hypot(dx, dz);
    const middle = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
    const lay = (material, high, thick, up) =>
      box(material, dx ? long : thick, high, dx ? thick : long, middle[0], up, middle[1]);
    lay(paints.trim, 0.18, 0.12, y + storey - 0.35);
    lay(paints.lace, 0.42, 0.03, y + storey - 0.62);
    if (upstairs) {
      lay(paints.trim, 0.08, 0.09, y + 1.02);
      lay(paints.trim, 0.06, 0.06, y + 0.14);
      const bars = Math.round(long / 0.34);
      for (let i = 1; i < bars; i++) {
        const t = i / bars;
        box(paints.lace, 0.035, 0.86, 0.035, from[0] + dx * t, y + 0.58, from[1] + dz * t);
      }
    }
    for (let i = 0; i <= bays; i++) {
      const t = i / bays;
      const [px, pz] = [from[0] + dx * t, from[1] + dz * t];
      const foot = upstairs ? 0 : FOOT;
      box(paints.trim, 0.14, storey - 0.3 + foot, 0.14, px, y + (storey - 0.3 - foot) / 2, pz);
    }
  }
}

export function hotel(site, { x, z, heading, floor }, paints) {
  const { m } = site;
  site.making = 'a hotel';
  const kit = site.kit(x, floor, z, -heading);
  const { box, add } = kit;
  const { wide, deep, storey, veranda } = HOTEL;
  const [w, d] = [wide / 2, deep / 2];
  block(kit, paints.wall, wide, storey * 2 + 0.4, deep);
  box(m.boards, wide + veranda * 2, 0.22, deep + veranda, 0, storey - 0.11, -veranda / 2);
  box(m.concrete, wide + veranda * 2, FOOT, deep + veranda, 0, 0.12 - FOOT / 2, -veranda / 2);
  gallery(kit, m, paints, 0.05, false);
  gallery(kit, m, paints, storey, true);
  for (const y of [0.12, storey]) {
    for (const px of [-7.6, -4.2, 4.2, 7.6]) {
      opening(kit, site, paints.trim, [px, y + 0.7, -d], [1.3, 2]);
    }
    for (const s of [-1, 1]) {
      for (const pz of [-4.6, 0, 4.6]) {
        opening(kit, site, paints.trim, [s * w, y + 0.7, pz], [1.2, 2], { side: true });
      }
    }
    opening(kit, site, paints.trim, [0, y, -d], [1.8, 2.7], { door: paints.door });
  }
  // The veranda has a low roof of its own under the eaves of the house.
  const eaves = storey * 2 - 0.35;
  hippedRoof(
    add,
    paints.roof,
    [w + veranda + 0.3, eaves, d + veranda + 0.3],
    [w - 0.1, eaves + 1, d - 0.1],
  );
  const top = storey * 2 + 0.4;
  box(paints.trim, wide + 0.5, 0.35, deep + 0.5, 0, top + 0.5, 0);
  block(kit, paints.wall, wide - 0.1, top + 0.6, deep - 0.1);
  hippedRoof(add, paints.roof, [w + 0.4, top + 0.66, d + 0.4], [2, top + 3.9, 0.001]);
  for (const [px, pz] of [
    [-7, 3],
    [7, 3],
    [-6.4, -3.6],
    [6.4, -3.6],
  ]) {
    box(m.brick, 0.95, 4.4, 0.8, px, top + 1.5, pz);
    box(m.stone, 1.15, 0.18, 1, px, top + 3.7, pz);
  }
  kit.done();
  site.lamps.push([kit, 0, 3, -d - 1.5]);
  site.land.keepClear.push([x, z, 15]);
}

/** A shop with a false front above its awning, wall to wall with its neighbours. */
export function shop(site, { x, z, heading, wide, deep, high, floor, isCorner }, paints, index) {
  const { m } = site;
  site.making = 'a shop';
  const kit = site.kit(x, floor, z, -heading);
  const { box, add } = kit;
  const d = deep / 2;
  const crown = 1.1 + (index % 3) * 0.45;
  const face = [paints.wall, m.brick, paints.render, paints.front][index % 4];
  block(kit, isCorner ? m.brick : face, wide, high, deep);
  if (isCorner) {
    // Its side looks at the street that passes the station.
    for (const s of [-1, 1]) {
      for (const pz of [-deep * 0.28, 0, deep * 0.28]) {
        opening(kit, site, paints.trim, [(s * wide) / 2, 1.1, pz], [1.4, 1.8], { side: true });
      }
    }
  }
  box(face, wide, crown + 0.1, 0.3, 0, high + crown / 2, -d + 0.15);
  box(paints.trim, wide + 0.02, 0.2, 0.5, 0, high + crown + 0.05, -d + 0.15);
  if (index % 3 === 2) {
    box(face, wide * 0.4, 0.7, 0.3, 0, high + crown + 0.45, -d + 0.15);
  }
  box(paints.sign, wide * 0.76, 0.6, 0.08, 0, high + crown * 0.45, -d - 0.02);
  // Its iron roof falls to the back, behind the front.
  add(
    paints.roof,
    sheet([
      at(wide / 2, high + 0.02, d + 0.2),
      at(-wide / 2, high + 0.02, d + 0.2),
      at(-wide / 2, high + crown * 0.8, -d + 0.2),
      at(wide / 2, high + crown * 0.8, -d + 0.2),
    ]),
  );
  for (const s of [-1, 1]) {
    const side = [
      at((s * wide) / 2, high, d),
      at((s * wide) / 2, high, -d + 0.2),
      at((s * wide) / 2, high + crown * 0.8, -d + 0.2),
    ];
    add(paints.shed, sheet(side));
  }
  // The shop window on both sides of a door that stands back.
  const pane = (wide - 1.9) / 2;
  for (const s of [-1, 1]) {
    opening(kit, site, paints.trim, [s * (0.7 + pane / 2), 0.55, -d], [pane - 0.3, 2]);
  }
  opening(kit, site, paints.trim, [0, 0.05, -d], [1, 2.3], { door: paints.door });
  awning(kit, m, paints, wide, d, index);
  kit.done();
  site.land.keepClear.push([x, z, Math.max(wide, deep) / 2]);
}

function awning({ box }, m, paints, wide, d, index) {
  const reach = 2.8;
  box(paints.roof, wide - 0.04, 0.09, reach, 0, 3.02, -d - reach / 2);
  box(paints.sign, wide - 0.04, 0.42, 0.06, 0, 2.95, -d - reach);
  for (const s of index % 2 ? [-1, 1] : [-1]) {
    box(paints.trim, 0.1, 3 + FOOT, 0.1, s * (wide / 2 - 0.12), (3 - FOOT) / 2, -d - reach + 0.14);
  }
  box(m.concrete, wide, FOOT, reach, 0, 0.1 - FOOT / 2, -d - reach / 2);
}

export function hall(site, { x, z, heading, floor }, paints) {
  const { m } = site;
  site.making = 'the town hall';
  const kit = site.kit(x, floor, z, -heading);
  const { box, add } = kit;
  block(kit, paints.wall, 15, 7.6, 20);
  box(paints.trim, 15.6, 0.45, 20.6, 0, 7.5, 0);
  hippedRoof(add, paints.roof, [7.6, 7.7, 10.1], [0.001, 10.4, 5]);
  for (const s of [-1, 1]) {
    for (const px of [4.2, 6.4]) {
      opening(kit, site, paints.trim, [s * px, 1.4, -10], [1, 3.6]);
    }
    for (const pz of [-6, -2, 2, 6]) {
      opening(kit, site, paints.trim, [s * 7.5, 1.6, pz], [1.1, 3.4], { side: true });
    }
  }
  // The tower stands before the middle of the front, with a clock on each side.
  const [half, high] = [2.1, 17];
  block(kit, paints.wall, half * 2, high, half * 2, 0, -11);
  for (const y of [7.5, 12.2, high]) {
    box(paints.trim, half * 2 + 0.5, 0.4, half * 2 + 0.5, 0, y, -11);
  }
  opening(kit, site, paints.trim, [0, 0.1, -11 - half], [1.7, 3], { door: paints.door });
  for (let i = 0; i < 4; i++) {
    const turn = (i * Math.PI) / 2;
    const flat = (material, shape, out) =>
      add(material, shape.translate(0, 14.5, half + out).rotateY(turn), 0, 0, -11);
    flat(m.white, new THREE.CylinderGeometry(1.25, 1.25, 0.1, 28).rotateX(Math.PI / 2), 0.03);
    flat(m.steel, new THREE.TorusGeometry(1.25, 0.09, 6, 28), 0.06);
    flat(m.steel, new THREE.BoxGeometry(0.1, 0.95, 0.03).translate(0, 0.42, 0), 0.1);
    flat(m.steel, new THREE.BoxGeometry(0.12, 0.65, 0.03).translate(0, 0.28, 0).rotateZ(-1.9), 0.1);
    flat(site.window, new THREE.BoxGeometry(0.9, 2.2, 0.1).translate(0, -4.7, 0), 0.02);
  }
  hippedRoof(
    (material, shape) => add(material, shape, 0, 0, -11),
    paints.roof,
    [half + 0.2, high + 0.2, half + 0.2],
    [0.05, high + 3.6, 0.05],
  );
  add(m.steel, strut(at(0, high + 3.4, 0), at(0, high + 5.4, 0), 0.05), 0, 0, -11);
  kit.done();
  site.lamps.push([kit, 0, 4, -14]);
  site.land.keepClear.push([x, z, 15]);
}

/** A stone church with a steep roof, narrow windows between buttresses, and a tower with a spire beside its door. */
export function church(site, { x, z, heading, floor }, paints) {
  const { m } = site;
  site.making = 'the church';
  const kit = site.kit(x, floor, z, -heading);
  const { box, add } = kit;
  const [w, eaves, ridge, d] = [4.6, 5.2, 11, 11];
  block(kit, m.stone, w * 2, eaves, d * 2);
  for (const s of [-1, 1]) {
    const gable = [at(s * w, eaves, s * d), at(-s * w, eaves, s * d), at(0, ridge - 0.1, s * d)];
    add(m.stone, sheet(gable.reverse()));
    add(
      paints.slate,
      sheet([
        at(s * (w + 0.45), eaves - 0.55, -s * (d + 0.35)),
        at(s * (w + 0.45), eaves - 0.55, s * (d + 0.35)),
        at(0, ridge, s * (d + 0.35)),
        at(0, ridge, -s * (d + 0.35)),
      ]),
    );
    for (const pz of [-7.5, -3.7, 0.1, 3.9, 7.7]) {
      opening(kit, site, m.white, [s * w, 1.5, pz], [0.75, 2.7], { side: true });
      box(
        m.stone,
        0.7,
        eaves - 0.6 + FOOT,
        0.5,
        s * (w + 0.25),
        (eaves - 0.6 - FOOT) / 2,
        pz + 1.9,
      );
    }
  }
  opening(kit, site, m.white, [0, 4.4, -d], [1.7, 3]);
  opening(kit, site, m.white, [0, 0.05, -d], [1.7, 2.7], { door: paints.door });
  const tower = [w + 1.4, -d + 1.8];
  block(kit, m.stone, 3.6, 12, 3.6, ...tower);
  for (const [dx, dz, side] of [
    [0, -1.8, false],
    [1.8, 0, true],
  ]) {
    opening(kit, site, m.white, [tower[0] + dx, 8.6, tower[1] + dz], [0.8, 2.2], { side });
  }
  hippedRoof(
    (material, shape) => add(material, shape, tower[0], 0, tower[1]),
    paints.slate,
    [2, 11.95, 2],
    [0.03, 20, 0.03],
  );
  add(m.steel, strut(at(0, 19.6, 0), at(0, 21.4, 0), 0.05), tower[0], 0, tower[1]);
  add(m.steel, strut(at(-0.45, 20.8, 0), at(0.45, 20.8, 0), 0.05), tower[0], 0, tower[1]);
  kit.done();
  site.land.keepClear.push([x, z, 13]);
}
