// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Some browsers close a page that takes too much memory and load it again without a word: the player drives, and is back on the first screen. So a drive leaves a
// mark while it is on the screen, and takes it away when it ends in any other way. A mark that is still there tells what happened.

import { levelBelow, saveLevel } from '../view/quality.js';

const MARK = 'trackbed.driving';

function mark(level) {
  try {
    if (level) {
      sessionStorage.setItem(MARK, level);
    } else {
      sessionStorage.removeItem(MARK);
    }
  } catch {
    /* storage may be refused */
  }
}

/** Begins to watch a drive at a level of the picture. A page in the background may be closed for other reasons, so there it bears no mark. */
export function watchDrive(level) {
  const update = () => mark(document.hidden ? null : level);
  update();
  document.addEventListener('visibilitychange', update);
  addEventListener('pagehide', () => mark(null));
}

/** What to tell the player when the last drive was thrown away, or an empty text. The next drive begins one level lower. */
export function afterThrownAway() {
  let level = null;
  try {
    level = sessionStorage.getItem(MARK);
  } catch {
    /* storage may be refused */
  }
  mark(null);
  if (!level) {
    return '';
  }
  const lower = levelBelow(level);
  if (!lower) {
    return 'The browser closed the last drive, probably because the memory of this device was full. Close other pages and try again.';
  }
  saveLevel(lower);
  return `The browser closed the last drive, probably because the picture was too much for the memory of this device. It is set to ${lower} now.`;
}
