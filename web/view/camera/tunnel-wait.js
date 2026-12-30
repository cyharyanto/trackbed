// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Nothing outside can be seen of a train in a tunnel. This camera waits where the train will come out, and watches it leave.

import * as THREE from 'three';

const FORGET = 400; // metres from the tunnel at which the wait ends in any case
// Places in front of the tunnel: which side, and how far out.
const PLACES = [
  [1, 9],
  [-1, 9],
  [1, 6.5],
  [-1, 6.5],
  [1, 12],
  [-1, 12],
];

export class TunnelWait {
  #portal = null;
  #place = null;

  startAgain() {
    this.#portal = null;
  }

  get waiting() {
    return this.#portal !== null;
  }

  /** Begins or ends the wait. Says whether it has just ended. hidden: whether the followed vehicle is in a tunnel. */
  update({ group, length }, { land, ahead, speed, hidden }) {
    if (this.#portal && !hidden) {
      const p = this.#portal;
      const { x, z } = group.position;
      const out = (x - p.x) * p.ox + (z - p.z) * p.oz;
      if (out > length * 1.2 || group.position.distanceTo(p) > FORGET) {
        this.#portal = null;
        return true;
      }
    } else if (hidden && !this.#portal) {
      this.#portal = nextPortal(land.portals, group.position, ahead, speed < -0.1 ? -1 : 1);
      this.#place = null;
    }
    return false;
  }

  follow(camera, { group, height }, { land, sizes, hidden }) {
    const p = this.#portal;
    const mouth = new THREE.Vector3(p.x, p.y + height * 0.5, p.z);
    this.#place ??= standBefore(p, mouth, land, sizes.mouth);
    camera.position.copy(this.#place);
    camera.lookAt(hidden ? mouth : group.position.clone().setY(group.position.y + height * 0.45));
  }
}

/** The nearest end of a tunnel that lies ahead, or the nearest of all. */
function nextPortal(portals, at, ahead, way) {
  const score = p => {
    const isAhead = ((p.x - at.x) * ahead.x + (p.z - at.z) * ahead.z) * way > 0;
    return at.distanceTo(p) + (isAhead ? 0 : 1e6);
  };
  return [...portals].sort((a, b) => score(a) - score(b))[0] ?? null;
}

function standBefore(p, mouth, land, scale) {
  const places = PLACES.map(([side, out]) => {
    const at = new THREE.Vector3(
      p.x + (p.ox * out - p.oz * side * 1.9) * scale,
      0,
      p.z + (p.oz * out + p.ox * side * 1.9) * scale,
    );
    at.y = Math.max(land.height(at.x, at.z) + 0.6 * scale, p.y + 0.7 * scale);
    return at;
  });
  return places.find(at => land.clearView(at, mouth)) ?? places.at(-1);
}
