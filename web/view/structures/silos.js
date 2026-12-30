// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Wheat silos beside a country station: concrete cells side by side, the tower whose elevator lifts the grain, the gallery that carries it
// over the cells, and the iron shed where lorries tip it. The sizes are assumed, from the look of photographs.

import * as THREE from 'three';
import { seeded } from '../random.js';
import { at, sheet } from './iron.js';

const CELL = { radius: 3.9, high: 23 };
const ALONG = [-11.4, -3.8, 3.8, 11.4]; // metres from the middle, along the line
const TOWER = { wide: 5.2, long: 6, high: 33 };
const FOOT = 1; // metres that everything goes into the ground

/** Rain runs down concrete in dark streaks that begin under the rim and fade towards the ground. */
function streaked(shape, random) {
  const { position } = shape.attributes;
  const around = 48;
  const streaks = Array.from({ length: around }, () => random() ** 2 * 0.42);
  const colour = [];
  for (let i = 0; i < position.count; i++) {
    const turn = Math.atan2(position.getZ(i), position.getX(i)) / (2 * Math.PI) + 0.5;
    const high = Math.min(1, Math.max(0, position.getY(i) / CELL.high + 0.5));
    const shade = 1 - streaks[Math.round(turn * around) % around] * (0.25 + 0.75 * high);
    colour.push(shade, shade * 0.99, shade * 0.96);
  }
  shape.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  return shape;
}

function cells({ add }, concrete, roof, random) {
  const { radius, high } = CELL;
  for (const z of ALONG) {
    const shaft = new THREE.CylinderGeometry(radius, radius, high + FOOT, 48, 6, true);
    add(concrete, streaked(shaft, random), 0, (high - FOOT) / 2, z);
    const rim = new THREE.CylinderGeometry(radius + 0.18, radius + 0.18, 0.5, 48);
    add(concrete, streaked(rim, random), 0, high, z);
    add(roof, new THREE.ConeGeometry(radius + 0.1, 0.9, 48), 0, high + 0.68, z);
  }
}

/** Iron walls and a roof with two slopes around a rectangle. The ridge runs along z. */
function ironHouse({ add }, wall, roof, [w, d], from, eaves, ridge, z) {
  const corners = [at(-w, 0, d), at(w, 0, d), at(w, 0, -d), at(-w, 0, -d)];
  const place = (corner, y) => at(corner.x, y, corner.z + z);
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % 4];
    const side = [place(a, from), place(b, from), place(b, eaves), place(a, eaves)];
    if (i % 2 === 0) {
      side.splice(3, 0, at(0, ridge, a.z + z));
    }
    add(wall, sheet(side));
  });
  for (const s of [-1, 1]) {
    const [out, end] = [w + 0.3, d + 0.3];
    const low = eaves - ((ridge - eaves) / w) * 0.3 + 0.04;
    add(
      roof,
      sheet([
        at(s * out, low, z + s * -end),
        at(s * out, low, z + s * end),
        at(0, ridge + 0.04, z + s * end),
        at(0, ridge + 0.04, z + s * -end),
      ]),
    );
  }
}

export function silos(site, { points: [[x, y, z, heading]], right }) {
  const { m, land } = site;
  const ground = Math.min(y - 0.3, land.height(x, z));
  const kit = site.kit(x, ground, z, -heading);
  const concrete = m.platformEdge.clone();
  concrete.color?.set('#b3aa98');
  concrete.vertexColors = true;
  const iron = m.roof.clone();
  iron.color?.set('#8f9694');
  cells(kit, concrete, iron, seeded(Math.round(x + z)));
  const end = ALONG.at(-1) + CELL.radius + TOWER.long / 2 - 0.4;
  ironHouse(
    kit,
    iron,
    m.roof,
    [TOWER.wide / 2, TOWER.long / 2],
    -FOOT,
    TOWER.high,
    TOWER.high + 1.6,
    end,
  );
  // The gallery runs from the tower over the middle of the cells.
  const long = (end - ALONG[0]) / 2 + 1;
  ironHouse(
    kit,
    iron,
    m.roof,
    [1.3, long],
    CELL.high + 0.6,
    CELL.high + 3,
    CELL.high + 3.7,
    end - long,
  );
  // The shed for lorries stands on the side away from the line.
  const away = Math.sign(right) || 1;
  const shed = [away * (CELL.radius + 3.4), ALONG[2]];
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      kit.box(m.steel, 0.22, 5 + FOOT, 0.22, shed[0] + s * 3.2, (5 - FOOT) / 2, shed[1] + t * 5);
    }
  }
  kit.add(
    m.roof,
    new THREE.BoxGeometry(7.4, 0.12, 11.4).rotateZ(-away * 0.14),
    shed[0],
    5,
    shed[1],
  );
  kit.done();
  site.stands.push({ name: 'the silos', x, y: ground, z });
  land.keepClear.push([x, z, 24, 'path']);
}
