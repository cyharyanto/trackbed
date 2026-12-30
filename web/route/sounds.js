// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The sounds that a route and its trains bring along. Each vehicle names sound files. Each file is a source: it says where the listener must be, and holds streams that
// are played by sound-stream.js. Sources are opened when a vehicle comes near and closed when it is gone.

import { Place } from '../sound/place.js';
import { readRecording } from './recording.js';
import { Stream } from './sound-stream.js';

const NEAR = 16; // vehicles heard at once
const ROLLING = 8; // vehicles whose wheels are heard at once
const FAR = 2000; // metres, as in Open Rails
const THROUGH_WALLS = 0.5; // what is left inside of a sound outside, as in Open Rails
// Recordings are made as loud as a file can hold. Several at once, such as three engines and a horn, need room.
const SHARE = 0.5;
// Loudness falls with distance as in Open Rails: full up to 8 m, and a fortieth at the end of its reach.
const FULL = 8;
const LEAST = 1 / 40;

const folderOf = path => path.slice(0, path.lastIndexOf('\\'));

/** One sound file at one vehicle. */
class Source {
  constructor(context, { about, recordings }, to) {
    const { stop } = about;
    this.about = about;
    this.on = false;
    this.outside = about.start.outside;
    this.reach = Math.min(FAR, stop?.distance || FAR);
    this.out = context.createGain();
    if (this.outside && !about.everywhere) {
      this.place = new Place(context, to);
      this.out.connect(this.place.input);
    } else {
      this.out.connect(to);
    }
    this.streams = about.streams.map(
      stream => new Stream(context, stream, about.stereo, recordings, this.out),
    );
  }

  /** `vehicle`: { away, side, point, view, inside, read, travelled }, where `view` is outside, cab or passenger, as this vehicle sees the listener. */
  update(vehicle, listener) {
    const { about } = this;
    const { away, view } = vehicle;
    const near = away < Math.min(FAR, about.start.distance || FAR);
    if (!this.on) {
      this.on = about.start[view] && near;
    } else if (about.stop?.[view] || away > this.reach) {
      this.on = false;
    }
    this.place?.at(vehicle, listener.ear, listener.beside, this.#half(), 20000, 1);
    const walls = this.outside && listener.inside ? THROUGH_WALLS : 1;
    const loud = this.on ? about.volume * walls : 0;
    const read = name => (name === 'Distance' ? away * away : vehicle.read(name));
    for (const stream of this.streams) {
      stream.update(read, { loud, time: listener.time, travelled: vehicle.travelled });
    }
  }

  tell(event) {
    this.streams.forEach(stream => stream.tell(event));
  }

  leave() {
    this.streams.forEach(stream => stream.leave());
    setTimeout(() => {
      this.out.disconnect();
      this.place?.pan.disconnect();
    }, 500);
  }

  /** The distance at which half of the loudness is left, which is how a Place counts. */
  #half() {
    return ((this.reach - FULL) * LEAST) / (1 - LEAST) + FULL * LEAST;
  }
}

export class RouteSounds {
  /** `to` is where the sounds go: the air of the page's own sound, with its echo. */
  constructor(content, context, to) {
    Object.assign(this, { content, context });
    this.to = context.createGain();
    this.to.gain.value = SHARE;
    this.to.connect(to);
    this.files = new Map(); // path -> what was read, or null
    this.recordings = new Map();
    this.open = new Map(); // vehicle -> sources
    this.roster = [];
    this.values = null;
    this.events = [];
    this.track = [];
  }

  /** `route` is the name of its folder. The sounds of the track are read before the first drive. */
  async start(route, fields) {
    this.fields = new Map(fields.map((name, i) => [name, i]));
    this.folders = [`routes\\${route}\\sound`, 'sound'];
    const names = await this.content.ask('trackSounds', { folder: `routes\\${route}` });
    const [inside, outside] = await Promise.all(
      names.map(name => (name ? this.#file(`${this.folders[0]}\\${name}`) : null)),
    );
    this.track = [inside, outside].filter(Boolean);
  }

  leave() {
    for (const sources of this.open.values()) {
      sources.forEach(source => source.leave());
    }
    this.open.clear();
  }

  setRoster(roster) {
    this.leave();
    this.roster = roster;
    // A vehicle speaks for itself as soon as one of its files is known to be good. Until then the page makes a sound for it.
    this.speaks = roster.map(() => false);
    this.ready = Promise.all(
      roster.map(async ({ sounds = [] }, index) => {
        const files = await Promise.all(sounds.map(path => this.#file(path)));
        if (this.roster === roster) {
          this.speaks[index] = files.some(Boolean);
        }
      }),
    );
  }

  /** What the engine last told: a flat list of numbers, and events as [vehicle, name, ...]. */
  hear({ values, events }) {
    this.values = values;
    for (let i = 0; i < events.length; i += 2) {
      this.events.push([events[i], events[i + 1]]);
    }
  }

  /** `near`: vehicles from the nearest on, with { index, away, side, point, travelled }. `listener`: { ear, beside, inside, view, seat, time }. */
  update(near, listener) {
    const size = this.fields?.size;
    if (!this.values || this.values.length !== this.roster.length * size) {
      return;
    }
    const heard = near.filter(({ away }) => away < FAR).slice(0, NEAR);
    const kept = new Set(heard.map(({ index }) => index));
    for (const [index, sources] of this.open) {
      if (!kept.has(index)) {
        sources.forEach(source => source.leave());
        this.open.delete(index);
      }
    }
    for (const [index, event] of this.events) {
      this.open.get(index)?.forEach(source => source.tell(event));
    }
    this.events.length = 0;
    heard.forEach((vehicle, rank) => {
      const { index } = vehicle;
      if (!this.open.has(index)) {
        this.#enter(index, rank < ROLLING);
      }
      const read = name => this.values[index * size + (this.fields.get(name) ?? NaN)] || 0;
      // A listener sits in one vehicle. All others are outside for them, even those of the same train.
      const view = index === listener.seat ? listener.view : 'outside';
      for (const source of this.open.get(index)) {
        source.update({ ...vehicle, view, read }, listener);
      }
    });
  }

  async #enter(index, rolling) {
    const sources = [];
    this.open.set(index, sources);
    const files = await Promise.all(
      (this.roster[index].sounds ?? []).map(path => this.#file(path)),
    );
    if (this.open.get(index) !== sources) {
      return;
    }
    for (const file of [...files, ...(rolling ? this.track : [])].filter(Boolean)) {
      sources.push(new Source(this.context, file, this.to));
    }
  }

  /** Reads a sound file and all its recordings, once. Null when it is not there or cannot be used. */
  #file(path) {
    const key = path.toLowerCase();
    if (!this.files.has(key)) {
      this.files.set(
        key,
        this.#read(path).catch(error => {
          this.content.missing.add(`${path}: ${error.message}`);
          return null;
        }),
      );
    }
    return this.files.get(key);
  }

  async #read(path) {
    const found = await this.content.ask('sound', { path });
    if (!found) {
      return null; // many vehicles name sounds that never came with them
    }
    if (!found.about) {
      throw new Error('nothing in it could be read');
    }
    const { about } = found;
    const folders = [folderOf(found.path), ...this.folders];
    const names = about.streams.flatMap(({ triggers }) =>
      triggers.flatMap(({ files = [] }) => files),
    );
    const recordings = new Map();
    await Promise.all(
      [...new Set(names)].map(async name => {
        const recording = await this.#recording(name, folders);
        if (recording) {
          recordings.set(name, recording);
        }
      }),
    );
    return recordings.size ? { about, recordings } : null;
  }

  #recording(name, folders) {
    const key = `${name}|${folders[0]}`.toLowerCase();
    if (!this.recordings.has(key)) {
      this.recordings.set(
        key,
        this.content
          .ask('recording', { name, folders })
          .then(bytes => bytes && readRecording(this.context, bytes))
          .catch(error => {
            this.content.missing.add(`${name}: ${error.message}`);
            return null;
          }),
      );
    }
    return this.recordings.get(key);
  }
}
