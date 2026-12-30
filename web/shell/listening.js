// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Brings what the engine and the picture know to the ears: which vehicles are near, what each is doing, and from where the player hears them.

import { RouteSounds } from '../route/sounds.js';
import { FAR, OTHERS, Sound } from '../sound.js';
import { CARS } from '../sound/cars.js';
import { voicesFor } from '../voices.js';
import { RainSound } from '../weather-sound.js';

const CURVE = 0.4; // how much the wheels squeal, as if in a gentle curve
const SEATS = { cab: 'cab', rider: 'passenger' };

/** What one vehicle does now, by the names that the sounds use. */
function doingOf(state, roster, index) {
  const start = index * state.vehicleSize;
  const field = name => state.vehicles[start + state.vehicleFields.indexOf(name)];
  return {
    radius: roster[index].wheelRadius,
    travelled: field('travelled'),
    speed: field('speed'),
    exhaust: field('exhaust'),
    safety: field('safetyValve'),
    cocks: field('cylinderCocks'),
    engineSpeed: field('revs'),
    force: field('pull'),
    brake: field('brake'),
    compressor: field('compressor'),
  };
}

export class Listening {
  ownSounds = null; // those that came with a person's own route
  #rain = null;
  #voices = new Map(); // by the name of the vehicle's file

  /** recipes: the sounds of the content by name. A browser may refuse to make any sound, and then the drive is silent. */
  constructor(options, recipes) {
    Object.assign(this, { options, recipes });
    try {
      this.sound = new Sound();
    } catch {
      this.sound = null;
    }
    this.setVolume();
  }

  setVolume() {
    if (this.sound) {
      this.sound.volume = this.options.volume;
    }
  }

  /** The route has opened. reader: the files of a person's own route, if it is one. */
  begin({ route, railway, reader, weather }) {
    if (!this.sound) {
      return;
    }
    const { context, air } = this.sound;
    if (reader) {
      this.ownSounds = new RouteSounds(reader, context, air);
      this.ownSounds.start(route, railway.soundFields);
    }
    if (weather.wet === 1 && this.recipes.rain) {
      this.#rain = new RainSound(context, air, this.recipes.rain);
    }
  }

  /** What the engine says about the content's own sounds. Without a word, the page makes all sounds from here on. */
  heard(value) {
    if (value) {
      this.ownSounds?.hear(value);
    } else {
      this.ownSounds?.leave();
      this.ownSounds = null;
    }
  }

  blow(on) {
    this.sound?.blow(on);
  }
  pause(value) {
    this.sound?.pause(value);
  }

  #voiceOf(vehicle, small) {
    if (!this.#voices.has(vehicle.name)) {
      const complain = wrong =>
        console.warn(`The sound of ${vehicle.name} cannot be used: ${wrong}`);
      this.#voices.set(vehicle.name, voicesFor(vehicle, small, this.recipes, complain));
    }
    return this.#voices.get(vehicle.name);
  }

  update(state, world, roster, steam) {
    const { sound, ownSounds } = this;
    const driven = roster[world.driven];
    if (!driven || !sound) {
      return;
    }
    this.#rain?.update(world.inTunnel ? 'covered' : world.roofed ? 'inside' : 'outside');
    // Another engine to drive is another sound.
    if (sound.of !== driven.name) {
      sound.of = driven.name;
      sound.setVoices(this.#voiceOf(driven, world.small), driven.revs);
    }
    const { near, cars, others, ...place } = world.hearing(
      CARS,
      world.level === 'low' ? 1 : OTHERS,
      FAR,
    );
    const known = ({ index }) =>
      index < roster.length && (index + 1) * state.vehicleSize <= state.vehicles.length;
    // A vehicle that brings its own sounds is heard with those alone.
    const speaks = index => ownSounds?.speaks?.[index] ?? false;
    const rolls = Boolean(ownSounds?.track.length);
    const doing = index => doingOf(state, roster, index);
    ownSounds?.update(
      near.filter(known).map(one => ({ ...one, travelled: doing(one.index).travelled })),
      listenerOf(state, world, place),
    );
    sound.update(state, {
      silent: speaks(world.driven),
      ...doing(world.driven),
      inTunnel: world.inTunnel,
      curve: CURVE,
      ...place,
      cars: cars
        .filter(one => known(one) && !rolls && !speaks(one.index))
        .map(car => {
          const { travelled, speed, brake } = doing(car.index);
          return { ...car, travelled, speed, brake };
        }),
      others: others
        .filter(one => known(one) && !speaks(one.index))
        .map(other => ({
          ...other,
          ...doing(other.index),
          voice: this.#voiceOf(roster[other.index], world.small).engine,
          revs: roster[other.index].revs,
        })),
      inside: world.view === 'cab' && !steam,
      beside: world.view === 'lineside',
    });
  }
}

/** Where the listener is, for the sounds of a route: outside, in the cab, or in a carriage. */
function listenerOf(state, world, { ear, seat }) {
  const view = SEATS[world.view] ?? 'outside';
  return {
    ear,
    view,
    seat,
    inside: view !== 'outside',
    beside: world.view === 'lineside',
    time: state.time,
  };
}
