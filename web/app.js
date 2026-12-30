// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The page: it joins the first screen, the options, the saved drives and the drive. web/shell has the parts.

import { openDialogs } from './shell/dialogs.js';
import { Drive } from './shell/drive.js';
import { FirstScreen } from './shell/first-screen.js';
import { fitTheHand } from './shell/handheld.js';
import { offerKeeping } from './shell/keeping.js';
import { listenToKeys } from './shell/keys.js';
import { BuiltIn } from './shell/libraries.js';
import { Options } from './shell/options.js';
import { $, tell } from './shell/page.js';
import { CANNOT_DRAW, canDraw } from './view/can-draw.js';
import { showFailure } from './shell/progress.js';
import { SavedDrives } from './shell/saved-drives.js';
import { afterThrownAway } from './shell/thrown-away.js';

const options = new Options();
let screen;
let saves;
let now = null; // the drive. Leaving it loads the page anew, so there is never a second one

function start({ library, session, ...resumed }) {
  // Asked before anything large is fetched.
  if (!canDraw()) {
    showFailure(CANNOT_DRAW);
    return;
  }
  now = new Drive({
    library,
    session: { settings: options.forEngine, ...session },
    options,
    ...resumed,
  });
}

/** Goes on with a saved drive, or shows it again from where it was opened. */
async function openSaved(saved, replay) {
  const library = await screen.libraryFor(saved.folder);
  if (!library) {
    return;
  }
  const { session, drive, before, commands, steps } = saved;
  start(
    replay
      ? { library, session, saved: before, repeat: { commands, steps } }
      : { library, session, saved: drive },
  );
}

function listenToDriver() {
  $('pause').onclick = () => now.pause(!now.paused);
  $('save').onclick = () => saves.keep(now);
  $('leave').onclick = $('again').onclick = () => location.reload();
  $('planScale').onclick = () => {
    const { plan } = now.stats;
    plan.follow = !plan.follow;
    $('planScale').setAttribute('aria-pressed', String(!plan.follow));
  };
  const step = (name, way) => held => now.controls.step(name, way, held);
  const stepCutoff = way => () => now.controls.stepCutoff(way);
  const jobs = {
    powerUp: step('throttle', 1),
    powerDown: step('throttle', -1),
    brakeUp: step('trainBrake', 1),
    brakeDown: step('trainBrake', -1),
    emergency: () => now.controls.emergency(),
    forward: () => now.controls.reverse(1),
    neutral: () => now.controls.reverse(0),
    reverse: () => now.controls.reverse(-1),
    horn: { down: () => now.controls.horn(true), up: () => now.controls.horn(false) },
    cutoffUp: stepCutoff(1),
    cutoffDown: stepCutoff(-1),
    cocks: () => now.controls.toggleCocks(),
    switchAhead: () => now.controls.throwSwitch(),
    cab: () => now.view.set('cab'),
    chase: () => now.view.set('chase'),
    lineside: () => now.view.set('lineside'),
    rider: () => now.view.set('rider'),
    towardsFront: () => now.view.step(-1),
    towardsBack: () => now.view.step(1),
    first: () => now.view.choose(0),
    last: () => now.view.choose(Infinity),
    stats: () => {
      $('stats').open = !$('stats').open;
    },
    pause: () => now.pause(!now.paused),
    save: () => saves.keep(now),
    help: () => $('keys').showModal(),
  };
  listenToKeys(options, jobs, () => now?.open && !document.querySelector('dialog[open]'));
}

// For tests and curious people in the console.
globalThis.trackbed = {
  get now() {
    return now;
  },
  get open() {
    return now?.open ?? false;
  },
  get engine() {
    return now?.engine;
  },
  get world() {
    return now?.world;
  },
  get stats() {
    return now?.stats;
  },
  get sound() {
    return now?.listening.sound;
  },
  get ownSounds() {
    return now?.listening.ownSounds;
  },
  get faults() {
    return now?.faults;
  },
  get ownFolder() {
    return screen.library.reader;
  },
  options,
  drive: session => start({ library: screen.library, session }),
  openFolder: (list, name) => screen.openFolder(list, name),
  set: (name, value) => now.controls.set(name, value),
  setView: view => now.view.set(view),
  cutoff: value => now.controls.cutoff(value),
  cocks: open => now.controls.cocks(open),
  reverse: way => now.controls.reverse(way),
};

async function welcome() {
  openDialogs(options);
  listenToDriver();
  fitTheHand();
  tell(
    $('lastDrive'),
    afterThrownAway() || (canDraw() ? '' : `Driving is not possible here: ${CANNOT_DRAW}`),
  );
  const builtIn = await BuiltIn.open();
  screen = new FirstScreen(builtIn, start);
  saves = new SavedDrives({
    engine: builtIn.index.engine,
    printOf: route => builtIn.printOf(route),
    go: openSaved,
  });
  await screen.open();
  await offerKeeping();
}

welcome().catch(error => {
  console.error(error);
  showFailure(`${error.message}. Open the page through a web server, not as a file.`);
});
