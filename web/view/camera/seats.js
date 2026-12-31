// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The cameras that sit in the train: the driver's seat and a passenger's. Both sway with the vehicle.

// @ts-check

/** @import { Eye, State } from '../../../types/engine.ts' */
/** @import { Cab } from '../../route/cab.js' */
/** @import { Measures, VehicleSize } from './measures.js' */

import * as THREE from 'three';

const TOP_SWAY = 18; // m/s from which a seat sways no more

/**
 * What a seat needs to know of a vehicle in the picture. eye: where the driver's head is, in the vehicle.
 * @typedef {VehicleSize & { group: THREE.Object3D, eye?: THREE.Vector3 }} Seated
 */

/**
 * Turns the camera as the vehicle is turned, and then by angles of its own, in radians: down, to the left, and over.
 * @param {THREE.Camera} camera
 * @param {THREE.Object3D} group
 * @param {number} down
 * @param {number} left
 * @param {number} over
 */
function face(camera, group, down, left, over) {
  camera.quaternion
    .copy(group.quaternion)
    .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(down, left, over, 'YXZ')));
}

/**
 * Two slow waves that never quite repeat, stronger at speed. a, b: radians a second. by: how far each goes.
 * @param {State} state
 * @param {number} pace
 * @returns {(a: number, b: number, by: number) => number}
 */
function swaying(state, pace) {
  const t = state.time;
  const strength = Math.min(1, (Math.abs(state.speed) * pace) / TOP_SWAY);
  return (a, b, by) => (Math.sin(t * a) + Math.sin(t * b + 1)) * by * strength;
}

/**
 * A seat in the cab or beside a window. look: where the player has turned the head.
 * @param {THREE.Camera} camera
 * @param {Seated} vehicle
 * @param {State} state
 * @param {object} how
 * @param {string} how.view
 * @param {{ x: number, y: number }} how.look radians
 * @param {Measures} how.sizes
 */
export function sit(camera, vehicle, state, { view, look, sizes }) {
  const { group, height, length } = vehicle;
  const sway = swaying(state, sizes.pace);
  const driving = view === 'cab';
  const seat = driving
    ? (vehicle.eye ?? new THREE.Vector3(0, height * 0.7, -length / 2)).clone()
    : new THREE.Vector3(...sizes.rider.seat(vehicle));
  seat.x += sway(5.1, 8.3, sizes.bob);
  seat.y += sway(7.7, 12.9, sizes.bob * 0.7);
  camera.position.copy(seat.applyQuaternion(group.quaternion)).add(group.position);
  face(
    camera,
    group,
    look.y - (driving ? sizes.cabDown : sizes.rider.down) + sway(6.3, 9.9, 0.0012),
    look.x + (driving ? 0 : sizes.rider.aside),
    sway(4.7, 7.1, 0.0016),
  );
}

/**
 * The driver's seat of a vehicle whose cab is a photograph. The view ahead and that picture are parts of one picture, 4 by 3, and lose the same edges.
 * @param {THREE.PerspectiveCamera} camera
 * @param {{ group: THREE.Object3D, eye: THREE.Vector3, cab: Eye }} vehicle
 * @param {State} state
 * @param {{ cab: Cab, sizes: Measures }} how
 */
export function sitBehindPicture(camera, vehicle, state, { cab, sizes }) {
  const { innerWidth: width, innerHeight: high } = window;
  const { w, h, x, y } = cab.fit(width, high);
  const { group } = vehicle;
  const [down, turn] = vehicle.cab.way;
  const sway = swaying(state, sizes.pace);
  camera.fov = 45;
  camera.aspect = 4 / 3;
  camera.setViewOffset(w, h, x, y, width, high);
  camera.position.copy(vehicle.eye).applyQuaternion(group.quaternion).add(group.position);
  face(
    camera,
    group,
    THREE.MathUtils.degToRad(-down) + sway(6.3, 9.9, 0.0009),
    THREE.MathUtils.degToRad(-turn),
    sway(4.7, 7.1, 0.0009),
  );
  cab.draw(performance.now());
}
