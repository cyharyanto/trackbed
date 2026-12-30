// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Writes a whole content folder: every railway with its trains, and the index that a static site needs.

import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { keep, root, sweepOld, write, writeInto, written } from './files.mjs';
import { offerOf } from './offer.mjs';
import { pathsOf, writeRoute } from './route-files.mjs';
import { ending, timetableFaults, timetableRuns, timetableText } from './timetable.mjs';
import { train } from './trains.mjs';
import { clearanceOf, writeTurnouts } from './turnouts.mjs';

/** A static host cannot list a folder, so the content carries its own index. railways: see content/index.json. */
export function writeIndex(railways, sounds) {
  const files = [];
  (function walk(folder) {
    for (const name of readdirSync(folder).sort()) {
      const path = join(folder, name);
      if (statSync(path).isDirectory()) {
        walk(path);
      } else if (path !== join(root, 'index.json') && !/\.(md|txt)$/i.test(name)) {
        files.push(relative(root, path).replaceAll('\\', '/'));
      }
    }
  })(root);
  keep(
    join(root, 'index.json'),
    Buffer.from(JSON.stringify({ railways, files, sounds }, null, 2) + '\n'),
  );
}

function writeTimetable(line, trains, table) {
  const faults = timetableFaults(table, {
    stations: line.items.filter(({ kind }) => kind === 'platform').map(({ name }) => name),
    paths: pathsOf(line).map(({ file }) => file),
    consists: trains.map(({ id }) => id),
  });
  if (faults.length) {
    throw new Error(`${line.spec.name}, timetable ${table.name}:\n  ${faults.join('\n  ')}`);
  }
  write(
    `ROUTES/${line.spec.id}/ACTIVITIES/OPENRAILS/${table.id}${ending}`,
    null,
    timetableText(table),
  );
}

/**
 * Writes a whole content folder. Each railway is { line, about, trains, place, runs }: a finished Railway, one sentence for the
 * first screen, its trains as { id, label, name, set, speedKmh, vehicles }, and its place in the list. Runs are worked out
 * from the line: there and back, and with a passing loop also by the loops and a meeting with another train. sounds: by name, from template/sounds.
 */
export function writeContent(folder, railways, sounds = {}) {
  writeInto(folder);
  written.clear();
  railways.forEach(({ line, trains }, i) => {
    if (!line.ends[1]) {
      throw new Error(`${line.spec.name}: call finish() at the end of the line`);
    }
    line.spec.trains = trains.map(t => t.id);
    line.spec.turnoutIndex = i;
    line.spec.clearance = clearanceOf(line.spec);
  });
  writeTurnouts(railways.map(r => r.line.spec));
  for (const { line, trains, timetables = [] } of railways) {
    trains.forEach(train);
    writeRoute(line);
    timetables.forEach(table => writeTimetable(line, trains, table));
  }
  sweepOld('ROUTES', 'TRAINS', 'GLOBAL');
  writeIndex(
    [...railways]
      .sort((a, b) => (a.place ?? 99) - (b.place ?? 99))
      .map(({ line, about, trains, runs, timetables = [] }) => ({
        route: line.spec.id,
        name: line.spec.name,
        about,
        trains: trains.map(t => [t.id, t.label]),
        runs: [...(runs ?? runsOf(line)), ...timetables.flatMap(timetableRuns)],
        offer: offerOf(line, trains, timetables),
      })),
    sounds,
  );
}

/** The runs of a line: there and back, and with a passing loop also by the loops and a meeting with another train. */
function runsOf(line) {
  const loops = line.way.some(step => step.loop);
  return [
    { id: 'outbound', name: 'Main line out', path: 'outbound' },
    ...(loops ? [{ id: 'outbound-loops', name: 'Out by the loops', path: 'outbound-loops' }] : []),
    { id: 'return', name: 'Main line back', path: 'return' },
    ...(loops
      ? [{ id: 'meeting', name: 'Meet another train', path: 'outbound', activity: 'meeting' }]
      : []),
  ];
}
