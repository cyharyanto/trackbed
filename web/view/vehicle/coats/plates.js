// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The sheet of plates: doors, grilles, dented sheet and letters, each at its own place.

import { seeded } from '../../random.js';
import { DRAWINGS } from './drawings.js';
import { grey, surface } from './marks.js';
import { Sheet } from './sheet.js';
import { drawSteel } from './steel.js';

/** The sheet is this many units wide and high. */
export const UNITS = 2048;
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.-/ ';
const CELL = [100, 124];
const ROW = 20;
// x, y, width and height on the sheet of plates.
const PLACES = {
  door: [0, 0, 300, 620],
  doorLouvre: [300, 0, 300, 620],
  doorPort: [600, 0, 300, 620],
  louvres: [900, 0, 560, 440],
  mesh: [1460, 0, 560, 440],
  fan: [900, 440, 400, 400],
  tread: [1300, 440, 400, 400],
  hazard: [1700, 440, 348, 180],
  data: [1700, 620, 348, 220],
  hatch: [0, 620, 300, 230],
  vents: [300, 620, 300, 230],
  bolted: [600, 620, 300, 230],
  sheet0: [0, 860, 500, 780],
  sheet1: [500, 860, 500, 780],
  sheet2: [1000, 860, 500, 780],
  sheet3: [1500, 860, 500, 780],
};
const cellOf = letter => {
  const n = Math.max(0, LETTERS.indexOf(letter));
  return [(n % ROW) * CELL[0], 1660 + Math.floor(n / ROW) * CELL[1], ...CELL];
};

/** Where a part is on the sheet, by its name. A name outside the list is taken as a letter. */
export const placeOf = name => PLACES[name] ?? cellOf(name);

// Letters stand alone: what is round them is cut away.
const drawLetter = letter => (c, h, r, w, tall) => {
  h.fillStyle = grey(128);
  h.fillRect(0, 0, w, tall);
  r.fillStyle = surface(0.5);
  r.fillRect(0, 0, w, tall);
  c.fillStyle = grey(240);
  c.font = 'bold 118px "Arial Narrow", Arial, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(letter, w / 2, tall / 2 + 6, w - 10);
};

export function drawPlates(size) {
  const sheet = new Sheet(size, UNITS);
  const random = seeded(4127);
  const draw = (name, drawing) => sheet.at(PLACES[name], (...pens) => drawing(...pens, random));
  for (const [name, drawing] of Object.entries(DRAWINGS)) {
    draw(name, drawing);
  }
  for (const name of ['sheet0', 'sheet1', 'sheet2', 'sheet3']) {
    draw(name, drawSteel);
  }
  for (const letter of LETTERS) {
    sheet.at(cellOf(letter), drawLetter(letter));
  }
  return sheet.textures(5.2, false);
}
