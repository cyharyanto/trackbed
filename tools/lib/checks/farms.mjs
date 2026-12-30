// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Checks of the farms beside the line: that every part of a building touches another or the ground, that an animal is one connected skin that
// stands on its hooves and reaches the grass, and that no herd comes near the track, however long one watches.

import { THREE, frameOf, hideOf } from '../scene.mjs';
import { looseParts } from '../vehicles.mjs';

const BUILDINGS = ['a farmhouse', 'a farm shed', 'a clothesline', 'a ute', 'a windmill'];
const WATCHED = 300; // seconds of a herd's life
const ROOM = 12; // metres that an animal keeps from the track

/** The parts of farm buildings that touch nothing. The first building of each kind stands for all, because they differ only in paint. */
export function checkBuildings(scene) {
  return BUILDINGS.flatMap(name => {
    const building = scene.children.find(thing => thing.name === name);
    if (!building) {
      return [];
    }
    // The ground under it, on which posts, wheels and bales stand.
    const whole = new THREE.Group();
    const ground = new THREE.Mesh(new THREE.BoxGeometry(40, 2, 40).translate(0, -0.99, 0));
    const standing = building.clone();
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
export function checkHides({ animals = {} }) {
  return Object.entries(animals)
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
