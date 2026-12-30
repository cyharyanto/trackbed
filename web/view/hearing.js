// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Where each vehicle is heard from: how far, how much to the right, and how far behind the head of its train.

import * as THREE from 'three';

const ENGINES = ['diesel', 'steam'];

export class Hearing {
  #rows = null;

  /** vehicles: all in the picture. driven: the number of the player's engine. riding: whether the listener sits in the train, and in which vehicle. */
  constructor(camera) {
    this.camera = camera;
  }

  /** The driven engine, the `count` cars nearest to the camera, and up to `more` other locomotives within `reach` metres. `index` finds
   * the vehicle in the roster, and `near` has them all, the nearest first. */
  measure(vehicles, { driven, view, seat, count, more = 0, reach = 0 }) {
    const riding = view === 'cab' || view === 'rider';
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
    const rows = this.#rowsOf(vehicles);
    const from = (vehicle, index) => ({
      index,
      ...rows[index],
      ...this.#from(vehicle, right, riding),
    });
    const heard = vehicles.map(from).sort((a, b) => a.away - b.away);
    const engine = vehicles[driven];
    return {
      ...(engine ? from(engine, driven) : { away: 0, side: 0 }),
      ear: this.camera.position.toArray(),
      ...(view === 'cab' ? { away: 0 } : {}),
      seat: riding ? vehicles.indexOf(seat) : null,
      near: heard,
      cars: heard.slice(0, count),
      others: heard
        .filter(
          ({ index, away }) =>
            index !== driven && away < reach && ENGINES.includes(vehicles[index].power),
        )
        .slice(0, more),
    };
  }

  #from(vehicle, right, riding) {
    const way = vehicle.group.position.clone().sub(this.camera.position);
    const away = way.length();
    const inside = (riding && vehicle.player) || away < 0.1;
    return {
      away,
      point: vehicle.group.position.toArray(),
      passing: !vehicle.player,
      side: inside ? 0 : (way.dot(right) / away) * Math.min(1, away / 10) * 0.8,
    };
  }

  /** Lengths do not change: measured once, so that no car crosses a rail joint twice. A vehicle of another train keeps its number while trains come and go. */
  #rowsOf(vehicles) {
    if (this.#rows?.of === vehicles) {
      return this.#rows.list;
    }
    const last = new Map();
    const list = vehicles.map((vehicle, i) => {
      const before = last.get(vehicle.train);
      const at = vehicle.group.position;
      const row = before
        ? {
            place: before.place + 1,
            along: before.along + at.distanceTo(vehicles[before.i].group.position),
            i,
          }
        : { place: 0, along: 0, i };
      last.set(vehicle.train, row);
      const id = vehicle.player ? row.place : 1000 * (1 + Math.abs(vehicle.train)) + row.place;
      return { along: row.along, id };
    });
    this.#rows = { of: vehicles, list };
    return list;
  }
}
