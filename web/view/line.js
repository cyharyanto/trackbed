// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Draws what the engine describes: rails on the engine's own geometry, points that move with its switches, and
// signals that show its aspects. Each part of a railway line has a file of its own in track/.

import * as THREE from 'three';
import { keepStill } from './still-scene.js';
import { gather } from './join.js';
import { bufferStops } from './track/buffer-stops.js';
import { CloseDetail } from './track/close-detail.js';
import { partOf, pathOf } from './track/path.js';
import { Rails } from './track/rails.js';
import { Signals } from './track/signals.js';
import { sizes } from './track/sizes.js';
import { findBlades, Switch } from './track/switches.js';
import { TrackBed } from './track/track-bed.js';

export class Line {
  constructor(scene, materials, railway, land, quality) {
    Object.assign(this, { scene, land, size: sizes(railway) });
    /** Pieces of the line that are left out of the picture when they are far away. */
    this.pieces = [];
    this.rails = new Rails(this.size, materials);
    this.bed = new TrackBed(this.size, materials);
    const { sets, cuts } = findBlades(railway, this.size);
    this.paths = [];
    railway.track.forEach((points, i) => {
      const path = pathOf(points);
      if (path.length > 1) {
        this.paths.push(path);
        this.#lay(path, i, cuts.get(i) ?? []);
      }
    });
    this.switches = sets.map(set => set && this.#addSwitch(set, materials));
    this.signals = new Signals(scene, railway.signals, this.size, materials, land);
    const stops = bufferStops(this.paths, this.size, materials);
    if (stops.length) {
      scene.add(...stops.map(keepStill));
    }
    this.makeClose = share =>
      new CloseDetail(scene, this.paths, this.size, this.rails, materials, share);
    this.setQuality(quality);
  }

  /** Stones and fastenings near the eye follow the level of quality, also when it changes during a drive. */
  setQuality({ stones }) {
    if (stones === this.stones) {
      return;
    }
    this.stones = stones;
    this.close?.remove();
    this.close = stones ? this.makeClose(stones) : null;
  }

  // Plain track, in pieces that can be left out one by one.
  #lay(path, seed, cuts) {
    const { small, half, k } = this.size;
    const total = path.at(-1).s;
    const count = Math.max(1, Math.round(total / (small ? 24 : 160)));
    for (let c = 0; c < count; c++) {
      const from = (c / count) * total;
      const to = ((c + 1) / count) * total;
      const group = new THREE.Group();
      const run = partOf(path, from, to);
      for (const side of [-1, 1]) {
        // Leave out what the blades replace.
        let a = from;
        let b = to;
        for (const cut of cuts.filter(cut => cut.side === side)) {
          if (cut.end === 'start') {
            a = Math.max(a, cut.length);
          } else {
            b = Math.min(b, total - cut.length);
          }
        }
        if (b - a > 0.05) {
          const left = a === from && b === to ? run : partOf(path, a, b);
          this.rails.lay(group, left, side * (half + 0.035 * k));
        }
      }
      this.bed.lay(group, run, seed * 1000 + c);
      gather(group);
      this.#addPiece(group, run[Math.floor(run.length / 2)]);
    }
  }

  #addSwitch(set, materials) {
    const made = new Switch(set, this.size, this.rails, materials);
    const { group, frame, toe, out } = made;
    this.#addPiece(group, toe);
    this.scene.add(frame);
    this.land.keepClear.push([
      toe.x + toe.rx * out,
      toe.z + toe.rz * out,
      this.size.small ? 0.3 : 1.2,
    ]);
    return made;
  }

  #addPiece(group, { x, z }) {
    this.pieces.push({ group, x, z });
    this.scene.add(keepStill(group));
  }

  /** Which road each switch is set for, by the engine's numbers. */
  setSwitches(roads) {
    roads.forEach((road, i) => this.switches[i]?.throwTo(road));
  }

  /** What each signal shows, by the engine's aspects. */
  show(aspects) {
    this.signals.show(aspects);
  }

  /** Once a frame. x, z: where the eye is. Far track is a pixel wide, and leaving it out saves most of the drawing. */
  follow(x, z, elapsed) {
    const reach = this.size.small ? 260 : 1500;
    for (const piece of this.pieces) {
      piece.group.visible = Math.hypot(piece.x - x, piece.z - z) < reach;
    }
    this.close?.follow(x, z);
    for (const one of this.switches) {
      one?.move(elapsed);
    }
    this.signals.move(elapsed);
  }
}
