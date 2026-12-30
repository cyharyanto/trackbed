// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Train stats: what the simulation is working out while you drive. The engine is asked only while the panel is open.

import { Plan } from './plan.js';

/** Each force as the panel shows it: positive drives the train on, negative holds it back, whichever way it is moving. */
export function forcesOf(t) {
  const way = t.speed < -0.02 ? -1 : 1;
  return [
    ['Pull', t.motive * way],
    ['Rolling', -t.rolling],
    ['Slope', t.gravity * way],
    ['Curve', -t.curve],
    ['Wind and tunnel', -t.wind - t.tunnel],
    ['Brakes', -t.brake],
  ];
}

/** How much of the grip under the driver's engine its own pull takes. The other engines of the train have their own weight on their own wheels.
 * The grip itself is not shown: Open Rails lets it waver all the time, as on real rails, and a number that moves while the train stands is confusing. */
function gripInUse({ adhesiveWeight, adhesion }, pull) {
  const holds = adhesiveWeight * adhesion;
  return holds ? Math.abs(pull) / holds : 0;
}

/** What the engine says about the train and the driver's engine, as names and values. small: a miniature railway, whose power needs a decimal. */
function factsOf(d, state, units, small) {
  const rows = [
    ['Mass', units.mass(d.train.mass)],
    ['Length', units.length(d.train.length)],
    ['Acceleration', `${d.train.acceleration.toFixed(3)} m/s²`],
  ];
  if (d.wheels) {
    const grip = gripInUse(d.wheels, state.force);
    rows.push(
      ['Wheel grip in use', `${Math.round(grip * 100)}%`],
      [
        'Wheel slip',
        d.wheels.slipping
          ? 'Slipping'
          : `${units.speed(Math.abs(d.wheels.slipSpeed)).toFixed(2)} ${units.speedUnit}`,
      ],
    );
  }
  if (d.diesel) {
    rows.push(
      ['Engine speed', `${Math.round(d.diesel.speed)} rpm`],
      // While the revs fall, Open Rails counts the energy that the heavy crankshaft gives back as negative power. That is no brake, so it is not shown.
      ['Engine power', units.power(Math.max(0, d.diesel.power), small)],
      ['Fuel', units.volume(d.diesel.fuel)],
    );
  }
  if (d.steam) {
    rows.push(
      ['Boiler', `${units.pressure(d.steam.pressure)} of ${units.pressure(d.steam.limit)}`],
      ['Steam chest', units.pressure(d.steam.chest)],
      ['Mean cylinder pressure', units.pressure(d.steam.meanPressure)],
      ['Water in glass', `${Math.round(state.waterLevel * 100)}%`],
      ['Cutoff', `${Math.round(Math.abs(d.steam.cutoff) * 100)}%`],
      ['Fire', units.mass(d.steam.fire)],
    );
  }
  rows.push([
    'Signalling',
    {
      AUTO_SIGNAL: 'Under signals',
      AUTO_NODE: 'Unsignalled line',
      MANUAL: 'Manual',
      EXPLORER: 'Explorer',
      OUT_OF_CONTROL: 'Stopped by signalling',
      TURNTABLE: 'Turntable',
    }[d.control] ?? d.control,
  ]);
  return rows;
}

/** What the brake screen of a real cab shows. The front and the rear of the pipe tell how far a change has travelled along the train. */
const airOf = (state, units) =>
  state.mainReservoir < 0
    ? [['Brakes', 'Not air brakes']]
    : [
        ['Equalising reservoir', units.pressure(state.equalizing)],
        ['Brake pipe, front', units.pressure(state.brakePipe)],
        ['Brake pipe, rear', units.pressure(state.pipeRear)],
        ['Brake cylinder', units.pressure(state.brakeCylinder)],
        ['Main reservoir', units.pressure(state.mainReservoir)],
        ['Flow into the pipe', units.flow(state.pipeFlow)],
      ];

/** The parts of a list of facts, for [[name, value], ...]. */
const listOf = rows =>
  rows.flatMap(([name, value]) => {
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    dt.textContent = name;
    dd.textContent = value;
    return [dt, dd];
  });

export class Stats {
  constructor(panel, engine, options) {
    Object.assign(this, { panel, engine, options, busy: false });
  }

  setRailway(railway) {
    this.railway = railway;
    this.plan = new Plan(this.panel.querySelector('canvas'), railway);
  }
  setRoster(roster) {
    this.roster = roster;
  }
  get open() {
    return this.panel.open;
  }

  async update(state, picture) {
    if (!this.open || !this.plan) {
      return;
    }
    this.plan.draw(state, this.roster);
    if (this.busy || performance.now() - (this.last ?? 0) < 300) {
      return;
    }
    this.busy = true;
    this.last = performance.now();
    const d = await this.engine.ask('details');
    this.busy = false;
    const t = d.train;
    const { units } = this.options;
    const small = this.railway.gauge < 0.7;
    const forces = forcesOf(t);
    const most = Math.max(small ? 200 : 20000, ...forces.map(([, n]) => Math.abs(n)));
    this.put(
      'forces',
      forces.map(([name, n]) => {
        const row = document.createElement('div');
        const label = document.createElement('span');
        const bar = document.createElement('i');
        const value = document.createElement('b');
        label.textContent = name;
        value.textContent = units.force(n);
        bar.style.setProperty('--from', `${n < 0 ? 50 + (n / most) * 50 : 50}%`);
        bar.style.setProperty('--long', `${(Math.abs(n) / most) * 50}%`);
        bar.className = n < 0 ? 'against' : 'with';
        row.append(label, bar, value);
        return row;
      }),
    );
    this.put('facts', listOf(factsOf(d, state, units, small)));
    this.put('air', listOf(airOf(state, units)));
    this.put(
      'cars',
      d.vehicles.map((v, i) => {
        const row = document.createElement('tr');
        for (const text of [
          `${i + 1}`,
          units.mass(v.mass),
          units.pressure(v.cylinder),
          i < d.vehicles.length - 1 ? units.force(v.coupler) : '',
        ]) {
          const cell = document.createElement('td');
          cell.textContent = text;
          row.append(cell);
        }
        return row;
      }),
    );
    this.put('speeds', [
      `Simulation step ${(this.engine.cost ?? 0).toFixed(1)} ms of 16.7. Picture ${picture.rate} per second, ${(picture.triangles / 1e6).toFixed(1)} million triangles.`,
    ]);
  }

  put(name, children) {
    this.panel.querySelector(`[data-stats=${name}]`).replaceChildren(...children);
  }
}
