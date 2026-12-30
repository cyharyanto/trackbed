// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Checks of the track itself: whether its pieces join, and whether trains can follow its curves and start on its slopes.

const G = 9.80665;

/** Points along every track part, a known distance apart, with their direction. */
export function measureTrack(railway, every) {
  return railway.track.map((points, i) => {
    const part = Number(Object.entries(railway.trackIndex).find(([, at]) => at === i)[0]);
    const list = [];
    let s = 0;
    let next = 0;
    for (let k = 3; k < points.length; k += 3) {
      const [ax, ay, az, bx, by, bz] = points.slice(k - 3, k + 3);
      const length = Math.hypot(bx - ax, bz - az);
      if (!length) {
        continue;
      }
      const heading = Math.atan2(bx - ax, -(bz - az));
      const grade = (by - ay) / length;
      for (; next < s + length; next += every) {
        const t = (next - s) / length;
        list.push({
          part,
          s: next,
          x: ax + (bx - ax) * t,
          y: ay + (by - ay) * t,
          z: az + (bz - az) * t,
          heading,
          grade,
        });
      }
      s += length;
    }
    const [x, y, z] = points.slice(-3);
    const last = list.at(-1);
    if (last && s - last.s > 1e-3) {
      list.push({ ...last, s, x, y, z });
    }
    // The radius of the curve at each point, from how fast the direction turns on either side of it.
    list.forEach((p, k) => {
      const a = list[Math.max(0, k - 3)];
      const b = list[Math.min(list.length - 1, k + 3)];
      const turn = Math.abs(
        Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading)),
      );
      p.radius = turn > 1e-3 ? (b.s - a.s) / turn : 0;
    });
    return { part, length: s, points: list };
  });
}

/** Pieces that do not meet, bends no train can follow, and joints that turn at a switch. */
// eslint-disable-next-line max-lines-per-function -- TODO: It makes several checks in one walk along the track. Make each a function that the walk calls.
export function checkTrack(railway, joints, space) {
  const faults = [];
  const fault = (text, x, z) => faults.push({ check: 'broken track', text, x, z });
  const small = railway.gauge < 0.7;
  for (let i = 0; i < joints.length; i += 7) {
    const [part, along, x, , z, gap, turn] = joints.slice(i, i + 7);
    if (gap > (small ? 0.005 : 0.02)) {
      fault(
        `track part ${part} has a gap of ${gap.toFixed(3)} m, ${along.toFixed(1)} m along it`,
        x,
        z,
      );
    }
    if (Math.abs(turn) > 0.002) {
      fault(
        `track part ${part} turns by ${((turn * 180) / Math.PI).toFixed(2)} degrees at a joint, ${along.toFixed(1)} m along it`,
        x,
        z,
      );
    }
  }
  railway.track.forEach((points, i) => {
    const part = Object.entries(railway.trackIndex).find(([, at]) => at === i)[0];
    let tight = Infinity;
    let where = null;
    const steps = [];
    for (let k = 3; k < points.length; k += 3) {
      const dx = points[k] - points[k - 3];
      const dy = points[k + 1] - points[k - 2];
      const dz = points[k + 2] - points[k - 1];
      const length = Math.hypot(dx, dz);
      if (length > 1e-3) {
        steps.push({
          heading: Math.atan2(dx, -dz),
          grade: dy / length,
          length,
          x: points[k - 3],
          z: points[k - 1],
        });
      }
    }
    for (let k = 1; k < steps.length; k++) {
      const a = steps[k - 1];
      const b = steps[k];
      const turn = Math.abs(
        Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading)),
      );
      if (turn > 1e-4 && (a.length + b.length) / 2 / turn < tight) {
        tight = (a.length + b.length) / 2 / turn;
        where = b;
      }
      if (Math.abs(b.grade - a.grade) > 0.013) {
        fault(
          `track part ${part} changes slope by ${((b.grade - a.grade) * 100).toFixed(1)}% at one place`,
          b.x,
          b.z,
        );
      }
    }
    if (tight < space.tightest * 0.98) {
      fault(
        `track part ${part} curves at ${tight.toFixed(1)} m radius, and these trains need ${space.tightest.toFixed(1)} m`,
        where.x,
        where.z,
      );
    }
  });
  // At a switch every branch must leave the way the stem arrives.
  const direction = ({ part, end }, away) => {
    const p = railway.track[railway.trackIndex[part]];
    if (!p) {
      return null;
    }
    const n = p.length;
    const [ax, az, bx, bz] =
      end === 'start' ? [p[0], p[2], p[3], p[5]] : [p[n - 3], p[n - 1], p[n - 6], p[n - 4]];
    return Math.atan2(bx - ax, -(bz - az)) + (away ? 0 : Math.PI);
  };
  for (const s of railway.switches) {
    for (const stem of s.stems) {
      for (const branch of s.branches) {
        const a = direction(stem, false);
        const b = direction(branch, true);
        if (a === null || b === null) {
          fault('a switch leads to a track part that has no length', s.at[0], s.at[2]);
          continue;
        }
        const turn = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
        if (turn > 0.06) {
          fault(
            `track part ${branch.part} leaves a switch at an angle of ${((turn * 180) / Math.PI).toFixed(1)} degrees`,
            s.at[0],
            s.at[2],
          );
        }
      }
    }
  }
  for (const s of railway.switches) {
    if (!(s.clearance > 0)) {
      faults.push({
        check: 'loading',
        text: 'a switch has no clearance distance (ClearanceDist of its shape in tsection.dat)',
        x: s.at[0],
        z: s.at[2],
      });
    }
  }
  return faults;
}

/** Slopes that a train could not start on. rosters: for each train that may run here, the engine's description of its vehicles. */
export function checkSlopes(tracks, rosters) {
  const faults = [];
  for (const [name, vehicles] of Object.entries(rosters)) {
    const mass = vehicles.reduce((sum, v) => sum + v.mass, 0);
    const length = vehicles.reduce((sum, v) => sum + v.length, 0);
    const engines = vehicles.filter(v => v.maxForce > 0);
    const pull = Math.min(
      engines.reduce((sum, v) => sum + v.maxForce, 0),
      engines.reduce((sum, v) => sum + v.mass, 0) * G * 0.3,
    );
    const most = (pull - mass * G * 0.004) / (mass * G);
    if (!engines.length) {
      faults.push({ check: 'loading', text: `${name} has no engine` });
      continue;
    }
    for (const { part, points } of tracks) {
      let worst = 0;
      let where = null;
      for (let i = 0, from = 0; i < points.length; i++) {
        while (points[i].s - points[from].s > length) {
          from++;
        }
        const run = points[i].s - points[from].s;
        if (run < length * 0.8 && points.at(-1).s > length) {
          continue;
        }
        const slope = run > 0 ? Math.abs(points[i].y - points[from].y) / run : 0;
        if (slope > worst) {
          worst = slope;
          where = points[i];
        }
      }
      if (worst > most) {
        faults.push({
          check: 'broken track',
          text: `track part ${part} climbs ${(worst * 100).toFixed(1)}% over the length of ${name}, which can start on ${(most * 100).toFixed(1)}%`,
          x: where.x,
          z: where.z,
        });
      }
    }
  }
  return faults;
}
