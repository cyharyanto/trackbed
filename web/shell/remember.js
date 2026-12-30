// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// What the page keeps on this device between visits: the last answers, the options, folders and saved drives. Nothing is sent anywhere. A browser may
// refuse to keep anything, and then the page works as on a first visit.

const SHELF = 'trackbed';
const VERSION = 2;
const FOLDERS = 'folders';
const DRIVES = 'drives';

/** A small object that is kept as text. */
class Note {
  constructor(name) {
    this.name = name;
  }

  read() {
    try {
      return JSON.parse(localStorage.getItem(this.name)) ?? {};
    } catch {
      return {};
    }
  }

  change(values) {
    try {
      localStorage.setItem(this.name, JSON.stringify({ ...this.read(), ...values }));
    } catch {
      /* storage may be refused */
    }
  }
}

export const answers = new Note('trackbed.answers');
export const optionNotes = new Note('trackbed.options');

function openShelf() {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open(SHELF, VERSION);
    opening.onupgradeneeded = () => {
      const shelf = opening.result;
      [...shelf.objectStoreNames].forEach(name => shelf.deleteObjectStore(name));
      [FOLDERS, DRIVES].forEach(name => shelf.createObjectStore(name));
    };
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => resolve(opening.result);
  });
}

/** Does one thing with a store. Folders and saved drives need this kind of storage, because they are more than text. */
async function withStore(name, mode, work) {
  const shelf = await openShelf();
  try {
    return await new Promise((resolve, reject) => {
      const change = shelf.transaction(name, mode);
      const request = work(change.objectStore(name));
      change.oncomplete = () => resolve(request.result);
      change.onerror = change.onabort = () => reject(change.error);
    });
  } finally {
    shelf.close();
  }
}

/** Every value of a store by its key. */
async function entries(name) {
  const [keys, values] = await Promise.all([
    withStore(name, 'readonly', store => store.getAllKeys()),
    withStore(name, 'readonly', store => store.getAll()),
  ]);
  return keys.map((key, i) => [key, values[i]]);
}

/** The folders that were opened before, as [name, folder]. */
export const keptFolders = () => entries(FOLDERS).catch(() => []);

/** Keeps a folder and gives the name it is kept under. Two folders may have the same name. */
export async function keepFolder(folder) {
  try {
    const known = await entries(FOLDERS);
    for (const [name, other] of known) {
      if (await other.isSameEntry(folder)) {
        return name;
      }
    }
    let name = folder.name;
    for (let i = 2; known.some(([taken]) => taken === name); i++) {
      name = `${folder.name} (${i})`;
    }
    await withStore(FOLDERS, 'readwrite', store => store.put(folder, name));
    return name;
  } catch {
    return folder.name;
  }
}
export const forgetFolder = name =>
  withStore(FOLDERS, 'readwrite', store => store.delete(name)).catch(() => {});

/** Saved drives, the newest first. See drive.js for what one holds. */
export const savedDrives = async () => {
  const all = await entries(DRIVES).catch(() => []);
  return all.map(([, drive]) => drive).sort((a, b) => b.when - a.when);
};
export const keepDrive = drive =>
  withStore(DRIVES, 'readwrite', store => store.put(drive, drive.when));
export const forgetDrive = drive =>
  withStore(DRIVES, 'readwrite', store => store.delete(drive.when));

/** Every file in a folder and the folders within it, as [path, file]. */
export async function filesIn(folder, before = '') {
  const inside = [];
  for await (const [name, entry] of folder.entries()) {
    const path = `${before}${name}`;
    inside.push(
      entry.kind === 'directory'
        ? filesIn(entry, `${path}/`)
        : entry.getFile().then(file => [[path, file]]),
    );
  }
  return (await Promise.all(inside)).flat();
}
