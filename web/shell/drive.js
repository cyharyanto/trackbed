// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// One drive, from the choices of the player to the last frame. It joins the engine, the picture, the sounds and the controls.

import { Engine } from '../engine.js';
import { Stats } from '../stats.js';
import { levelBelow, saveLevel, savedLevel } from '../view/quality.js';
import { Sharpness } from '../view/sharpness.js';
import { lightAt } from '../view/sky.js';
import { weatherOf } from '../view/weather.js';
import { World } from '../view/world.js';
import { Controls } from './controls.js';
import { FaultList } from './fault-list.js';
import { Awake } from './handheld.js';
import { Listening } from './listening.js';
import { $, toast } from './page.js';
import { showFailure, showProgress } from './progress.js';
import { Readings } from './readings.js';
import { watchDrive } from './thrown-away.js';
import { Viewpoint } from './viewpoint.js';

const SWITCH_WORDS = {
  moved: 'The switch is moving.',
  none: 'There is no switch to move there.',
};
const SWITCH_REFUSED = 'The signaller has set this road for you. The switch cannot be moved.';
const LONGEST_FRAME = 0.1; // seconds: after a pause the picture does not leap
const FRAMES_PER_READING = 6;

export class Drive {
  open = false;
  paused = false;
  roster = [];
  faults = new FaultList();
  #seen = {}; // the last report of each kind. The picture is built once, and shows them when it is ready
  #rate = { shown: 0, drawn: 0, since: 0 };
  #sharpness = new Sharpness();
  #awake = new Awake(() => this.open && !this.paused);
  #frames = 0;
  #last = null;

  /**
   * library: where the railway comes from, see libraries.js. session: the choices, as the engine takes them, with `level` and `light` for the picture.
   * saved: a drive to go on with. repeat: { commands, steps } to replay.
   */
  constructor({ library, session, options, saved = null, repeat = null }) {
    Object.assign(this, { library, session, options, saved });
    $('welcome').hidden = true;
    $('loading').hidden = false;
    library.reader?.begin(session, this.faults);
    this.engine = new Engine();
    this.listening = new Listening(options, library.sounds);
    this.stats = new Stats($('stats'), this.engine, options);
    this.controls = new Controls(this.engine, {
      resumed: Boolean(saved),
      replaying: Boolean(repeat),
      horn: on => this.listening.blow(on),
    });
    this.#listenToEngine();
    options.whenChanged(() => this.listening.setVolume());
    document.addEventListener('visibilitychange', () => this.#rest(document.hidden));
    this.engine.start({ ...library.engineFiles, session, saved, repeat });
  }

  #listenToEngine() {
    const on = (kind, job) => this.engine.addEventListener(kind, ({ value }) => job(value));
    on('progress', value =>
      showProgress(
        value.opening ? 'Setting out the railway' : 'Fetching the engine',
        value.total ? value.loaded / value.total : 0,
      ),
    );
    on('failed', message => this.#fail(message));
    on('fault', ({ part, text }) => this.faults.add(`${part}: ${text}`));
    on('ready', railway => this.#build(railway));
    on('roster', value => this.#meet(value));
    on('switches', value => this.#show('switches', value));
    on('signals', value => this.#show('signals', value));
    on('instruments', values => {
      if (this.world?.cab) {
        this.world.cab.values = values;
      }
    });
    on('station', next => {
      this.#seen.station = next;
      if (this.readings) {
        this.readings.station = next;
      }
    });
    on('events', events => events.forEach(event => this.#tell(event)));
    on('sounds', value => this.listening.heard(value));
    on('command', command => this.controls.replayed(command));
    on('replayed', () => {
      this.controls.replaying = false;
      toast('The replay has ended. The train is yours.', 5);
    });
  }

  #tell({ kind, text }) {
    if (kind === 'message') {
      toast(text);
    }
    if (kind === 'switch') {
      toast(SWITCH_WORDS[text] ?? SWITCH_REFUSED);
    }
  }

  #meet(roster) {
    this.roster = roster;
    this.stats.setRoster(roster);
    this.listening.ownSounds?.setRoster(roster);
    this.controls.fit(roster);
    this.#show('roster', roster);
  }

  /** Hands a report to the picture and to the track plan, as far as they are there. */
  #show(kind, value) {
    this.#seen[kind] = value;
    const { world, stats } = this;
    if (stats.plan) {
      stats.plan.aspects = this.#seen.signals ?? [];
      stats.plan.roads = this.#seen.switches ?? [];
    }
    if (kind === 'roster' && world?.trains) {
      world.setRoster(value);
    }
    if (kind === 'switches' && world?.line) {
      world.line.setSwitches(value);
    }
    if (kind === 'signals' && world?.line) {
      world.line.show(value);
    }
  }

  async #build(railway) {
    const { session, stats } = this;
    this.railway = railway;
    stats.setRailway(railway);
    const { reader } = this.library;
    const conditions = {
      time: session.light ?? lightAt(session.time),
      weather: weatherOf(session.weather),
    };
    this.listening.begin({ route: session.route, railway, reader, weather: conditions.weather });
    try {
      const level = session.level ?? savedLevel();
      watchDrive(level);
      this.world = new World($('view'), level, this.faults);
      $('view').addEventListener('webglcontextlost', () => this.#loseThePicture());
      this.view = new Viewpoint(this.world);
      // A railway made with our tools has a description of its scenery in the place of shapes.
      if (reader && !railway.scenery) {
        await this.world.buildRoute(railway, conditions, reader, (done, total) =>
          showProgress('Reading the route', done / total),
        );
      } else {
        await this.world.build(railway, conditions, (done, total) =>
          showProgress('Setting out the railway', done / total),
        );
      }
    } catch (error) {
      console.error(error);
      return this.#fail(error.message ?? String(error));
    }
    this.readings = new Readings(this.options, this.world.small);
    this.readings.station = this.#seen.station;
    for (const kind of ['switches', 'signals', 'roster']) {
      if (this.#seen[kind]) {
        this.#show(kind, this.#seen[kind]);
      }
    }
    if (this.world.content) {
      reader.clock = () => this.engine.sample()?.time ?? 0;
      await this.world.openCab($('cab'), this.#seen.roster ?? [], railway.instruments);
    }
    await this.faults.without('picture', () => this.world.warm());
    $('railwayName').textContent = railway.name;
    document.title = `${railway.name} - Trackbed`;
    requestAnimationFrame(() => this.#open());
  }

  /** The browser takes the graphics away from a page that asks for too much. The next drive begins one level lower. */
  #loseThePicture() {
    const lower = levelBelow(this.world.level);
    if (lower) {
      saveLevel(lower);
    }
    this.engine.stop();
    this.#fail(
      lower
        ? `the graphics of this device gave up. The picture is set to ${lower} now. Try again.`
        : 'the graphics of this device gave up. Close other pages and programs, and try again.',
    );
  }

  #fail(message) {
    showFailure(message, this.open);
  }

  #open() {
    const state = this.engine.sample();
    if (!state) {
      return setTimeout(() => this.#open(), 50);
    }
    let isReady = true;
    this.faults.during('land', () => {
      isReady = this.world.prepare(state);
    });
    if (!isReady) {
      return setTimeout(() => this.#open(), 10);
    }
    this.open = true;
    this.began = state.time;
    if (this.saved) {
      this.controls.takeFrom(state);
    }
    this.faults.during('picture', () => this.world.render(state, 0));
    $('loading').hidden = true;
    $('drive').hidden = false;
    this.engine.pause(document.hidden);
    toast(this.#firstWords(), 7);
    this.faults.opened();
    this.#awake.update();
    requestAnimationFrame(now => this.#frame(now));
  }

  #firstWords() {
    if (this.controls.replaying) {
      return 'This is a replay. Look around: the controls are yours when it ends.';
    }
    if (this.saved) {
      return 'The drive goes on where you saved it.';
    }
    return matchMedia('(pointer: coarse)').matches
      ? 'Slide the brake down to release, then slide power up.'
      : 'Release the brake, then open the throttle. Press ? for keys.';
  }

  #frame(now) {
    requestAnimationFrame(next => this.#frame(next));
    const state = this.engine.sample();
    if (!state || document.hidden) {
      return;
    }
    const { world, faults } = this;
    const passed = this.paused ? 0 : Math.min(LONGEST_FRAME, (now - (this.#last ?? now)) / 1000);
    faults.during('picture', () => world.render(state, passed));
    faults.during('sound', () =>
      this.listening.update(state, world, this.roster, this.controls.steam),
    );
    if (this.#frames++ % FRAMES_PER_READING === 0) {
      this.controls.followBrake(state);
      this.readings.show(state);
      this.stats.update(state, { rate: this.#rate.shown, triangles: world.triangles });
    }
    this.#countFrame(now);
    if (this.#last !== null && this.#sharpness.after(now - this.#last)) {
      world.sharpen(this.#sharpness.share);
    }
    this.#last = now;
  }

  #countFrame(now) {
    const rate = this.#rate;
    if (now - rate.since > 1000) {
      rate.shown = Math.round((rate.drawn * 1000) / (now - rate.since));
      rate.drawn = 0;
      rate.since = now;
    }
    rate.drawn++;
  }

  pause(value) {
    this.paused = value;
    this.engine.pause(value);
    this.listening.pause(value);
    $('pause').textContent = value ? 'Resume' : 'Pause';
    this.#awake.update();
    if (value) {
      toast('Paused', 2);
    }
  }

  /** A page that nobody sees holds the train, unless the player has already paused it. */
  #rest(hidden) {
    if (this.open && !this.paused) {
      this.engine.pause(hidden);
      this.listening.pause(hidden);
    }
  }
}
