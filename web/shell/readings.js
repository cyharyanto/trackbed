// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The panel between the levers: speed, signal, next station, slope, air and clock.

import { $ } from './page.js';

/** What Open Rails calls an aspect, from the strictest up: the colour of our lamp and a word for it. */
function signalOf(aspect) {
  if (aspect < 0) {
    return ['none', 'No signal ahead'];
  }
  if (aspect <= 1) {
    return ['red', 'Stop'];
  }
  return aspect <= 5 ? ['yellow', 'Caution'] : ['green', 'Clear'];
}

function slopeOf(gradient) {
  const steep = `${Math.abs(gradient).toFixed(1)}%`;
  if (Math.abs(gradient) < 0.05) {
    return `${steep} level`;
  }
  return `${steep} ${gradient > 0 ? 'up' : 'down'}`;
}

/** Seconds since midnight as hours and minutes. */
export function clockOf(seconds) {
  const minutes = Math.floor(seconds / 60);
  return [Math.floor(minutes / 60) % 24, minutes % 60]
    .map(part => String(part).padStart(2, '0'))
    .join(':');
}

export class Readings {
  #station;

  /** `small` says that tenths matter, as on a ride-on railway. */
  constructor(options, small) {
    Object.assign(this, { options, small });
  }

  show(state) {
    const { units } = this.options;
    const speed = units.speed(Math.abs(state.speed));
    const limit = units.speed(state.speedLimit);
    $('speed').textContent = speed < 10 && this.small ? speed.toFixed(1) : Math.round(speed);
    $('speedUnit').textContent = units.speedUnit;
    $('limit').textContent = `Limit ${Math.round(limit)}`;
    $('speedBox').classList.toggle('over', speed > limit + 1);
    const [colour, name] = signalOf(state.signalAspect);
    $('lamp').dataset.colour = colour;
    $('signal').textContent =
      state.signalDistance >= 0 ? `${name}, ${units.distance(state.signalDistance)}` : name;
    $('grade').textContent = slopeOf(state.gradient);
    $('pressure').textContent = units.pressures([state.brakePipe, state.brakeCylinder]);
    $('clock').textContent = clockOf(state.time);
    this.#showStation();
  }

  /** next: { station, distance }, or null at the end of the line. */
  set station(next) {
    this.#station = next;
    this.#showStation();
  }
  #showStation() {
    const next = this.#station;
    if (next !== undefined) {
      $('station').textContent = next
        ? `${next.station}, ${this.options.units.distance(next.distance)}`
        : 'End of the line';
    }
  }
}
