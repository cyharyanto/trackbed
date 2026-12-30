// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Chooses which camera shows the train, and passes on what the player does with the pointer.

import * as THREE from 'three';
import { Chase } from './chase.js';
import { Lineside } from './lineside.js';
import { measures } from './measures.js';
import { sit, sitBehindPicture } from './seats.js';
import { TunnelWait } from './tunnel-wait.js';

export const VIEWS = ['chase', 'cab', 'lineside', 'rider'];
// How much is seen from top to bottom, in degrees, on a screen that is wide and on one that is upright.
const ANGLES = { chase: [42, 60], lineside: [42, 60], cab: [62, 78], rider: [60, 76] };

export class Cameras {
  #chase = new Chase();
  #lineside = new Lineside();
  #tunnel = new TunnelWait();
  #look = { x: 0, y: 0 };
  #closer = 1;
  #behindPicture = false;

  /** watching: which vehicle is followed. */
  constructor(camera, watching) {
    this.camera = camera;
    this.watching = watching;
    this.view = 'chase';
    this.cab = null; // a cab that is a photograph, if the engine has one
  }

  setRailway(land, small) {
    this.land = land;
    this.sizes = measures(small);
  }

  /** Whether the camera waits at the end of a tunnel. */
  get waiting() {
    return this.#tunnel.waiting;
  }

  get orbit() {
    return this.#chase.orbit;
  }

  setView(view) {
    this.view = view;
    if (view !== 'cab') {
      this.camera.clearViewOffset();
    }
    this.#look.x = this.#look.y = 0;
    this.#closer = 1;
    this.#tunnel.startAgain();
    this.#startAgain();
  }

  #startAgain() {
    this.#chase.startAgain();
    this.#lineside.startAgain();
  }

  drag(dx, dy) {
    if (this.view === 'chase') {
      this.#chase.drag(dx, dy);
      return;
    }
    const { clamp } = THREE.MathUtils;
    this.#look.x = clamp(this.#look.x + dx * 0.004, -2.6, 2.6);
    this.#look.y = clamp(this.#look.y + dy * 0.004, -1.1, 1);
  }

  zoom(by) {
    if (this.view === 'chase') {
      this.#chase.zoom(by);
    } else {
      this.#closer = THREE.MathUtils.clamp(this.#closer * by, 0.35, 1.2);
    }
  }

  /** hidden: whether the followed vehicle is in a tunnel. */
  follow(vehicle, state, { elapsed, hidden }) {
    const { camera, view, land, sizes, cab } = this;
    const angle = this.#angle();
    if (view === 'cab' && cab) {
      this.#behindPicture = true;
      sitBehindPicture(camera, vehicle, state, { cab, sizes });
      return;
    }
    this.#setAngle(angle);
    if (view === 'cab' || view === 'rider') {
      sit(camera, vehicle, state, { view, look: this.#look, sizes });
      return;
    }
    const ahead = this.watching.ahead(this.watching.index(view));
    const { speed } = state;
    const scene = { land, sizes, ahead, state, speed, elapsed, hidden };
    if (this.#tunnel.update(vehicle, scene)) {
      this.#startAgain();
    }
    if (this.#tunnel.waiting) {
      this.#tunnel.follow(camera, vehicle, scene);
    } else if (view === 'chase') {
      const narrow = Math.max(1, 1.15 / Math.max(camera.aspect, 0.6));
      this.#chase.follow(camera, vehicle, { ...scene, narrow });
    } else {
      this.#lineside.follow(camera, vehicle, scene);
    }
  }

  #angle() {
    const [wide, upright] = ANGLES[this.view];
    const angle = window.innerWidth < window.innerHeight ? upright : wide;
    return this.view === 'chase' ? angle : angle * this.#closer;
  }

  #setAngle(angle) {
    const { camera } = this;
    if (this.#behindPicture) {
      this.#behindPicture = false;
      camera.aspect = window.innerWidth / window.innerHeight;
    } else if (Math.abs(camera.fov - angle) <= 0.01) {
      return;
    }
    camera.fov = angle;
    camera.updateProjectionMatrix();
  }
}
