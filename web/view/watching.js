// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Which vehicle of the player's train the camera follows. It can be chosen by steps along the train, or by a tap on the vehicle itself.

import * as THREE from 'three';

const PASSENGER = 2; // a passenger sits in the third vehicle until another is chosen
const EASY = 0.4; // metres around a vehicle that still count as a tap on it, on a railway of ordinary size

export class Watching {
  #chosen = null;
  #changed;

  /** `changed` is called whenever another vehicle is followed. */
  constructor(changed = () => {}) {
    this.#changed = changed;
    this.vehicles = [];
    this.driven = 0;
  }

  /** `vehicles`: those of the player's train from front to back. `driven`: the engine with the driver. */
  setTrain(vehicles, driven) {
    this.vehicles = vehicles;
    this.driven = Math.max(0, vehicles.indexOf(driven));
    if (this.#chosen >= vehicles.length) {
      this.#chosen = null;
    }
    this.#changed();
  }

  /** The number of the followed vehicle. The driver never leaves the engine. */
  index(view) {
    if (view === 'cab') {
      return this.driven;
    }
    const usual = view === 'rider' ? Math.min(this.vehicles.length - 1, PASSENGER) : this.driven;
    return this.#chosen ?? usual;
  }

  vehicle(view) {
    return this.vehicles[this.index(view)];
  }

  choose(index) {
    this.#chosen = Math.min(this.vehicles.length - 1, Math.max(0, index));
    this.#changed();
  }

  step(by, view) {
    this.choose(this.index(view) + by);
  }

  /** The way along the train in which the engine faces, at a vehicle that may itself be turned round. */
  ahead(index) {
    const facing = this.#facing(index);
    const turned = this.#towardsFront(index).dot(facing) < 0;
    const engineTurned = this.#towardsFront(this.driven).dot(this.#facing(this.driven)) < 0;
    return turned === engineTurned ? facing : facing.negate();
  }

  /** Follows the nearest vehicle that a ray meets. Says whether there was one. */
  pick(ray, small) {
    const spare = small ? EASY / 5 : EASY;
    const box = new THREE.Box3();
    const local = new THREE.Ray();
    const inverse = new THREE.Matrix4();
    const hit = new THREE.Vector3();
    let nearest = Infinity;
    let found = -1;
    this.vehicles.forEach(({ group, width, height, length }, index) => {
      box.min.set(-width / 2 - spare, 0, -length / 2);
      box.max.set(width / 2 + spare, height + spare, length / 2);
      local.copy(ray).applyMatrix4(inverse.copy(group.matrixWorld).invert());
      if (!local.intersectBox(box, hit)) {
        return;
      }
      const away = hit.distanceTo(local.origin);
      if (away < nearest) {
        nearest = away;
        found = index;
      }
    });
    if (found >= 0) {
      this.choose(found);
    }
    return found >= 0;
  }

  #facing(index) {
    return new THREE.Vector3(0, 0, -1).applyQuaternion(this.vehicles[index].group.quaternion);
  }

  #towardsFront(index) {
    const { vehicles } = this;
    if (vehicles.length < 2) {
      return this.#facing(index);
    }
    const front = vehicles[Math.max(0, index - 1)].group.position;
    const back = vehicles[Math.max(1, index)].group.position;
    return front.clone().sub(back);
  }
}
