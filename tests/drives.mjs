// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Drives every railway, train and run offered on the first screen from one end to the other, obeying the signals.
//
//   node tests/drives.mjs [route] [run]

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EngineSession, named, root, together } from '../tools/lib/engine.mjs';

const { railways } = JSON.parse(readFileSync(join(root, 'content', 'index.json'), 'utf8'));
const [only, onlyRun] = process.argv.slice(2);
const jobs = railways
  .filter(r => !only || r.route === only)
  .flatMap(({ route, trains, runs }) =>
    runs
      .filter(run => !onlyRun || run.id === onlyRun)
      .flatMap(run =>
        (run.activity || run.timetable ? [[null, 'its own']] : trains).map(([consist, train]) => ({
          route,
          run,
          consist,
          train,
        })),
      ),
  );

// Seconds after which a train that has not arrived counts as a fault. The coal trains need about half an hour for their 22 km.
const LONGEST = 3600;

const results = await together(
  jobs.map(({ route, run, consist, train }) => async () => {
    const session = new EngineSession();
    const faults = [];
    const label = `${route} / ${run.name} / ${train}`;
    try {
      await session.start({
        route,
        path: run.path,
        consist: consist ?? '',
        activity: run.activity,
        timetable: run.timetable,
        timetableTrain: run.timetableTrain,
      });
      const { notes, events, fields, vehicleFields } = await session.call('drive', {
        seconds: LONGEST,
        keep: 1,
        obey: true,
        stopWhen: 'stopped',
      });
      const states = notes.map(note => named(note.state, fields, vehicleFields));
      const last = states.at(-1);
      const next = await session.json('NextStation');
      const missing = await session.call('MissingFiles');
      const top = Math.max(...states.map(s => Math.abs(s.speed))) * 3.6;
      const far = last.distance;
      const reds = notes.filter(
        (n, i) =>
          states[i].signalAspect <= 1 &&
          states[i].signalAspect >= 0 &&
          Math.abs(states[i].speed) < 0.05 &&
          states[i].signalDistance < 60,
      ).length;
      const pull = Math.max(...states.map(s => s.force)) / 1000;
      const over = Math.max(...states.map(s => Math.abs(s.speed) - s.speedLimit)) * 3.6;
      if (far < 100) {
        faults.push('did not get going');
      }
      if (next) {
        const how = Math.abs(last.speed) > 0.05 ? 'still moving' : 'stopped';
        faults.push(`${how} ${next.distance.toFixed(0)} m short of ${next.station}`);
      }
      if (over > 2) {
        faults.push(`${over.toFixed(1)} km/h over the limit`);
      }
      if (pull <= 0) {
        faults.push('never pulled forwards');
      }
      if (missing) {
        faults.push(`missing files: ${missing.replaceAll('\n', ', ')}`);
      }
      if (states.some(s => s.vehicles.some(v => Object.values(v).some(n => !Number.isFinite(n))))) {
        faults.push('a number was not finite');
      }
      return {
        label,
        faults,
        line: `${far.toFixed(0)} m in ${notes.at(-1).time.toFixed(0)} s, top ${top.toFixed(1)} km/h, most pull ${pull.toFixed(1)} kN, ${reds} s at red${events.length ? `, events: ${[...new Set(events.map(e => e.text))].slice(0, 4).join(' | ')}` : ''}`,
      };
    } catch (error) {
      return { label, faults: [error.message.split('\n')[0]], line: '' };
    } finally {
      await session.close();
    }
  }),
  5,
);
for (const { label, faults, line } of results) {
  console.log(
    `${faults.length ? 'FAULT' : 'ok   '} ${label}: ${line}${faults.map(f => `\n      ${f}`).join('')}`,
  );
}
process.exit(results.some(r => r.faults.length) ? 1 : 0);
