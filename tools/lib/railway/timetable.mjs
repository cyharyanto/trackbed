// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Writes a timetable in the form that Open Rails reads: a table with a column for each train and a row for each station. The manual of
// Open Rails describes it in the chapter about timetable mode.

const CELL = ';'; // the first character of the file says what stands between two cells
export const ending = '.timetable_or';

/** table: { id, name, about, trains }, as in template/railways. A train has { name, briefing, train, path, start, stops }, and stops gives times by station. */
export function timetableText({ name, about = '', trains }) {
  const stations = [...new Set(trains.flatMap(({ stops = {} }) => Object.keys(stops)))];
  const row = (first, second, valueOf) => [first, second, ...trains.map(valueOf)];
  return [
    row('', '#comment', train => train.name),
    row('#comment', name, () => ''),
    row('#path', '', ({ path }) => path),
    row('#consist', '', ({ train }) => train),
    row('#start', '', ({ start }) => start),
    ...stations.map(station => row(station, '', ({ stops = {} }) => stops[station] ?? '')),
    row('#briefing', about, ({ briefing = '' }) => briefing),
  ]
    .map(cells => cells.join(CELL))
    .join('\r\n');
}

/** What is wrong with a timetable, before anything is written. */
export function timetableFaults({ name, about = '', trains = [] }, { stations, paths, consists }) {
  const plain = [name, about, ...trains.flatMap(train => [train.name, train.briefing ?? ''])];
  const faults = plain
    .filter(text => text?.includes(CELL))
    .map(text => `"${text}" must not contain "${CELL}"`);
  for (const { name: train, train: consist, path, stops = {} } of trains) {
    if (!consists.includes(consist)) {
      faults.push(`${train} uses the train ${consist}, which this railway does not have`);
    }
    if (!paths.includes(path)) {
      faults.push(`${train} takes the path ${path}. There are ${paths.join(', ')}`);
    }
    for (const station of Object.keys(stops)) {
      if (!stations.includes(station)) {
        faults.push(`${train} stops at ${station}, which is not a station`);
      }
    }
  }
  return faults;
}

/** The trains of a timetable as runs in content/index.json. */
export const timetableRuns = ({ id, name, trains }) =>
  trains.map(({ name: train, path }, i) => ({
    id: `${id}-${i + 1}`,
    name: `${name}: ${train}`,
    path,
    timetable: `${id}${ending}`,
    timetableTrain: `${name}:${train}`,
  }));
