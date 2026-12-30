// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// What a finger, a mouse or a wheel does on the picture: drag, zoom, or tap.

const STILL = 6; // pixels that a finger may move and still be tapping

/** to: what to call, as { drag(dx, dy), zoom(by), tap(x, y) }. */
export function listenToPointer(canvas, to) {
  const touches = new Map();
  let pinch = 0;
  let tapped = null; // where a single finger or button went down, until it moves too far to be a tap

  canvas.addEventListener('pointerdown', event => {
    canvas.setPointerCapture(event.pointerId);
    touches.set(event.pointerId, event);
    tapped = touches.size === 1 ? { x: event.clientX, y: event.clientY } : null;
  });

  for (const end of ['pointerup', 'pointercancel']) {
    canvas.addEventListener(end, event => {
      touches.delete(event.pointerId);
      pinch = 0;
      if (tapped && end === 'pointerup') {
        to.tap(event.clientX, event.clientY);
      }
      tapped = null;
    });
  }

  canvas.addEventListener('pointermove', event => {
    const before = touches.get(event.pointerId);
    if (!before) {
      return;
    }
    if (tapped && Math.hypot(event.clientX - tapped.x, event.clientY - tapped.y) > STILL) {
      tapped = null;
    }
    touches.set(event.pointerId, event);
    if (touches.size !== 2) {
      to.drag(event.clientX - before.clientX, event.clientY - before.clientY);
      return;
    }
    const [a, b] = [...touches.values()];
    const apart = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    if (pinch) {
      to.zoom(pinch / apart);
    }
    pinch = apart;
  });

  const wheel = event => {
    event.preventDefault();
    to.zoom(Math.exp(event.deltaY * 0.001));
  };
  canvas.addEventListener('wheel', wheel, { passive: false });
}
