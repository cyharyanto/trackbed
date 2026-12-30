// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The first screen: one form for the built-in railways and for a person's own folders, with the choices that the menu of Open Rails gives.

import { LEVELS, saveLevel, savedLevel } from '../view/quality.js';
import { TIMES, lightAt } from '../view/sky.js';
import { WEATHERS, weatherOf } from '../view/weather.js';
import { $, fillChoices, make, tell } from './page.js';
import { OwnFolder } from './libraries.js';
import { answers, filesIn, forgetFolder, keepFolder, keptFolders } from './remember.js';

const FREELY = ''; // the run without an activity or timetable
const DIFFICULTIES = ['Easy', 'Medium', 'Hard'];
const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
const ASKED = ['route', 'activity', 'engine', 'train', 'start', 'path', 'time', 'season'];
const FOLDER = 'folder:'; // stands before the name of a folder among the railways
const known = (list, wish) => list.some(([value]) => value === wish);
/** What the name of a path says beyond its two ends: "A to B, by the loops" is "by the loops". */
const beyondEnds = ({ name, start, end }) =>
  name.replace(`${start} to ${end}`, '').replace(/^\W+/, '');
const capital = word => word[0].toUpperCase() + word.slice(1);

export class FirstScreen {
  library = null;
  #builtIn;
  #folders = new Map(); // name -> the folder of the browser, or the OwnFolder of this visit
  #offer = null;
  #runs = new Map(); // by the value in the list of runs
  #last = answers.read();
  #turn = 0; // counts openings, so that a slow one cannot replace a later one

  /** `drive` is called with { library, session }. */
  constructor(builtIn, drive) {
    this.#builtIn = builtIn;
    this.drive = drive;
  }

  async open() {
    $('route').onchange = () => this.#chooseRoute();
    $('activity').onchange = () => this.#chooseRun();
    $('engine').onchange = () => this.#listTrains();
    $('start').onchange = () => this.#listPaths();
    $('time').oninput = () => this.#showLight();
    for (const id of ['train', 'path', 'season']) {
      $(id).onchange = () => this.#describe();
    }
    $('choose').onsubmit = event => {
      event.preventDefault();
      this.#go();
    };
    fillChoices(
      $('times'),
      Object.entries(TIMES).map(([time, { name }]) => [time, name]),
      null,
      time => {
        $('time').value = TIMES[time].clock;
        this.#describe();
      },
    );
    $('time').value = this.#last.time ?? TIMES.dawn.clock;
    $('season').value = this.#last.season ?? '1';
    this.#showLight();
    fillChoices(
      $('levels'),
      Object.keys(LEVELS).map(level => [level, capital(level)]),
      savedLevel(),
      saveLevel,
    );
    this.#offerFolders();
    for (const [name, folder] of await keptFolders()) {
      this.#folders.set(name, folder);
    }
    await this.#beginWith(this.#last.railway);
  }

  /** Opens what was driven last, when that is possible without a question from the browser. */
  async #beginWith(wish = '') {
    const name = wish.startsWith(FOLDER) && wish.slice(FOLDER.length);
    const folder = name && this.#folders.get(name);
    if (folder && (await folder.queryPermission?.({ mode: 'read' })) !== 'prompt') {
      if (await this.openKept(name)) {
        return;
      }
    }
    const { routes } = this.#builtIn;
    const first = routes.find(({ file }) => file === wish) ?? routes[0];
    await this.#useBuiltIn(first.file);
  }

  // --- railways and folders ---
  #listRailways(chosen) {
    const railways = this.#builtIn.routes.map(({ file, name, about }) => [file, name, about]);
    const folders = [...this.#folders.keys()].map(name => [
      FOLDER + name,
      name,
      'Your own folder, on this device',
    ]);
    fillChoices($('railways'), [...railways, ...folders], chosen, value =>
      value.startsWith(FOLDER)
        ? this.openKept(value.slice(FOLDER.length))
        : this.#useBuiltIn(value),
    );
  }

  async #useBuiltIn(route) {
    this.#turn++;
    this.#listRailways(route);
    tell($('chooseNote'), '');
    await this.#use(this.#builtIn, route);
  }

  /** Shows what a library offers. route: the one to begin with. */
  async #use(library, route) {
    if (this.library !== library) {
      this.library?.close?.();
      this.library = library;
    }
    const { folder, routes } = library;
    this.#fill(
      'route',
      routes.map(({ file, name }) => [file, name]),
      route,
    );
    $('routeBox').hidden = $('forget').hidden = !folder;
    await this.#chooseRoute();
    $('choose').dataset.from = folder ? 'folder' : 'site';
    $('choose').hidden = false;
  }

  #offerFolders() {
    if (!('webkitdirectory' in $('folder'))) {
      $('own').hidden = true;
      return;
    }
    // Some browsers can keep a folder for the next visit. The others can only be given its files, and forget them.
    $('folder').onchange = () => {
      const files = [...$('folder').files];
      const name = files[0]?.webkitRelativePath.split('/')[0];
      if (name) {
        this.openFolder(
          files.map(file => [file.webkitRelativePath, file]),
          name,
        );
      }
    };
    $('forget').onclick = () => this.#forget();
    if (globalThis.showDirectoryPicker) {
      $('pickFolder').hidden = false;
      $('folderLabel').hidden = true;
      $('pickFolder').onclick = () => this.#pickFolder();
    }
  }

  async #pickFolder() {
    try {
      const folder = await showDirectoryPicker({ id: 'trackbed' });
      const name = await keepFolder(folder);
      this.#folders.set(name, folder);
      await this.openKept(name);
    } catch (error) {
      if (error.name !== 'AbortError') {
        // The browser does not hand out this folder. Its files can still be chosen in the older way.
        $('folderLabel').hidden = false;
        tell($('chooseNote'), `The browser did not open that folder: ${error.message}`);
      }
    }
  }

  async #forget() {
    const { folder } = this.library;
    this.#folders.delete(folder);
    await forgetFolder(folder);
    await this.#useBuiltIn(this.#builtIn.routes[0].file);
  }

  /** Opens a folder that the browser keeps, and says whether that worked. The browser may ask the person first. */
  async openKept(name) {
    if (this.library?.folder === name) {
      return true;
    }
    const folder = this.#folders.get(name);
    if (!folder) {
      tell($('chooseNote'), `The folder ${name} is not open. Choose it first.`);
      return false;
    }
    tell($('chooseNote'), `Opening ${name}.`);
    try {
      if ((await folder.requestPermission?.({ mode: 'read' })) === 'denied') {
        throw new Error('the browser was not allowed to read it');
      }
      const list = folder.entries ? await filesIn(folder) : folder.list;
      return await this.openFolder(list, name);
    } catch (error) {
      this.#refuse(name, error);
      return false;
    }
  }

  #refuse(name, { message }) {
    tell($('chooseNote'), `${name} could not be opened: ${message}.`);
    this.#listRailways(this.library?.folder ? FOLDER + this.library.folder : $('route').value);
  }

  /** list: every file as [path, file]. */
  async openFolder(list, name = 'My folder') {
    const turn = ++this.#turn;
    if (!this.#folders.has(name)) {
      this.#folders.set(name, { list });
    }
    this.#listRailways(FOLDER + name);
    delete $('choose').dataset.from;
    tell($('chooseNote'), 'Reading the names of the routes and trains.');
    let library;
    try {
      library = await OwnFolder.open(name, list, this.#builtIn.sounds);
    } catch (error) {
      this.#refuse(name, error);
      return false;
    }
    if (turn !== this.#turn) {
      library.close();
      return false;
    }
    const { unread } = library;
    tell($('chooseNote'), unread ? `${unread} files could not be read and are left out.` : '');
    await this.#use(library);
    return true;
  }

  // --- the questions ---
  /** Fills a list, and keeps the answer already given, or that of the last drive, when it is still offered. */
  #fill(id, items, wish = $(id).value || this.#last[id]) {
    delete this.#last[id];
    $(id).replaceChildren(...items.map(([value, text]) => new Option(text, value)));
    if (known(items, wish)) {
      $(id).value = wish;
    }
  }

  async #chooseRoute() {
    const { library } = this;
    const route = $('route').value;
    const offer = await library.offer(route);
    if (library !== this.library || route !== $('route').value) {
      return;
    }
    this.#offer = offer;
    $('seasonBox').hidden = !offer.seasons;
    this.#listRuns();
    this.#listEngines();
    const starts = [...new Set(offer.paths.map(({ start }) => start))].sort();
    this.#fill(
      'start',
      starts.map(start => [start, start || 'Unnamed place']),
    );
    this.#listPaths();
    this.#listWeather();
    this.#chooseRun();
  }

  #listRuns() {
    const { activities, timetables } = this.#offer;
    const groups = [
      ['Activities', activities.map(activity => [activity.file, activity.name, { activity }])],
      ...timetables.map(timetable => [
        `Timetable: ${timetable.name}`,
        timetable.trains.map((train, i) => [
          `${timetable.file}|${i}`,
          `${train.time} ${train.name}`,
          { timetable, train },
        ]),
      ]),
    ].filter(([, runs]) => runs.length);
    const all = groups.flatMap(([, runs]) => runs);
    this.#runs = new Map(all.map(([value, , run]) => [value, run]));
    this.#fill('activity', [[FREELY, 'Drive freely'], ...all]);
    // The same options again, now under a heading for each kind.
    const options = [...$('activity').options];
    for (const [label, runs] of groups) {
      const group = make('optgroup', '', { label });
      group.append(...options.filter(({ value }) => known(runs, value)));
      $('activity').append(group);
    }
  }

  #listEngines() {
    const { trains } = this.#offer;
    const engines = [...new Set(trains.map(({ engine }) => engine))].sort((a, b) =>
      a.localeCompare(b),
    );
    this.#fill('engine', [['', 'Any locomotive'], ...engines.map(engine => [engine, engine])]);
    // With a single locomotive, or one train for each, the choice of a train says it all.
    $('engineBox').hidden =
      engines.length === 1 || (engines.length === trains.length && trains.length < 10);
    if ($('engineBox').hidden) {
      $('engine').value = '';
    }
    this.#listTrains();
  }

  #listTrains() {
    const engine = $('engine').value;
    this.#fill(
      'train',
      this.#offer.trains
        .filter(train => !engine || train.engine === engine)
        .map(train => [train.file, train.name]),
    );
    this.#describe();
  }

  #listPaths() {
    const from = this.#offer.paths.filter(({ start }) => start === $('start').value);
    const isTwice = end => from.filter(path => path.end === end).length > 1;
    this.#fill(
      'path',
      from.map(path => {
        const more = isTwice(path.end) && beyondEnds(path);
        return [path.file, `${path.end || 'Unnamed place'}${more ? ` (${more})` : ''}`];
      }),
    );
    this.#describe();
  }

  #listWeather() {
    const items = this.#offer.weathers.map(kind => [kind, WEATHERS[kind].name]);
    const wish = this.weather ?? this.#last.weather;
    this.weather = known(items, wish) ? wish : items[0][0];
    fillChoices($('weathers'), items, this.weather, kind => {
      this.weather = kind;
    });
  }

  get #run() {
    return this.#runs.get($('activity').value) ?? {};
  }

  /** An activity brings everything with it, and a timetable all but the season and the weather. */
  #chooseRun() {
    const { activity, timetable } = this.#run;
    $('freely').hidden = Boolean(activity || timetable);
    $('conditions').hidden = Boolean(activity);
    this.#describe();
  }

  #showLight() {
    const now = $('time').value && lightAt($('time').value);
    for (const input of $('times').querySelectorAll('input')) {
      input.checked = input.value === now;
    }
    this.#describe();
  }

  // --- what was chosen ---
  /** The facts about the choice, as [heading, text]. */
  #facts() {
    const { activity, timetable, train: service } = this.#run;
    const route = this.library.routes.find(({ file }) => file === $('route').value);
    const about = this.library.folder ? [[route.name, route.about]] : [];
    if (activity) {
      const when = `${SEASONS[activity.season] ?? ''}, ${weatherOf(activity.weather).name.toLowerCase()}`;
      return [
        ...about,
        [activity.name, activity.about],
        ['Briefing', activity.briefing],
        ['Starts', `${activity.time}, for ${activity.lasts}. ${when}.`],
        ['Difficulty', DIFFICULTIES[activity.difficulty]],
      ];
    }
    if (timetable) {
      return [
        ...about,
        [timetable.name, timetable.about],
        ['Your train', `${service.name}, leaving at ${service.time}`],
        ['Briefing', service.briefing],
      ];
    }
    const { trains, paths } = this.#offer;
    const train = trains.find(({ file }) => file === $('train').value);
    const path = paths.find(({ file }) => file === $('path').value);
    return [
      ...about,
      [train?.engine, train?.about],
      ['Length', train && `${train.vehicles} vehicles`],
      [
        path?.name,
        path && beyondEnds(path) && `From ${path.start || 'the start'} to ${path.end || 'the end'}`,
      ],
    ];
  }

  #describe() {
    if (!this.#offer) {
      return;
    }
    $('chosen').replaceChildren(
      ...this.#facts()
        .filter(([, text]) => text)
        .flatMap(([title, text]) => [make('h3', title), make('p', text)]),
    );
    const { activity, timetable } = this.#run;
    $('choose').querySelector('.go').disabled =
      !activity && !timetable && !($('train').value && $('path').value);
  }

  /** The choices as the engine takes them, see src/Engine/SessionOptions.cs. */
  #session() {
    const { activity, timetable, train } = this.#run;
    const route = $('route').value;
    if (activity) {
      const { file, time, season, weather } = activity;
      return { route, path: '', consist: '', activity: file, time, season, weather };
    }
    const conditions = {
      season: this.#offer.seasons ? Number($('season').value) : undefined,
      weather: WEATHERS[this.weather].number,
    };
    if (timetable) {
      return {
        route,
        path: train.path,
        consist: train.consist,
        timetable: timetable.file,
        timetableTrain: `${timetable.name}:${train.name}`,
        time: train.time,
        ...conditions,
      };
    }
    return {
      route,
      path: $('path').value,
      consist: $('train').value,
      time: $('time').value || TIMES.dawn.clock,
      ...conditions,
    };
  }

  #go() {
    const { folder } = this.library;
    answers.change({
      railway: folder ? FOLDER + folder : $('route').value,
      weather: this.weather,
      ...Object.fromEntries(ASKED.map(id => [id, $(id).value])),
    });
    this.drive({ library: this.library, session: this.#session() });
  }

  /** The library that a saved drive belongs to, or null with the reason on the screen. folder: the name of a person's folder, or null. */
  async libraryFor(folder) {
    if (!folder) {
      return this.#builtIn;
    }
    return (await this.openKept(folder)) ? this.library : null;
  }
}
