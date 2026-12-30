// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The button of the first screen that keeps everything on this device, to drive without a connection.

import { keepAll, missingForDriving, openShelf } from '../kept.js';
import { $, tell } from './page.js';

const megabytes = bytes => `${Math.max(1, Math.round(bytes / 1e6))} MB`;
const sizeOf = files => files.reduce((sum, { bytes }) => sum + bytes, 0);

async function keep(shelf, files) {
  const all = sizeOf(files);
  let done = 0;
  $('keepAll').disabled = true;
  try {
    await navigator.storage?.persist?.(); // asks the browser not to clear it when space gets short
    await keepAll(shelf, files, bytes => {
      done += bytes;
      tell($('keepNote'), `Keeping it on this device: ${Math.floor((done / all) * 100)}%`);
    });
  } catch (error) {
    tell($('keepNote'), `Not everything could be kept: ${error.message}`);
    $('keepAll').disabled = false;
    return;
  }
  await offer(shelf);
}

async function offer(shelf) {
  const files = await missingForDriving(shelf);
  $('keepAll').hidden = !files.length;
  $('keepAll').disabled = false;
  $('keepAll').textContent = `Keep for driving offline (${megabytes(sizeOf(files))})`;
  $('keepAll').onclick = () => keep(shelf, files);
  tell(
    $('keepNote'),
    files.length ? '' : 'Trackbed is kept on this device and runs without a connection.',
  );
}

/** Browsers allow this only on a secure address: https, or this computer itself. Elsewhere the page works as before, with a connection. */
export async function offerKeeping() {
  if (!navigator.serviceWorker) {
    return;
  }
  try {
    await navigator.serviceWorker.register(new URL('../offline.js', import.meta.url), {
      type: 'module',
    });
    if (!navigator.onLine) {
      tell($('keepNote'), 'There is no connection. What is kept on this device can be driven.');
      return;
    }
    await navigator.serviceWorker.ready;
    await offer(await openShelf());
  } catch (error) {
    console.warn('Driving offline is not possible here:', error.message);
  }
}
