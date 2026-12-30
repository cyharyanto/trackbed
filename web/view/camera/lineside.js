// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The camera of someone beside the line, who stands still, lets the train come past, and then walks ahead of it.

import * as THREE from 'three';

export class Lineside {
  #spot = null;

  startAgain() {
    this.#spot = null;
  }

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
function tries(side, higher) {
  return [
    [0, [1, 1.8, 0.75], [0.5, 0.4, 0.6, 0.3, 0.2, 0.75]],
    [higher, [1, 1.8], [0.3, 0.2, 0.12, -0.15, -0.3]],
  ].flatMap(([lift, outs, places]) =>
    outs.flatMap(out =>
      places.flatMap(along => [
        { side, along, out, lift },
        { side: -side, along, out, lift },
      ]),
    ),
  );
}

function choosePlace({ group, height }, { land, sizes, ahead, state }) {
  const way = state.speed < -0.1 ? -1 : 1;
  const side = Math.sin(state.time * 7.3) < 0 ? -1 : 1;
  const right = new THREE.Vector3(-ahead.z, 0, ahead.x);
  const train = group.position.clone().setY(group.position.y + height * 0.6);
  let spot = null;
  let fair = null; // a place that sees the train now, but not all of its way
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
  const chosen = best ?? fair ?? spot;
  const near = land.nearest(chosen.x, chosen.z);
  chosen.y = Math.max(chosen.y, near.height + sizes.least);
  return chosen;
}
