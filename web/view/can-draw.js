// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Whether this browser can draw in three dimensions. Asking costs nothing, while the engine and the pictures are many megabytes.

export const CANNOT_DRAW =
  'this browser cannot draw in three dimensions. WebGL 2 may be turned off in its settings, or be missing for this graphics card. Try another browser.';

let able;

export function canDraw() {
  if (able === undefined) {
    const context = document.createElement('canvas').getContext('webgl2');
    able = Boolean(context);
    // A browser allows only a few of these at a time.
    context?.getExtension('WEBGL_lose_context')?.loseContext();
  }
  return able;
}
