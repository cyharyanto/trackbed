// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// A scene in which most things never move. For each picture three.js works out anew where everything is, also rails, houses and hills, and thousands of
// parts take longer than all the trains. Here a thing may be marked as still, and is then passed over.

import * as THREE from 'three';

const STILL = Symbol('still');

/** Says that a thing and all its parts stay where they are now. Move one of them later, and nobody will see it. */
export function keepStill(thing) {
  thing.traverse(part => {
    part.updateMatrix();
    part.matrixAutoUpdate = false;
  });
  thing.updateMatrixWorld(true);
  thing[STILL] = true;
  return thing;
}

export class StillScene extends THREE.Scene {
  updateMatrixWorld(force) {
    if (this.matrixAutoUpdate) {
      this.updateMatrix();
    }
    for (const child of this.children) {
      if (!child[STILL]) {
        child.updateMatrixWorld(force);
      }
    }
  }
}
