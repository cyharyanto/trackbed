// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// How far, how high and how fast things are for the cameras, on an ordinary railway and on a miniature one. Lengths are in metres.

// @ts-check

/** @import { Point, VehicleReport } from '../../../types/engine.ts' */
/** @typedef {typeof FULL} Measures */
/** @typedef {Pick<VehicleReport, 'length' | 'width' | 'height'>} VehicleSize */

const FULL = {
  pace: 1, // how fast the train seems, for the swaying of a seat
  bob: 0.007,
  rider: {
    /** @type {(vehicle: VehicleSize) => Point} */
    seat: ({ width, height }) => [-width * 0.5 - 0.42, height * 0.66, 0], // leaning out of a window
    aside: 0.2, // radians
    down: 0.07,
  },
  cabDown: 0.11,
  chase: { away: 32, above: 0.8 },
  mouth: 3.4, // how much farther from a tunnel than on a miniature railway
  lineside: {
    along: 170, // how far ahead of the train a new place is chosen
    out: 11, // how far beside the track
    eyes: 1.75,
    higher: 3.5, // a second try, for deep cuttings and the end of a line
    clear: 6, // nearer to the track than this is too close
    stone: { within: 18, beside: 8 }, // the front of a tunnel
    aboveTrack: 7, // standing higher than this shows only roofs
    least: 1, // above the rail
  },
};

/** @type {Measures} */
const MINIATURE = {
  pace: 2.6,
  bob: 0.004,
  rider: {
    seat: ({ length }) => [-0.1, 1.2, -length * 0.1], // behind the head of whoever sits in front
    aside: 0.05,
    down: 0.2,
  },
  cabDown: 0.2,
  chase: { away: 6.4, above: 0.16 },
  mouth: 1,
  lineside: {
    along: 26,
    out: 2.1,
    eyes: 0.75,
    higher: 1,
    clear: 1.3,
    stone: { within: 5, beside: 2.5 },
    aboveTrack: 1.8,
    least: 0.3,
  },
};

/** @param {boolean} small */
export const measures = small => (small ? MINIATURE : FULL);
