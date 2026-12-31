// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The sheds of a farm: an iron roof on posts, open to the yard for machines and hay, or closed with a door. Some stand far out in a paddock.

import * as THREE from 'three';
import { at, sheet } from './iron.js';

// Metres. often: how many of a hundred real sheds have about this floor.
const SIZES = [
  { often: 14, wide: 6, deep: 5.4, eaves: 2.6, ridge: 3.5, closed: true },
  { often: 31, wide: 9, deep: 7, eaves: 3.4, ridge: 4.8, closed: true },
  { often: 17, wide: 12, deep: 8.5, eaves: 3.6, ridge: 5.2, barn: true },
  { often: 15, wide: 17, deep: 7.6, eaves: 3.6, ridge: 5 },
  { often: 23, wide: 20, deep: 11, eaves: 4.6, ridge: 6.6 },
];

const SKIRT = 0.45; // metres that the walls go into the ground
const LEAN_TO = 3.4; // metres that the low roof along the end of a barn reaches out

export function sizeOfShed(random) {
  let left = random() * SIZES.reduce((sum, { often }) => sum + often, 0);
  return SIZES.find(({ often }) => (left -= often) < 0) ?? SIZES[1];
}

function frame({ box, add }, paints, { wide, deep, eaves, ridge }) {
  const [w, d] = [wide / 2, deep / 2];
  const bays = Math.round(wide / 4);
  for (let i = 0; i <= bays; i++) {
    const px = (i / bays - 0.5) * (wide - 0.2);
    box(paints.post, 0.2, eaves + 0.4, 0.2, px, eaves / 2 - 0.2, -d + 0.1);
    box(paints.post, 0.2, eaves + 0.4, 0.2, px, eaves / 2 - 0.2, d - 0.1);
  }
  box(paints.post, wide, 0.22, 0.1, 0, eaves - 0.08, -d + 0.1);
  add(paints.shed, sheet([at(w, -SKIRT, d), at(-w, -SKIRT, d), at(-w, eaves, d), at(w, eaves, d)]));
  for (const s of [-1, 1]) {
    const end = [
      at(s * w, -SKIRT, -d),
      at(s * w, -SKIRT, d),
      at(s * w, eaves, d),
      at(s * w, ridge, 0),
      at(s * w, eaves, -d),
    ];
    add(paints.shed, sheet(end));
  }
}

function roof({ add }, paints, { wide, deep, eaves, ridge }) {
  const over = 0.35;
  const [w, d] = [wide / 2 + over, deep / 2 + over];
  const low = eaves - ((ridge - eaves) / (deep / 2)) * over + 0.05;
  for (const s of [-1, 1]) {
    add(
      paints.shedRoof,
      sheet([
        at(s * w, low, s * d),
        at(-s * w, low, s * d),
        at(-s * w, ridge + 0.05, 0),
        at(s * w, ridge + 0.05, 0),
      ]),
    );
  }
}

/** The front of a closed shed, with a sliding door that hangs from a rail. */
function front({ box, add }, m, paints, { wide, deep, eaves }) {
  const [w, d] = [wide / 2, deep / 2];
  add(
    paints.shed,
    sheet([at(-w, -SKIRT, -d), at(w, -SKIRT, -d), at(w, eaves, -d), at(-w, eaves, -d)]),
  );
  const door = Math.min(3.4, wide * 0.42);
  const high = eaves - 0.35;
  box(paints.shedDoor, door, high - 0.04, 0.05, -w * 0.3, high / 2 + 0.02, -d - 0.06);
  box(m.steel, door * 1.9, 0.09, 0.1, -w * 0.3 + door * 0.45, high + 0.04, -d - 0.06);
  box(m.steel, 0.05, 0.4, 0.05, -w * 0.3 + door * 0.4, 1.1, -d - 0.1);
}

/** Round bales side by side on the floor, each row one bale deep, with a second layer in the hollows between them. */
function hay({ add }, { straw }, { wide, deep }, random) {
  const bale = 0.72;
  const pitch = bale * 1.94; // they press flat against each other
  const across = Math.max(2, Math.round((wide * 0.3 + random() * wide * 0.4) / (bale * 2)));
  const rows = Math.max(1, Math.floor((deep - 2.4) / 1.3));
  const left = random() < 0.5 ? -1 : 1;
  for (let row = 0; row < rows; row++) {
    const pz = deep / 2 - 0.9 - row * 1.3;
    const put = (px, py) =>
      add(
        straw,
        new THREE.CylinderGeometry(bale, bale, 1.25, 16).rotateX(Math.PI / 2),
        left * (wide / 2 - 1.1 - px),
        py,
        pz,
      );
    const count = row === rows - 1 ? 2 + Math.floor(random() * (across - 1)) : across;
    for (let i = 0; i < count; i++) {
      put(i * pitch, bale);
      if (i && random() < 0.7) {
        put((i - 0.5) * pitch, bale + pitch * 0.84);
      }
    }
  }
}

/**
 * A hay barn: tree trunks that carry the roof, iron only high up in its ends, and a low roof along each end that rests on posts of its own.
 */
function barn({ box, add }, paints, { wide, deep, eaves, ridge }) {
  const [w, d] = [wide / 2, deep / 2];
  const trunk = (px, pz, high, thick) =>
    add(
      paints.post,
      new THREE.CylinderGeometry(thick * 0.8, thick, high + 0.5, 9),
      px,
      high / 2 - 0.25,
      pz,
    );
  const bays = Math.max(2, Math.round(wide / 4));
  for (let i = 0; i <= bays; i++) {
    for (const s of [-1, 1]) {
      trunk((i / bays - 0.5) * (wide - 0.4), s * (d - 0.2), eaves - 0.02, 0.17);
    }
  }
  const low = eaves * 0.68;
  for (const s of [-1, 1]) {
    box(paints.post, wide, 0.16, 0.14, 0, eaves - 0.08, s * (d - 0.2));
    box(paints.post, 0.14, 0.16, deep, s * (w - 0.2), eaves - 0.1, 0);
    add(
      paints.shed,
      sheet([
        at(s * (w - 0.12), eaves - 0.12, -d),
        at(s * (w - 0.12), eaves - 0.12, d),
        at(s * (w - 0.12), ridge, 0),
      ]),
    );
    for (const pz of [-d + 0.3, 0, d - 0.3]) {
      trunk(s * (w + LEAN_TO - 0.3), pz, low, 0.11);
    }
    box(paints.post, 0.12, 0.14, deep, s * (w + LEAN_TO - 0.3), low - 0.02, 0);
    add(
      paints.shedRoof,
      sheet([
        at(s * (w + LEAN_TO), low - 0.02, s * -d),
        at(s * (w + LEAN_TO), low - 0.02, s * d),
        at(s * (w - 0.14), eaves - 0.02, s * d),
        at(s * (w - 0.14), eaves - 0.02, s * -d),
      ]),
    );
  }
}

/** place: { x, z, heading, floor }. It opens along heading. */
export function shed(site, { x, z, heading, floor }, size, paints, random) {
  site.making = 'a farm shed';
  const kit = site.kit(x, floor, z, -heading);
  const isBarn = size.barn && random() < 0.6;
  (isBarn ? barn : frame)(kit, paints, size);
  roof(kit, paints, size);
  if (isBarn) {
    if (random() < 0.7) {
      hay(kit, paints, size, random);
    }
  } else if (size.closed || random() < 0.35) {
    front(kit, site.m, paints, size);
  } else if (random() < 0.75) {
    hay(kit, paints, size, random);
  }
  kit.done();
  site.stands.push({ name: 'the farm shed', x, y: floor, z });
  site.land.keepClear.push([
    x,
    z,
    Math.hypot(size.wide + (isBarn ? LEAN_TO * 2 : 0), size.deep) / 2 + 1.5,
  ]);
  const ahead = size.deep / 2 + 3;
  site.land.keepClear.push([
    x + Math.sin(heading) * ahead,
    z - Math.cos(heading) * ahead,
    3.4,
    'path',
  ]);
}
