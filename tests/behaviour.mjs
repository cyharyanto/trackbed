// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// What a driver expects of a railway: a thrown switch leads into the siding, signals that hold the road refuse a throw,
// a train stops at red, two trains pass each other, and smoke follows the engine's work.
//
//   node tests/behaviour.mjs [words in a test's name]

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EngineSession, named, root, together } from '../tools/lib/engine.mjs';
import { THREE } from '../tools/lib/scene.mjs';

const { Smoke } = await import('../web/view/smoke.js');
const expected = JSON.parse(readFileSync(join(root, 'template', 'expected.json'), 'utf8'));
const wanted = process.argv[2] ?? '';
const tests = [];
const railways = [
  { route: 'PossumPark', steam: 'ride-on-steam', diesel: 'ride-on-train', speed: 1.2 },
  { route: 'WattleCreek', steam: 'branch-steam', diesel: 'branch-train', speed: 5 },
];
const test = (name, options, run) => {
  if (name.includes(wanted)) {
    tests.push([name, options, run]);
  }
};
const need = (true_, text) => {
  if (!true_) {
    throw new Error(text);
  }
};
const drive = async (session, options) => {
  const { notes, events, fields, vehicleFields } = await session.call('drive', {
    keep: 1,
    ...options,
  });
  return {
    events,
    notes: notes.map(n => ({
      ...named(n.state, fields, vehicleFields),
      clock: n.time,
      switches: n.switches,
    })),
  };
};

/** How far a place is from a track part, and how far along it. */
function onPart(points, { x, z }) {
  let best = Infinity;
  let at = 0;
  let s = 0;
  for (let i = 3; i < points.length; i += 3) {
    const ax = points[i - 3];
    const az = points[i - 1];
    const dx = points[i] - ax;
    const dz = points[i + 2] - az;
    const long = Math.hypot(dx, dz);
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (long * long || 1)));
    const d = Math.hypot(ax + dx * t - x, az + dz * t - z);
    if (d < best) {
      best = d;
      at = s + long * t;
    }
    s += long;
  }
  return { away: best, along: at, length: s };
}

// A long train on a slope must not roll away while the air leaves its brake pipe.
for (const [route, consist] of [
  ['Gilas', 'coal-loaded'],
  ['WattleCreek', 'branch-train'],
  ['PossumPark', 'ride-on-steam'],
]) {
  test(
    `${route}: the brakes hold the whole train when a drive starts`,
    { route, path: 'outbound', consist },
    async session => {
      const { notes } = await drive(session, { seconds: 1 });
      const { vehicles } = await session.json('Details');
      const loose = vehicles.findIndex(vehicle => vehicle.cylinder < 50000);
      need(loose < 0, `vehicle ${loose + 1} of ${vehicles.length} has no pressure in its brakes`);
      const { notes: later } = await drive(session, { seconds: 30 });
      const moved = Math.abs(later.at(-1).distance - notes[0].distance);
      need(moved < 0.5, `the train rolled ${moved.toFixed(1)} m`);
      return `all ${vehicles.length} vehicles held, moved ${moved.toFixed(2)} m`;
    },
  );
}

// What the European rules ask of an air brake: 3.8 bar in the cylinders after a drop of 1.5 bar in the pipe, and times to fill and to empty them.
// https://www.legislation.gov.uk/eudn/2006/861/annex/annex/I/2006-07-28. The times leave room for the air to travel along the train.
const BAR = 100000;
const FULL_CYLINDER = 3.8;
for (const { route, train: consist, fill, empty } of expected.brakes) {
  test(
    `${route}: the brake lever gives a first step, full service and an emergency`,
    { route, path: 'outbound', consist },
    async session => {
      const move = async (lever, seconds) => {
        await drive(session, { seconds, commands: [[0, 'trainBrake', lever]] });
        const { vehicles } = await session.json('Details');
        return {
          pipe: Math.max(...vehicles.map(vehicle => vehicle.pipe)) / BAR,
          cylinder: Math.min(...vehicles.map(vehicle => vehicle.cylinder)) / BAR,
          most: Math.max(...vehicles.map(vehicle => vehicle.cylinder)) / BAR,
        };
      };
      const near = (value, wanted, what) =>
        need(Math.abs(value - wanted) < 0.15, `${what} is ${value.toFixed(2)} bar, not ${wanted}`);
      // The time until every vehicle has passed a pressure in its cylinder.
      const timeUntil = async (lever, done) => {
        for (let time = 1; time <= 90; time++) {
          if (done(await move(lever, 1))) {
            return time;
          }
        }
        return Infinity;
      };
      const within = (time, [least, most], what) =>
        need(time >= least && time <= most, `${what} takes ${time} s, not ${least} to ${most}`);

      await move(0, 120);
      const first = await move(5, 30);
      near(first.pipe, 4.5, 'the pipe at the first step');
      near(first.cylinder, 1.25, 'the cylinder at the first step');
      await move(0, 120);
      const filled = await timeUntil(100, now => now.cylinder > FULL_CYLINDER * 0.95);
      within(filled, fill, 'full service');
      const full = await move(100, 20);
      near(full.pipe, 3.5, 'the pipe in full service');
      near(full.cylinder, FULL_CYLINDER, 'the cylinder in full service');
      const emergency = await move(110, 40);
      near(emergency.pipe, 0, 'the pipe in an emergency');
      near(emergency.most, FULL_CYLINDER, 'the cylinder in an emergency');
      need((await session.state()).trainBrake > 100, 'the engine does not report an emergency');
      const back = await move(100, 90);
      near(back.pipe, 3.5, 'the pipe back in full service');
      const emptied = await timeUntil(0, now => now.most < 0.4);
      within(emptied, empty, 'the release');
      return `full service in ${filled} s, released in ${emptied} s`;
    },
  );
}

// Each notch of the power lever has the engine speed and the power that its file in template/vehicles/ takes from a measured engine.
for (const { route, train: consist, vehicle, seconds } of expected.notches) {
  test(
    `${route}: every notch has its engine speed and its power`,
    { route, path: 'outbound', consist },
    async session => {
      const file = join(root, 'template', 'vehicles', `${vehicle}.json`);
      const { notches, power } = JSON.parse(readFileSync(file, 'utf8'));
      const settle = async (notch, seconds) => {
        const commands = [
          [0, 'trainBrake', 0],
          [0, 'throttle', (notch / 8) * 100],
        ];
        await drive(session, { seconds, commands });
        return session.state();
      };
      const driven = (await session.json('Roster')).find(one => one.driven);
      need(driven.notches?.length === 9, 'the lever has no eight notches');
      await settle(8, 32);
      const heard = [];
      for (let notch = 8; notch >= 1; notch--) {
        const state = await settle(notch, seconds);
        const wanted = notches.rpm[notch - 1];
        need(
          Math.abs(state.engineSpeed - wanted) < 5,
          `notch ${notch} turns the engine ${state.engineSpeed.toFixed(0)} times a minute, not ${wanted}`,
        );
        const share = (state.force * state.speed) / (power * 1000);
        const published = notches.power[notch - 1];
        need(
          Math.abs(share - published) < 0.03,
          `notch ${notch} gives ${share.toFixed(3)} of the power, not ${published}`,
        );
        heard.push(`${notch}: ${state.engineSpeed.toFixed(0)}, ${Math.round(share * 100)} %`);
      }
      return heard.join('; ');
    },
  );
}

for (const { route, diesel, steam, speed } of railways) {
  test(
    `${route}: a thrown switch leads into the siding`,
    { route, path: 'outbound', consist: diesel },
    async session => {
      const railway = await session.json('Railway');
      await drive(session, { seconds: 1 });
      const before = await session.call('Switches');
      const done = await session.call('Command', 'switchAhead', 0);
      const after = await session.call('Switches');
      const moved = [...after].findIndex((v, i) => v !== before[i]);
      need(done && moved >= 0, 'the switch did not move');
      const parts = await Promise.all(
        railway.switches[moved].branches.map(b => session.call('TrackPart', b.part)),
      );
      const said = await session.json('Events');
      need(
        said.some(e => e.kind === 'switch' && e.text === 'moved'),
        `the driver was told ${JSON.stringify(said)}`,
      );
      // Drive slowly until the whole engine is well inside one of the two roads.
      let place;
      let roads;
      for (let i = 0; i < 120; i++) {
        const { notes } = await drive(session, { seconds: 2 });
        const state = notes.at(-1);
        const v = state.vehicles[0];
        roads = parts.map(p => onPart(p, v));
        place = roads.map(r => r.away);
        await session.call('Command', 'trainBrake', state.speed > speed * 1.3 ? 30 : 0);
        await session.call('Command', 'throttle', state.speed < speed ? 35 : 0);
        if (
          Math.abs(place[0] - place[1]) > (route === 'PossumPark' ? 0.6 : 2) &&
          Math.min(...roads.map(r => r.along)) > 1
        ) {
          break;
        }
      }
      const line = place.indexOf(Math.min(...place));
      const chosen = after[moved];
      const limit = route === 'PossumPark' ? 0.1 : 0.4;
      need(place[line] < limit, `the engine stands ${place[line].toFixed(2)} m from both roads`);
      // A siding ends, so only one switch knows its track. The main line runs on to another.
      const uses = part =>
        railway.switches.reduce(
          (sum, w) => sum + [...w.stems, ...w.branches].filter(b => b.part === part).length,
          0,
        );
      const dead = railway.switches[moved].branches.findIndex(b => uses(b.part) === 1);
      need(dead >= 0, 'this switch has no siding');
      need(line === dead, `it stayed on the main line, with the switch at ${chosen}`);
      return `on the siding, ${place[line].toFixed(2)} m from its centre and ${place[1 - line].toFixed(2)} m from the main line`;
    },
  );

  test(
    `${route}: a throw is refused when signals hold the road`,
    { route, path: 'outbound', activity: 'meeting' },
    async session => {
      await drive(session, { seconds: 1 });
      const before = [...(await session.call('Switches'))];
      const done = await session.call('Command', 'switchAhead', 0);
      const after = [...(await session.call('Switches'))];
      const said = await session.json('Events');
      need(!done && before.join() === after.join(), 'the switch moved');
      need(
        said.some(e => e.kind === 'switch' && e.text === 'refused'),
        'the driver was not told',
      );
      return 'refused, and the driver was told';
    },
  );

  test(
    `${route}: a request behind the train is answered`,
    { route, path: 'return', consist: diesel },
    async session => {
      const done = await session.call('Command', 'switchBehind', 0);
      const said = await session.json('Events');
      need(
        !done && said.some(e => e.kind === 'switch' && e.text === 'none'),
        `answered ${done}, ${JSON.stringify(said)}`,
      );
      return 'no switch there, and the driver was told';
    },
  );

  test(
    `${route}: trains stop at red and pass each other`,
    { route, path: 'outbound', activity: 'meeting' },
    async session => {
      const { notes } = await drive(session, { seconds: 1500, obey: true, stopWhen: 'stopped' });
      const roster = await session.roster();
      const small = route === 'PossumPark';
      // The other train appears on the line and leaves it again. The driver's own vehicles always come first.
      const own = roster.filter(v => v.player).length;
      need(
        roster.slice(0, own).every(v => v.player),
        "the driver's train is not first",
      );
      need(
        notes.some(n => n.vehicles.length > own),
        'there is no second train',
      );
      let stood = 0;
      let passed = 0;
      let nearest = Infinity;
      notes.forEach((now, i) => {
        const last = notes[i - 1];
        if (!last) {
          return;
        }
        const red = s => s.signalAspect >= 0 && s.signalAspect <= 1;
        if (red(now) && Math.abs(now.speed) < 0.05 && now.distance > 5) {
          stood++;
          need(now.signalDistance > 0, 'it stood beyond the red signal');
        }
        // The next signal changes only when the one before has been passed. It must not have been red a moment earlier.
        if (
          red(last) &&
          now.signalDistance > last.signalDistance + 5 &&
          last.signalDistance < (small ? 2 : 10)
        ) {
          passed++;
        }
        const mine = now.vehicles.slice(0, own);
        const others = now.vehicles.slice(own);
        for (const a of mine) {
          for (const b of others) {
            nearest = Math.min(nearest, Math.hypot(a.x - b.x, a.z - b.z));
          }
        }
      });
      need(stood > 0, 'it never stood at red');
      need(!passed, 'it passed a red signal');
      const width = Math.max(...roster.map(v => v.width));
      const next = await session.json('NextStation');
      need(
        nearest > width,
        `the trains came within ${nearest.toFixed(2)} m, and they are ${width.toFixed(2)} m wide`,
      );
      need(
        nearest < (small ? 3 : 12),
        `the trains came no closer than ${nearest.toFixed(0)} m, so they did not meet`,
      );
      need(!next, 'it did not arrive');
      return `stood ${stood} s at red, passed ${nearest.toFixed(2)} m from the other train, and arrived`;
    },
  );

  for (const [kind, consist] of [
    ['steam', steam],
    ['diesel', diesel],
  ]) {
    test(
      `${route}: ${kind} smoke follows the work`,
      { route, path: 'outbound', consist },
      async session => {
        const roster = await session.roster();
        const engine = roster.findIndex(v => v.driven);
        const state = async () => (await drive(session, { seconds: 1 })).notes;
        const measure = async (seconds, commands) => {
          const { notes } = await drive(session, {
            seconds,
            keep: 0.1,
            commands: commands.map(([name, value]) => [0, name, value]),
          });
          const late = notes.slice(-60);
          return {
            notes: late,
            exhaust: late.reduce((sum, n) => sum + n.vehicles[engine].exhaust, 0) / late.length,
          };
        };
        const rest = await measure(8, [
          ['trainBrake', 0],
          ['throttle', 0],
        ]);
        const some = await measure(14, [
          ['throttle', 30],
          ['cutoff', 60],
        ]);
        const hard = await measure(14, [['throttle', 90]]);
        const coast = await measure(20, [['throttle', 0]]); // a large engine takes its time to slow down
        need(
          hard.exhaust > some.exhaust * 1.1 && some.exhaust > rest.exhaust,
          `exhaust at rest ${rest.exhaust.toFixed(2)}, light ${some.exhaust.toFixed(2)}, hard ${hard.exhaust.toFixed(2)}`,
        );
        need(
          coast.exhaust < hard.exhaust * 0.6,
          `exhaust stays at ${coast.exhaust.toFixed(2)} when the throttle is closed`,
        );
        // The picture's own smoke, fed with those numbers: how much of it leaves the chimney in each second.
        const cloud = ({ notes }) => {
          const scene = new THREE.Scene();
          const group = new THREE.Group();
          const smoke =
            ((scene.fog = new THREE.Fog('#fff', 10, 100)),
            new Smoke(
              scene,
              { mood: { sun: '#fff', strength: 1, light: 1 }, sun: new THREE.Vector3(0, 1, 0) },
              4000,
              route === 'PossumPark',
            ));
          let amount = 0;
          const vehicle = {
            group,
            power: kind,
            chimney: new THREE.Vector3(0, 2, 0),
            dome: null,
            cylinders: null,
            wheelRadius: roster[engine].wheelRadius,
          };
          const puff = smoke.puff.bind(smoke);
          smoke.puff = (at, way, how) => {
            amount += how.thick * how.size;
            puff(at, way, how);
          };
          for (const n of notes) {
            smoke.emit(
              [vehicle],
              () => ({ ...n.vehicles[engine], safetyValve: 0, cylinderCocks: 0 }),
              0.1,
            );
          }
          return ((amount / notes.length) * 10) / (route === 'PossumPark' ? 0.2 : 1);
        };
        const seen = [rest, some, hard, coast].map(cloud);
        need(
          seen[2] > seen[1] && seen[1] > seen[0] && seen[3] < seen[2] * 0.6,
          `smoke in the picture: ${seen.map(v => v.toFixed(2)).join(', ')}`,
        );
        void state;
        return `rest, light, hard, coasting: engine ${[rest, some, hard, coast].map(m => m.exhaust.toFixed(2)).join(', ')}, picture ${seen.map(v => v.toFixed(2)).join(', ')}`;
      },
    );
  }
}

// The simulation learns the weather from its viewer, which here is the adapter. Without it, wheels have only 0.6 of their grip, as in thick fog.
for (const { route, train: consist, atRest } of expected.grip) {
  test(
    `${route}: dry rail has the grip of dry rail`,
    { route, path: 'outbound', consist },
    async session => {
      // atRest: grip in template/vehicles/
      const { maxForce } = (await session.roster()).find(v => v.driven);
      const heavy = consist === 'coal-loaded';
      const shares = [];
      let pull = 0;
      let slipped = 0;
      for (let i = 0; i < 70; i++) {
        const { notes } = await drive(session, {
          seconds: 1,
          commands: i
            ? []
            : [
                [0, 'trainBrake', 100],
                [0, 'reverser', 100],
                [0, 'throttle', 100],
              ],
        });
        const { wheels } = await session.json('Details');
        const { speed, force } = notes.at(-1);
        shares.push(
          wheels.adhesion /
            ((atRest / (7.5 / 44 + 0.161)) * (7.5 / (Math.abs(speed) * 3.6 + 44) + 0.161)),
        );
        pull = Math.max(pull, force);
        slipped += wheels.slipping ? 1 : 0;
      }
      const share = shares.sort((a, b) => a - b)[shares.length >> 1]; // the middle one: the grip varies a little, and some spots of rail are slippery
      need(
        share > 0.9 && share < 1.1,
        `the grip is ${share.toFixed(2)} of what the formula gives for dry rail`,
      );
      need(!slipped, `its wheels slipped in ${slipped} of 70 s`);
      if (heavy) {
        need(
          pull > maxForce * 0.95,
          `it pulls ${(pull / 1000).toFixed(0)} kN and not its ${(maxForce / 1000).toFixed(0)} kN`,
        );
      } // a light train runs away before its engine has revved up
      return `grip ${share.toFixed(2)} of the formula, pull ${(pull / 1000).toFixed(0)} of ${(maxForce / 1000).toFixed(0)} kN, no slip`;
    },
  );
}

const holdPower = [
  [0, 'trainBrake', 0],
  [0, 'throttle', 100],
];

test(
  'WattleCreek: rain makes the rail slippery',
  { route: 'WattleCreek', path: 'outbound', consist: 'branch-steam', weather: 2 },
  async session => {
    const dry = await new EngineSession().start({
      route: 'WattleCreek',
      path: 'outbound',
      consist: 'branch-steam',
    });
    const gripOf = async one => {
      await drive(one, { seconds: 2 });
      return (await one.json('Details')).wheels.adhesion;
    };
    const [wetGrip, dryGrip] = [await gripOf(session), await gripOf(dry)];
    await dry.close();
    need(
      wetGrip < dryGrip * 0.9,
      `grip ${wetGrip.toFixed(2)} in rain and ${dryGrip.toFixed(2)} dry`,
    );
    return `grip ${wetGrip.toFixed(2)} in rain and ${dryGrip.toFixed(2)} dry`;
  },
);

test(
  'WattleCreek: a timetable runs its other train',
  {
    route: 'WattleCreek',
    timetable: 'morning.timetable_or',
    timetableTrain: 'Morning on the branch:Steam to Lyrebird Falls',
  },
  async session => {
    const { notes } = await drive(session, { seconds: 300, obey: true });
    const roster = await session.roster();
    const others = roster.flatMap((vehicle, i) => (vehicle.player ? [] : [i]));
    need(others.length === 4, `${others.length} vehicles of the other train are there, not 4`);
    const speed = Math.max(
      ...notes.map(note => Math.abs(note.vehicles[others[0]]?.speed ?? 0) * 3.6),
    );
    need(speed > 30, `the other train reaches only ${speed.toFixed(0)} km/h`);
    return `the diesel is on its way at up to ${speed.toFixed(0)} km/h`;
  },
);

for (const [name, options] of [
  ['a run', { route: 'PossumPark', path: 'outbound', consist: 'ride-on-steam' }],
  ['an activity', { route: 'WattleCreek', activity: 'meeting' }],
]) {
  test(`${options.route}: ${name} is saved and resumed`, options, async session => {
    await drive(session, { seconds: 60, commands: holdPower });
    const before = await session.state();
    const saved = await session.save();
    const resumed = await new EngineSession().start(options, saved);
    try {
      const after = await resumed.state();
      const apart = Math.hypot(
        before.vehicles[0].x - after.vehicles[0].x,
        before.vehicles[0].z - after.vehicles[0].z,
      );
      need(Math.abs(before.speed) > 1, 'the train was not moving when it was saved');
      need(apart < 0.01, `it stands ${apart.toFixed(2)} m from where it was saved`);
      for (const field of ['time', 'speed', 'throttle', 'trainBrake', 'distance']) {
        need(
          Math.abs(before[field] - after[field]) < 0.01,
          `${field} was ${before[field]} and is ${after[field]}`,
        );
      }
      await drive(resumed, { seconds: 10 });
      const later = await resumed.state();
      need(later.distance > after.distance + 5, 'it does not go on');
      return `${(saved.length / 1000).toFixed(0)} kB, same place, time and speed, and it goes on`;
    } finally {
      await resumed.close();
    }
  });
}

const began = Date.now();
const results = await together(
  tests.map(([name, options, run]) => async () => {
    const session = new EngineSession();
    try {
      await session.start({ consist: '', activity: '', ...options });
      return [name, '', await run(session)];
    } catch (error) {
      return [name, error.message.split('\n')[0]];
    } finally {
      await session.close();
    }
  }),
  5,
);
for (const [name, fault, text] of results) {
  console.log(`${fault ? 'FAIL' : 'ok  '} ${name}: ${fault || text}`);
}
const failed = results.filter(([, fault]) => fault).length;
console.log(
  `${results.length - failed} of ${results.length} in ${((Date.now() - began) / 1000).toFixed(0)} s`,
);
process.exit(failed ? 1 : 0);
