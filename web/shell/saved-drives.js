// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Drives that the player saved: to go on with, to watch again, and to carry to another device as a file.
//
// What is saved: { form, when, title, clock, engine, print, folder, session, drive, before, commands, steps }
//   engine, print     which engine and which track made it. Another one may read the same bytes in another way, so then the drive is refused
//   folder            the name of the person's own folder, or null for a built-in railway
//   drive             the simulation as it stood, in the words of Open Rails
//   before            the simulation as it was opened with, when the drive itself had been resumed
//   commands, steps   what the driver did since then, so that it can be watched again

import { $, make, toast } from './page.js';
import { clockOf } from './readings.js';
import { forgetDrive, keepDrive, savedDrives } from './remember.js';

const FORM = 1;
const ENDING = '.trackbed-drive';
const LARGEST = 64 * 1024 * 1024; // bytes. Real ones have less than one million

async function textOf(bytes) {
  if (!bytes) {
    return null;
  }
  const address = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(new Blob([bytes]));
  });
  return address.slice(address.indexOf(',') + 1);
}
const bytesOf = text => (text ? Uint8Array.from(atob(text), c => c.charCodeAt(0)) : null);

const isCommand = one =>
  Array.isArray(one) &&
  Number.isInteger(one[0]) &&
  typeof one[1] === 'string' &&
  Number.isFinite(one[2]);

/** Reads a file that came from anywhere, so nothing in it is taken for granted. */
async function readFile(file) {
  if (file.size > LARGEST) {
    throw new Error('it is too large');
  }
  const found = JSON.parse(await file.text());
  const words = ['title', 'clock', 'engine', 'drive'];
  if (
    found.form !== FORM ||
    words.some(word => typeof found[word] !== 'string') ||
    typeof found.session?.route !== 'string' ||
    typeof found.session.time !== 'string' ||
    !Number.isFinite(found.when) ||
    !Number.isInteger(found.steps) ||
    !Array.isArray(found.commands) ||
    !found.commands.every(isCommand)
  ) {
    throw new Error('it is not a saved drive of this version');
  }
  return { ...found, drive: bytesOf(found.drive), before: bytesOf(found.before) };
}

export class SavedDrives {
  /** engine: which engine this page has. printOf(route): which track. `go` is called with the saved drive, and whether to replay it. */
  constructor({ engine, printOf, go }) {
    Object.assign(this, { engine, printOf, go });
    $('openSaved').onclick = () => this.show();
    $('savedFile').onchange = () => this.#import($('savedFile').files[0]);
  }

  async show() {
    await this.#list();
    $('saved').showModal();
  }

  /** Keeps a drive as it stands now. */
  async keep(drive) {
    const { library, session, railway, engine } = drive;
    const { drive: bytes, commands, steps } = await engine.ask('save');
    const clock = clockOf(engine.sample().time);
    try {
      await keepDrive({
        form: FORM,
        when: Date.now(),
        title: railway.name,
        clock,
        engine: this.engine,
        print: library.printOf(session.route) ?? null,
        folder: library.folder,
        session,
        drive: bytes,
        before: drive.saved,
        commands,
        steps,
      });
      toast(`Saved at ${clock}. Find it on the first screen, under Saved drives.`, 5);
    } catch (error) {
      toast(`The browser did not keep the drive: ${error?.message ?? 'no reason given'}`, 6);
    }
  }

  /** Why a drive cannot be opened here, or an empty text. */
  #refusal({ engine, print, folder, session }) {
    if (engine !== this.engine) {
      return 'Made with another version of Trackbed, which would continue it differently.';
    }
    if (!folder && print !== this.printOf(session.route)) {
      return 'This railway has changed since.';
    }
    return '';
  }

  async #list() {
    const drives = await savedDrives();
    $('savedNone').hidden = drives.length > 0;
    $('savedList').replaceChildren(...drives.map(drive => this.#row(drive)));
  }

  #row(drive) {
    const refusal = this.#refusal(drive);
    const row = make('li');
    const button = (text, onclick, disabled = false) =>
      make('button', text, { type: 'button', onclick, disabled });
    const open = replay => () => {
      $('saved').close();
      this.go(drive, replay);
    };
    const from = drive.folder ? `, from ${drive.folder}` : '';
    row.append(
      make('strong', `${drive.title}, ${drive.clock}`),
      make('span', refusal || `Saved ${new Date(drive.when).toLocaleString()}${from}`),
      button('Continue', open(false), Boolean(refusal)),
      button('Replay', open(true), Boolean(refusal)),
      button('To a file', () => this.#export(drive)),
      button('Delete', async () => {
        await forgetDrive(drive);
        await this.#list();
      }),
    );
    return row;
  }

  async #export(drive) {
    const text = JSON.stringify({
      ...drive,
      drive: await textOf(drive.drive),
      before: await textOf(drive.before),
    });
    const address = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const time = drive.clock.replace(':', '');
    make('a', '', { href: address, download: `${drive.title} ${time}${ENDING}` }).click();
    setTimeout(() => URL.revokeObjectURL(address), 60000);
  }

  async #import(file) {
    if (!file) {
      return;
    }
    $('savedFile').value = '';
    try {
      await keepDrive(await readFile(file));
      $('savedNote').hidden = true;
      await this.#list();
    } catch (error) {
      $('savedNote').hidden = false;
      $('savedNote').textContent = `${file.name} could not be opened: ${error.message}.`;
    }
  }
}
