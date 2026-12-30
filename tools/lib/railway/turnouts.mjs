// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The shapes of switches, and the room that they need.

import { write } from './files.mjs';

const RAD = Math.PI / 180;

// The files that every railway in a content folder shares.

/**
 * Turnouts are the only track pieces the engine looks up by shape. Every other section belongs to its route.
 * Each size is [name, radius, angle, clearance]. The clearance is how far along the track from the points a train must
 * stand before another may pass, so it depends on the width of the trains. Railway works it out: see clearanceOf().
 */
export function writeTurnouts(sizes) {
  const sections = [];
  const shapes = [];
  sizes.forEach(({ turnout: { radius, angle }, clearance, gauge }, i) => {
    const first = 30000 + i * 3;
    sections.push(
      `	TrackSection ( ${first} SectionSize ( ${gauge} 10 ) )`,
      `	TrackSection ( ${first + 1} SectionSize ( ${gauge} 0 ) SectionCurve ( ${radius} ${angle} ) )`,
      `	TrackSection ( ${first + 2} SectionSize ( ${gauge} 0 ) SectionCurve ( ${radius} -${angle} ) )`,
    );
    for (const [k, side] of ['right', 'left'].entries()) {
      shapes.push(
        `	TrackShape ( ${i * 2 + k + 1} FileName ( tb_${side}_${i}.s ) NumPaths ( 2 ) MainRoute ( 0 ) ClearanceDist ( ${clearance} ) SectionIdx ( 1 0 0 0 0 ${first} ) SectionIdx ( 1 0 0 0 0 ${first + 1 + k} ) )`,
      );
    }
  });
  write(
    'GLOBAL/tsection.dat',
    'JINX0F0t______',
    `TrackSections ( 40000\n${sections.join('\n')}\n)\nTrackShapes ( ${shapes.length + 1}\n${shapes.join('\n')}\n)`,
  );
}

/** How far from the points two tracks are apart enough for two trains of this width, along the track that turns out. */
export function clearanceOf({ turnout: { spacing, radius, angle }, trainWidth }) {
  const a = angle * RAD;
  const curve = radius * a;
  const offset = radius * (1 - Math.cos(a));
  if (trainWidth > spacing) {
    throw new Error(`Tracks ${spacing} m apart leave no room for trains that need ${trainWidth} m`);
  }
  if (trainWidth <= offset) {
    return Math.ceil(radius * Math.acos(1 - trainWidth / radius) * 10) / 10;
  }
  return Math.ceil((curve + (trainWidth - offset) / Math.sin(a)) * 10) / 10;
}

/** How much straight, level track passingLoop() lays for a second track of this length. */
export function loopRun({ turnout: { spacing, radius, angle }, pieceLength }, length) {
  const a = angle * RAD;
  const diagonal = (spacing - 2 * radius * (1 - Math.cos(a))) / Math.sin(a);
  return 2 * (2 * radius * Math.sin(a) + diagonal * Math.cos(a)) + length + 2 * pieceLength;
}
