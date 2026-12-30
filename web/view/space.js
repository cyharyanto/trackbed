// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The space a train needs: how wide and high it is with its passengers, and how far it swings out on curves.
// The picture keeps scenery out of it, and tools/validate.mjs checks that nothing is inside it.

/** Railways narrower than this carry people astride low cars, so heads and arms reach well above and beyond them. */
export const RIDE_ON = 0.5;

/** vehicles: the engine's descriptions of every vehicle that may run here, with width, height and length in metres. */
export function trainSpace(gauge, vehicles) {
  const rideOn = gauge < RIDE_ON;
  const most = name => Math.max(...vehicles.map(v => v[name]));
  const width = most('width');
  const length = most('length');
  const margin = rideOn ? 0.05 : 0.15;
  // Boxes above the top of the rail: how far to each side, from which height to which.
  const boxes = rideOn
    ? [
        { half: width / 2 + margin, from: 0.03, to: Math.max(0.5, most('height')) },
        { half: Math.max(width / 2, 0.42) + margin, from: 0.45, to: 1.5 },
      ]
    : [{ half: width / 2 + margin, from: 0.12, to: most('height') + 0.35 + margin }];
  const half = Math.max(...boxes.map(box => box.half));
  return {
    gauge,
    width,
    length,
    boxes,
    half,
    height: Math.max(...boxes.map(box => box.to)),
    /** Ends swing out and middles cut in by up to this much on a curve of this radius. */
    swing: radius => (radius ? length ** 2 / (8 * radius) : 0),
    /** The tightest curve these vehicles are taken to run through: wheels bind below 60 times the gauge, and the ends of long vehicles part company. */
    tightest: Math.max(60 * gauge, length ** 2 / (width * 2)),
  };
}
