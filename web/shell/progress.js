// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The page between the first screen and the drive: how far the loading is, or why there is no drive.

import { $ } from './page.js';

/** `share` runs from 0 to 1. Once a drive has failed, whatever is still loading must not hide the reason. */
export function showProgress(text, share) {
  if ($('again').hidden) {
    $('loadingText').textContent = text;
    $('bar').style.width = `${share * 100}%`;
  }
}

export function showFailure(message, wasOpen = false) {
  $('drive').hidden = $('welcome').hidden = true;
  $('loading').hidden = false;
  $('bar').parentElement.hidden = true;
  $('loadingText').textContent =
    `The drive ${wasOpen ? 'had to stop' : 'could not start'}: ${message}`;
  $('again').hidden = false;
}
