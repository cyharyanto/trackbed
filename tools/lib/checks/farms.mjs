// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Checks of the farms beside the line: that every part of a building touches another or the ground, that an animal is one connected skin that
// stands on its hooves and reaches the grass, that no herd comes near the track, however long one watches, and that a dam holds its water.

import { shoreOf } from '../../../web/view/land/dams.js';
import { THREE, frameOf, hideOf } from '../scene.mjs';
import { looseParts } from '../vehicles.mjs';

const BUILDINGS = ['a farmhouse', 'a farm shed', 'a clothesline', 'a ute', 'a windmill', 'a gate'];
const WATCHED = 300; // seconds of a herd's life
const ROOM = 12; // metres that an animal keeps from the track
const BANK = 0.2; // metres that the ground around a dam stands above its water at least

/** The parts of farm buildings that touch nothing. */
export function checkBuildings(scene) {
  const things = [...scene.children, ...(scene.userData.things ?? [])];
  const buildings = things.filter(({ name }) => BUILDINGS.includes(name));
  return buildings.flatMap(building => {
    const { name } = building;
    // The ground under it, on which posts, wheels and bales stand.
    const whole = new THREE.Group();
    const ground = new THREE.Mesh(new THREE.BoxGeometry(40, 2, 40).translate(0, -0.99, 0));
    const standing = building.clone();
    standing.matrixAutoUpdate = true; // on the page a building stays where it is
    standing.position.set(0, 0, 0);
    standing.rotation.set(0, 0, 0);
    whole.add(ground, standing);
    const { x, z } = building.position;
    return looseParts(whole, name, 8).map(fault => ({ ...fault, x, z }));
  });
}

/** The pieces of a shape that share no point with each other, and its lowest place. */
function measure(shape) {
  const { array } = shape.attributes.position;
  const index = shape.index.array;
  const parent = Array.from({ length: array.length / 3 }, (_, i) => i);
  const find = i => {
    while (parent[i] !== i) {
      i = parent[i] = parent[parent[i]];
    }
    return i;
  };
  for (let i = 0; i < index.length; i += 3) {
    parent[find(index[i])] = find(index[i + 1]);
    parent[find(index[i + 1])] = find(index[i + 2]);
  }
  const used = new Set(index);
  const low = Math.min(...[...used].map(i => array[i * 3 + 1]));
  return { count: new Set([...used].map(find)).size, low };
}

/** Animals of a landscape that fall apart, float, sink or cannot reach the grass. */
export function checkHides({ animals }) {
  return Object.entries(animals ?? {})
    .filter(([name]) => name !== 'about')
    .flatMap(([name, kind]) => {
      const { count, low } = measure(hideOf(kind, kind.height * 0.028));
      const { mouth } = frameOf(kind);
      const fault = text => ({ check: 'an animal', text: `${name}: ${text}` });
      return [
        ...(count > 1 ? [fault(`its skin is in ${count} pieces`)] : []),
        ...(Math.abs(low) > kind.height * 0.06
          ? [fault(`its hooves are ${(low * 100).toFixed(0)} cm from the ground`)]
          : []),
        ...(mouth > 0.05
          ? [
              fault(
                `its mouth stays ${(mouth * 100).toFixed(0)} cm above the grass. Give it a longer neck`,
              ),
            ]
          : []),
      ];
    });
}

/** Animals that come near the track or walk into water or a building while one watches. */
export function checkHerds(land, { kinds }) {
  const faults = [];
  for (const { herds } of kinds) {
    for (const { animals } of herds) {
      for (const animal of animals) {
        for (let t = 0; t < WATCHED; t += 0.5) {
          animal.live(0.5, Infinity);
          const { x, z } = animal;
          if (land.nearest(x, z).distance < ROOM || land.isWet(x, z)) {
            faults.push({
              check: 'an animal',
              text: 'an animal walks to the track or into water',
              x,
              z,
            });
            break;
          }
        }
      }
    }
  }
  return faults;
}

/** Dams whose water would run out over the bank, and buildings that stand in one. */
export function checkDams(land, { homes, sheds, dams }) {
  const fault = (text, { x, z }) => ({ check: 'a dam', text, x, z });
  const leaks = dams.filter(dam =>
    Array.from({ length: 72 }, (_, i) => (i / 72) * 2 * Math.PI).some(angle => {
      const out = shoreOf(dam, angle) + 1.5;
      const bank = land.height(dam.x + Math.cos(angle) * out, dam.z + Math.sin(angle) * out);
      return bank < dam.level + BANK;
    }),
  );
  const buildings = [...homes, ...sheds, ...homes.flatMap(home => home.sheds)];
  return [
    ...leaks.map(dam => fault('the water of a dam runs over its bank', dam)),
    ...buildings
      .filter(({ x, z }) => land.isWet(x, z))
      .map(place => fault('a farm building stands in a dam', place)),
  ];
}
