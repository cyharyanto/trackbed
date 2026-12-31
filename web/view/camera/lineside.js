// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The camera of someone beside the line, who stands still, lets the train come past, and then walks ahead of it.

// @ts-check

/** @import { State } from '../../../types/engine.ts' */
/** @import { Measures } from './measures.js' */

/**
 * What this camera asks of the land.
 * @typedef {object} Ground
 * @property {(x: number, z: number) => { distance: number, height: number, kind: number }} nearest the nearest track. kind: 1 in a tunnel, 2 on a bridge
 * @property {(x: number, z: number) => number} height
 * @property {(x: number, z: number, within: number) => [mouth: object, front: number, away: number] | null} portalAt the nearest tunnel mouth
 * @property {(eye: THREE.Vector3, thing: THREE.Vector3) => boolean} clearView
 */
/** @typedef {{ group: THREE.Object3D, height: number }} Seen a vehicle in the picture */
/** @typedef {{ land: Ground, ahead: THREE.Vector3, state: State }} Scene ahead: the way that the engine faces */

import * as THREE from 'three';

export class Lineside {
  /** @type {THREE.Vector3 | null} */
  #spot = null;

  startAgain() {
    this.#spot = null;
  }

  /**
   * @param {THREE.Camera} camera
   * @param {Seen} vehicle
   * @param {Scene & { sizes: Measures }} scene
   */
  follow(camera, vehicle, { land, sizes, ahead, state }) {
    const { group, height } = vehicle;
    if (!this.#spot || this.#spot.distanceTo(group.position) > sizes.lineside.along) {
      this.#spot = choosePlace(vehicle, { land, sizes: sizes.lineside, ahead, state });
    }
    camera.position.copy(this.#spot);
    camera.lookAt(group.position.x, group.position.y + height * 0.45, group.position.z);
  }
}

// How far beside the track, how far ahead, and on which side, the best first. At the end of a line or in a deep cutting, stand higher, or beside the train.
/**
 * @param {number} side
 * @param {number} higher
 */
function tries(side, higher) {
  return /** @type {[lift: number, outs: number[], places: number[]][]} */ ([
    [0, [1, 1.8, 0.75], [0.5, 0.4, 0.6, 0.3, 0.2, 0.75]],
    [higher, [1, 1.8], [0.3, 0.2, 0.12, -0.15, -0.3]],
  ]).flatMap(([lift, outs, places]) =>
    outs.flatMap(out =>
      places.flatMap(along => [
        { side, along, out, lift },
        { side: -side, along, out, lift },
      ]),
    ),
  );
}

/**
 * @param {Seen} vehicle
 * @param {Scene & { sizes: Measures['lineside'] }} scene
 */
function choosePlace({ group, height }, { land, sizes, ahead, state }) {
  const way = state.speed < -0.1 ? -1 : 1;
  const side = Math.sin(state.time * 7.3) < 0 ? -1 : 1;
  const right = new THREE.Vector3(-ahead.z, 0, ahead.x);
  const train = group.position.clone().setY(group.position.y + height * 0.6);
  /** @type {THREE.Vector3 | null} */
  let spot = null;
  /** @type {THREE.Vector3 | null} */
  let fair = null; // a place that sees the train now, but not all of its way
  /** @type {THREE.Vector3 | null} */
  let best = null;
  for (const one of tries(side, sizes.higher)) {
    spot = group.position
      .clone()
      .addScaledVector(ahead, way * sizes.along * one.along)
      .addScaledVector(right, one.side * one.out * sizes.out);
    const near = land.nearest(spot.x, spot.z);
    if (near.distance < sizes.clear) {
      spot.addScaledVector(right, one.side * (sizes.clear - near.distance + 0.4));
    }
    spot.y = land.height(spot.x, spot.z) + sizes.eyes + one.lift;
    // Never beside or over the stone front of a tunnel, where only stone and grass would be seen.
    const front = land.portalAt(spot.x, spot.z, sizes.stone.within);
    if (near.kind === 1 || (front && front[1] < sizes.stone.beside)) {
      continue;
    }
    const tooHigh = spot.y >= near.height + sizes.aboveTrack + one.lift * 2;
    if (tooHigh || !land.clearView(spot, train)) {
      continue;
    }
    fair ??= spot;
    const passing = train.clone().addScaledVector(ahead, way * sizes.along * one.along * 0.7);
    if (land.clearView(spot, passing)) {
      best = spot;
      break;
    }
  }
  const chosen = /** @type {THREE.Vector3} */ (best ?? fair ?? spot); // tries() always gives some, so spot is one

  const near = land.nearest(chosen.x, chosen.z);
  chosen.y = Math.max(chosen.y, near.height + sizes.least);
  return chosen;
}
