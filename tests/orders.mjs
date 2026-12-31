// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Counts the orders that a picture from the cab would send to the graphics card, without a browser, and proves that joining distant land loses
// nothing: every tree and every piece of ground is drawn once, whether its square is in a block or not.
//
//   node tests/orders.mjs

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EngineSession, root } from '../tools/lib/engine.mjs';
import { THREE, buildScene, describe } from '../tools/lib/scene.mjs';

// Only now does Node.js know where three.js is: see scene-hooks.mjs.
const { StillScene, keepStill } = await import('../web/view/still-scene.js');

// The train is not counted, and neither are shadows. Raise a limit only for something that a player sees.
const RAILWAYS = [
  { route: 'WattleCreek', consist: 'branch-steam', most: 650 },
  { route: 'Gilas', consist: 'coal-loaded', most: 650 },
];
const PLACES = [0.1, 0.5, 0.9]; // parts of the way along the line

async function sceneOf(route, consist) {
  const session = await new EngineSession().start({ route, path: 'outbound', consist });
  const file = join(root, 'content', 'ROUTES', route, 'trackbed-scenery.json');
  const railway = await describe(session, JSON.parse(readFileSync(file, 'utf8')));
  await session.close();
  const made = buildScene(railway);
  made.structures.bulbs = [];
  return made;
}

/** Brings all the land around a place, as it is some time after the drive has begun. */
function settle({ land, line, structures }, [x, y, z]) {
  land.follow(x, z, true);
  while (land.queue.length || land.making || land.unjoined) {
    land.follow(x, z);
  }
  line.follow(x, z, 0);
  structures.follow(new THREE.Vector3(x, y + 3, z));
}

function eyeAt([x, y, z], [ax, ay, az]) {
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 6000);
  camera.position.set(x, y + 3, z);
  camera.lookAt(ax, ay + 3, az);
  camera.updateMatrixWorld();
  return new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  );
}

function ordersFrom(view, thing) {
  if (!thing.visible) {
    return 0;
  }
  const isDrawn =
    (thing.isMesh || thing.isLine) &&
    !(thing.isInstancedMesh && !thing.count) &&
    (!thing.frustumCulled || view.intersectsObject(thing));
  return thing.children.reduce((sum, child) => sum + ordersFrom(view, child), isDrawn ? 1 : 0);
}

/** Trees and corners of ground: all that the squares hold, and all that is there to be seen. */
function countLand({ squares, blocks }) {
  const sum = meshes =>
    meshes.reduce(
      (total, mesh) => total + (mesh.isInstancedMesh ? mesh.count : mesh.geometry.index.count),
      0,
    );
  const own = [...squares.values()].flatMap(({ children }) => children);
  const joined = [...blocks.blocks.values()].flatMap(({ meshes }) => meshes);
  const loose = own.filter(({ visible, userData }) => visible || !userData.joined);
  return [sum(own), sum([...loose, ...joined])];
}

let failed = 0;
const say = (right, text) => {
  failed += right ? 0 : 1;
  console.log(`${right ? 'ok  ' : 'FAIL'} ${text}`);
};

for (const { route, consist, most } of RAILWAYS) {
  const made = await sceneOf(route, consist);
  const { far } = made.land;
  let orders = 0;
  for (const part of PLACES) {
    const at = Math.floor(far.length * part);
    settle(made, far[at]);
    made.scene.updateMatrixWorld(true);
    orders += ordersFrom(eyeAt(far[at], far[at + 1]), made.scene) / PLACES.length;
    const [held, drawn] = countLand(made.land);
    say(held === drawn, `${route}: ${drawn} of ${held} trees and corners are drawn once`);
  }
  say(orders <= most, `${route}: ${Math.round(orders)} orders for a picture, at most ${most}`);
}

const scene = new StillScene();
const [still, moving] = [keepStill(new THREE.Object3D()), new THREE.Object3D()];
scene.add(still, moving);
still.position.x = moving.position.x = 5;
scene.updateMatrixWorld();
say(
  still.matrixWorld.elements[12] === 0 && moving.matrixWorld.elements[12] === 5,
  'what stands still is passed over, and what moves is not',
);
process.exitCode = failed ? 1 : 0;
