// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Where railways come from: the site itself, or a folder on the person's device. Both answer the same questions, so there is one first screen.
//
//   routes          [{ file, name, about }]
//   offer(route)    { trains, paths, activities, timetables, weathers, seasons }, in the words of src/Engine/Scenery.cs
//                   seasons: whether the land looks different through the year
//   engineFiles     what the engine needs to open a drive
//   reader          reads shapes and pictures of a person's own files, or null
//   sounds          sounds of the content by name

import { Content } from '../route/content.js';
import { WEATHERS } from '../view/weather.js';

const here = new URL('..', import.meta.url).href;
const runtime = `${here}engine/_framework/dotnet.js`;
const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });
const readable = things => things.filter(({ fault }) => !fault).sort(byName);

/** The railways that come with the site. */
export class BuiltIn {
  folder = null;
  reader = null;

  constructor(index) {
    this.index = index;
    this.sounds = index.sounds ?? {};
    this.routes = index.railways.map(({ route, name, about }) => ({ file: route, name, about }));
    this.engineFiles = { runtime, content: { ...index, base: `${here}content/` } };
  }
  static async open() {
    const reply = await fetch(`${here}content/index.json`);
    if (!reply.ok) {
      throw new Error(`The list of railways could not be fetched (${reply.status})`);
    }
    return new BuiltIn(await reply.json());
  }

  async offer(route) {
    const { offer } = this.index.railways.find(railway => railway.route === route);
    return { ...offer, seasons: false };
  }
  /** Changes when the simulation of this railway changes. */
  printOf(route) {
    return this.index.railways.find(railway => railway.route === route)?.print;
  }
}

/** Files that the engine never opens, so thousands of them need not be handed over. */
const UNUSED_BY_ENGINE = /\.(ace|dds|wav|png|bmp|jpe?g|tga)$/i;

const readJson = async file => JSON.parse(await file.text());

/** Any folder that holds ROUTES, TRAINS and GLOBAL will do, however deep it is. list: [[path, file]]. */
function contentIn(list) {
  const files = new Map();
  for (const [name, file] of list) {
    const path = name.replaceAll('/', '\\');
    const at = path.search(/(^|\\)(ROUTES|TRAINS|GLOBAL|SOUND)\\/i);
    if (at >= 0) {
      files.set(path.slice(at).replace(/^\\/, ''), file);
    }
  }
  const have = pattern => [...files.keys()].some(path => pattern.test(path));
  if (!have(/^ROUTES\\[^\\]+\\[^\\]+\.trk$/i) || !have(/^TRAINS\\CONSISTS\\[^\\]+\.con$/i)) {
    throw new Error(
      'it has no route and train to drive. Choose the folder that contains ROUTES, TRAINS and GLOBAL',
    );
  }
  return files;
}

/** What a folder made with our tools says about itself. Other folders have no such file. */
async function indexIn(list) {
  const file = list.find(([path]) => /^([^/]+\/)?index\.json$/.test(path))?.[1];
  try {
    const { railways = [], sounds = {} } = file ? await readJson(file) : {};
    return { railways, sounds };
  } catch {
    return { railways: [], sounds: {} }; // some other file of that name
  }
}

/** A folder of a person's own, made for Open Rails or with our tools. */
export class OwnFolder {
  constructor(folder, files, reader) {
    Object.assign(this, { folder, files, reader });
    const opened = new Map([...files].filter(([path]) => !UNUSED_BY_ENGINE.test(path)));
    this.engineFiles = { runtime, opened };
  }

  /** folder: the name that it is kept under. sounds: those that vehicles without their own are heard with. */
  static async open(folder, list, sounds) {
    const files = contentIn(list);
    const reader = new Content();
    const library = new OwnFolder(folder, files, reader);
    try {
      const offered = await reader.open(runtime, files);
      library.routes = readable(offered.routes);
      library.trains = readable(offered.trains);
      library.unread = [...offered.routes, ...offered.trains].filter(({ fault }) => fault).length;
      library.index = await indexIn(list);
      library.sounds = { ...sounds, ...library.index.sounds };
      if (!library.routes.length || !library.trains.length) {
        throw new Error('no route or no train in it could be read');
      }
    } catch (error) {
      reader.close();
      throw error;
    }
    return library;
  }

  /** What our tools say of a route that they made, or null. Such a route has no shapes: it is drawn like the built-in ones. */
  async #sceneryOf(route) {
    const name = `ROUTES\\${route}\\trackbed-scenery.json`.toLowerCase();
    const found = [...this.files].find(([path]) => path.toLowerCase() === name);
    return found ? readJson(found[1]).catch(() => null) : null;
  }

  /** The trains that belong on a route, as far as the folder says so. Open Rails lets any train run anywhere. */
  #trainsOn(route) {
    const { railways } = this.index;
    const own = railways.find(one => one.route.toLowerCase() === route.toLowerCase())?.trains;
    const files = own?.map(([file]) => file.toLowerCase());
    return files
      ? this.trains.filter(({ file }) => files.includes(file.toLowerCase()))
      : this.trains;
  }

  async offer(route) {
    const [{ paths, activities, timetables }, scenery] = await Promise.all([
      this.reader.runs(route),
      this.#sceneryOf(route),
    ]);
    return {
      trains: this.#trainsOn(route),
      paths: readable(paths),
      activities: readable(activities),
      timetables: readable(timetables),
      weathers: scenery ? (scenery.climate?.weather ?? ['clear']) : Object.keys(WEATHERS),
      seasons: !scenery,
    };
  }
  printOf() {
    return null;
  }
  close() {
    this.reader.close();
  }
}
