// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The camera buttons: from where the player looks, and at which vehicle.

import { VIEWS } from '../view/camera/cameras.js';
import { $ } from './page.js';

const NAMES = { chase: 'Outside', cab: 'Driver', lineside: 'Lineside', rider: 'Passenger' };

export class Viewpoint {
  constructor(world) {
    this.world = world;
    world.watched = () => this.show();
    $('camera').onclick = () => this.set(VIEWS[(VIEWS.indexOf(world.view) + 1) % VIEWS.length]);
    $('towardsFront').onclick = () => this.step(-1);
    $('towardsBack').onclick = () => this.step(1);
  }

  set(view) {
    this.world.setView(view);
    $('camera').textContent = NAMES[view];
    this.show();
  }

  /** Says which vehicle the camera follows. The driver stays in the engine, so there is nothing to choose there. */
  show() {
    const { watching, view } = this.world;
    const last = watching.vehicles.length - 1;
    const index = watching.index(view);
    $('along').hidden = view === 'cab' || last < 1;
    $('watched').textContent = `${index + 1} of ${last + 1}`;
    $('towardsFront').disabled = index === 0;
    $('towardsBack').disabled = index === last;
  }

  /** Moves the camera along the train. From the cab it goes outside first. */
  #lookAlong(move) {
    if (this.world.view === 'cab') {
      this.set('chase');
    }
    move(this.world.watching);
  }
  step(by) {
    this.#lookAlong(watching => watching.step(by, this.world.view));
  }
  choose(index) {
    this.#lookAlong(watching => watching.choose(index));
  }
}
