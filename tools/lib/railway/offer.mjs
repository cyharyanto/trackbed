// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// What the first screen can offer on a railway, in the words that the engine uses for a person's own folder: see Offered() and Runs() in
// src/Engine/Scenery.cs. It is written into the index, so that the page need not start the engine to ask. tests/offers.mjs compares the two.

import { meetingOf } from './meeting.mjs';
import { pathsOf } from './route-files.mjs';
import { ending } from './timetable.mjs';

const USUAL_WEATHER = ['clear'];

const trainOffer = ({ id, name, vehicles }) => ({
  file: id,
  name,
  engine: vehicles.find(({ power }) => power).name,
  about: '',
  vehicles: vehicles.length,
});

const timetableOffer = ({ id, name, about, trains }) => ({
  file: `${id}${ending}`,
  name,
  about,
  trains: trains.map(({ name, train, path, start, briefing }) => ({
    name,
    consist: train,
    path,
    time: start,
    briefing,
  })),
});

/** weathers: the kinds that the climate allows. */
export function offerOf(line, trains, timetables) {
  const loops = line.way.some(step => step.loop);
  return {
    trains: trains.map(trainOffer),
    paths: pathsOf(line)
      .filter(path => loops || !path.loops)
      .map(({ file, name, start, end }) => ({ file, name, start, end })),
    activities: loops ? [meetingOf(line)] : [],
    timetables: timetables.map(timetableOffer),
    weathers: line.spec.climate.weather ?? USUAL_WEATHER,
  };
}
