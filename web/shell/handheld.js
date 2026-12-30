// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// What a device in the hand needs: the controls that are not needed all the time behind one button, the whole screen for the picture, and a screen that does not go
// dark while a train is being driven without a touch.

import { $ } from './page.js';

function showAll(on) {
  $('drive').classList.toggle('all', on);
  $('more').setAttribute('aria-expanded', String(on));
}

function offerFullScreen() {
  const button = $('fullScreen');
  // On a computer the browser has a key for it. Some phones do not allow it at all.
  button.hidden = !document.fullscreenEnabled || !matchMedia('(pointer: coarse)').matches;
  button.onclick = () =>
    document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
  document.addEventListener('fullscreenchange', () => {
    button.textContent = document.fullscreenElement ? 'Leave full screen' : 'Full screen';
    showAll(false);
  });
}

export function fitTheHand() {
  $('more').onclick = () => showAll(!$('drive').classList.contains('all'));
  $('view').addEventListener('pointerdown', () => showAll(false));
  offerFullScreen();
}

/** Keeps the screen on while `wanted` says so. A browser gives it up by itself when the page is hidden, so it is asked again. */
export class Awake {
  #lock = null;

  constructor(wanted) {
    this.wanted = wanted;
    document.addEventListener('visibilitychange', () => this.update());
  }

  async update() {
    const on = this.wanted() && !document.hidden;
    if (on && (!this.#lock || this.#lock.released)) {
      // Refused when the battery is low. The drive goes on without it.
      this.#lock = (await navigator.wakeLock?.request('screen').catch(() => null)) ?? null;
    } else if (!on) {
      await this.#lock?.release();
      this.#lock = null;
    }
  }
}
