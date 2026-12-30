// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The trains in the picture: a body for each vehicle that the engine reports, put where the engine says. What a vehicle looks like is
// content: see vehicle/format.js. A vehicle's front is towards -z and the top of the rail is at y = 0.

import * as THREE from 'three';
import { showInside, showReadings } from './vehicle/cab.js';
import { Coats } from './vehicle/coats.js';
import { buildLook } from './vehicle/look.js';
import { vehicleMaterials } from './vehicle/materials.js';
import { plainLook } from './vehicle/plain-look.js';
import { at, makeKit } from './vehicle/shapes.js';
import { moveRods } from './vehicle/steam.js';

export class Trains {
  /** surfaces: the materials of the picture, such as steel and rail. fine: whether paint is drawn in detail. */
  constructor(scene, surfaces, gauge, night, fine = true) {
    Object.assign(this, { scene, gauge, night, fine });
    this.m = surfaces;
    this.small = gauge < 0.7;
    this.vehicles = [];
    this.paint = vehicleMaterials(surfaces, night);
  }

  // Drawn when the first vehicle needs them.
  get coats() {
    return (this.ownCoats ??= new Coats(this.fine));
  }

  setRoster(roster) {
    for (const vehicle of this.vehicles) {
      this.scene.remove(vehicle.group);
    }
    this.vehicles = roster.map((description, i) => this.build(description, i, roster));
    this.vehicles.forEach(vehicle => this.scene.add(vehicle.group));
  }

  build(v, i, roster) {
    const group = new THREE.Group();
    const body = new THREE.Group();
    group.add(body);
    const own = roster.filter(other => other.player);
    const seat = Math.min(own.length - 1, 2); // the car from which a passenger looks out at first
    const vehicle = {
      ...v,
      look: v.look ?? plainLook(v),
      slot: i,
      leads: roster[i - 1]?.train !== v.train,
      ahead: v.player ? seat - own.indexOf(v) : -1,
      group,
      body,
      turning: [],
      parts: {},
    };
    buildLook(this, vehicle);
    if (roster[i + 1]?.train !== v.train) {
      this.addTailLamps(vehicle);
    }
    return vehicle;
  }

  addTailLamps(v) {
    const kit = makeKit();
    const k = v.height / 4;
    for (const s of [-1, 1]) {
      const y = v.height * (this.small ? 0.42 : 0.34);
      const z = v.length / 2 - (this.small ? 0.03 : 0.2);
      kit.tube(
        this.paint.tail,
        0.075 * k + 0.02,
        0.075 * k + 0.02,
        0.05,
        s * v.width * 0.36,
        y,
        z,
        'z',
        16,
      );
      if (this.small) {
        kit.rod(
          this.paint.black,
          at(s * v.width * 0.36, y, z),
          at(s * v.width * 0.1, y, z - 0.07),
          0.008,
        );
      } else {
        kit.tube(this.paint.black, 0.04, 0.04, 0.12, s * v.width * 0.36, y, z - 0.07, 'z', 12);
      }
    }
    kit.done(v.body);
  }

  /** Shows the cab of a vehicle from the inside, or puts its outside back. */
  look(vehicle, inside) {
    showInside(vehicle, inside);
  }

  /** Puts every vehicle where the engine says, turns its wheels and moves what the driver sees. */
  place(vehicles, size, state) {
    const turn = new THREE.Quaternion();
    const back = new THREE.Quaternion();
    this.vehicles.forEach((vehicle, i) => {
      const n = i * size;
      if (n + size > vehicles.length) {
        return;
      }
      vehicle.group.position.set(vehicles[n], vehicles[n + 1], vehicles[n + 2]);
      vehicle.group.quaternion
        .set(vehicles[n + 3], vehicles[n + 4], vehicles[n + 5], vehicles[n + 6])
        .normalize();
      const travelled = vehicles[n + 7] * (vehicle.flipped ? -1 : 1);
      for (const [mesh, r] of vehicle.turning) {
        mesh.rotation.x = -travelled / r;
      }
      if (vehicle.rods) {
        moveRods(vehicle, -travelled / vehicle.wheelRadius);
      }
      if (vehicle.tender) {
        const next = this.vehicles[i + 1];
        const m = (i + 1) * size;
        if (next && next.train === vehicle.train && m + size <= vehicles.length) {
          turn.set(vehicles[m + 3], vehicles[m + 4], vehicles[m + 5], vehicles[m + 6]).normalize();
          vehicle.tender.quaternion
            .copy(back.copy(vehicle.group.quaternion).invert().multiply(turn))
            .slerp(new THREE.Quaternion(), 0.5);
        }
      }
      if (vehicle.driven) {
        showReadings(this, vehicle, state);
      }
    });
  }
}
