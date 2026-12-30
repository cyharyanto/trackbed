// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The driver's levers and buttons. They send commands to the engine, and show what the engine has when a drive is resumed or replayed.

import { $, toast } from './page.js';

const LEVERS = ['throttle', 'trainBrake'];
const STEP = 5; // percent for one press of a key
// The brake lever runs from 0, released, to 100, full service, and has one more position beyond that for an emergency.
const FULL_SERVICE = 100;
const EMERGENCY = 110;
const MOST = { throttle: 100, trainBrake: EMERGENCY };
const LEAST_CUTOFF = 5;
const MOST_CUTOFF = 85;
const pressed = button => button.getAttribute('aria-pressed') === 'true';
const TEXTS = {
  throttle: value => (value ? `${Math.round(value)}%` : 'Idle'),
  trainBrake: value =>
    value > FULL_SERVICE
      ? 'Emergency'
      : value === FULL_SERVICE
        ? 'Service'
        : value
          ? `${value}%`
          : 'Off',
};
const press = (button, value) => button.setAttribute('aria-pressed', String(value));

export class Controls {
  throttle = 0;
  trainBrake = 60; // until the engine tells its own
  reverser = 1;
  steam = false;
  notches = null; // the places of the power lever in percent, or null for one that slides
  #brakeTouched = false;

  /** `horn` is called when the horn starts and stops. `resumed` says that the engine already has its controls set. */
  constructor(engine, { resumed, replaying, horn }) {
    Object.assign(this, { engine, resumed, replaying, soundHorn: horn });
    for (const name of LEVERS) {
      $(name).oninput = () => this.set(name, Number($(name).value));
    }
    for (const button of $('reverser').children) {
      button.onclick = () => this.reverse(Number(button.value));
    }
    $('switchAhead').onclick = () => this.throwSwitch();
    $('askSignal').onclick = () => this.askSignal();
    $('cocks').onclick = () => this.toggleCocks();
    $('cutoff').oninput = () => this.cutoff(Number($('cutoff').value));
    this.#listenToHorn();
  }

  #listenToHorn() {
    const button = $('horn');
    button.onpointerdown = event => {
      button.setPointerCapture(event.pointerId);
      this.horn(true);
    };
    button.onpointerup = button.onpointercancel = () => this.horn(false);
    button.onkeydown = event => {
      if (event.key === 'Enter' && !event.repeat) {
        this.horn(true);
      }
    };
    button.onkeyup = event => {
      if (event.key === 'Enter') {
        this.horn(false);
      }
    };
  }

  /** Sends a command, unless a replay has the controls. Then the levers stay as the replay has them. */
  #send(name, value) {
    if (this.replaying) {
      toast('This is a replay. The controls are yours when it ends.');
      LEVERS.forEach(lever => this.#show(lever, this[lever]));
      return false;
    }
    this.engine.command(name, value);
    return true;
  }

  #show(name, value) {
    this[name] = value;
    $(name).value = value;
    const notch = name === 'throttle' && this.notches ? this.#notchAt(value) : 0;
    $(`${name}Text`).textContent = notch ? `Notch ${notch}` : TEXTS[name](value);
  }
  /** The number of the notch that is nearest to a percentage. */
  #notchAt(value) {
    const far = this.notches.map(place => Math.abs(place - value));
    return far.indexOf(Math.min(...far));
  }
  #showReverser(way) {
    this.reverser = way;
    for (const button of $('reverser').children) {
      press(button, Number(button.value) === way);
    }
  }
  #showCutoff(value) {
    $('cutoff').value = value;
    $('cutoffText').textContent = `${value}%`;
  }

  /** Steam engines have their own controls, and many diesels a power lever with notches. */
  fit(roster) {
    const { power, notches } = roster.find(vehicle => vehicle.driven) ?? {};
    this.steam = power === 'steam';
    this.notches = notches?.map(place => place * 100) ?? null;
    $('throttle').classList.toggle('notched', Boolean(notches));
    $('throttle').style.setProperty('--notches', (notches?.length ?? 2) - 1);
    this.#show('throttle', this.throttle);
    $('horn').textContent = this.steam ? 'Whistle' : 'Horn';
    $('cocks').hidden = $('cutoffBox').hidden = !this.steam;
    // The slider shows a cutoff from the start, so the engine is given the same one.
    if (this.steam && !this.resumed && !this.replaying) {
      this.cutoff(Number($('cutoff').value));
    }
  }

  /** Shows the controls as the engine has them. */
  takeFrom({ throttle, trainBrake, reverser, cutoff }) {
    this.#show('throttle', throttle);
    this.#show('trainBrake', Math.round(trainBrake));
    this.#showReverser(reverser);
    if (this.steam && cutoff) {
      this.#showCutoff(Math.round(Math.abs(cutoff)));
    }
  }

  /** Until the driver moves it, the brake lever shows how the engine holds the train. A steep slope needs more than level track. */
  followBrake(state) {
    const value = Math.round(state.trainBrake);
    if (!this.#brakeTouched && value !== this.trainBrake) {
      this.#show('trainBrake', value);
    }
  }

  /** Shows what the driver did then, in a replay. */
  replayed({ name, value }) {
    if (LEVERS.includes(name)) {
      this.#brakeTouched ||= name === 'trainBrake';
      this.#show(name, value);
    } else if (name === 'reverser') {
      this.#showReverser(value);
    } else if (name === 'cutoff') {
      this.#showCutoff(Math.abs(value) || Number($('cutoff').value));
    } else if (name === 'cylinderCocks') {
      press($('cocks'), value !== 0);
    } else if (name === 'horn') {
      this.soundHorn(value !== 0);
    }
  }

  set(name, value) {
    const within = Math.round(Math.min(MOST[name], Math.max(0, value)));
    const place = within > FULL_SERVICE ? EMERGENCY : within;
    const notched = name === 'throttle' && this.notches;
    const wanted = notched ? this.notches[this.#notchAt(value)] : place;
    if (this.#send(name, wanted)) {
      this.#brakeTouched ||= name === 'trainBrake';
      this.#show(name, wanted);
    }
  }
  /** One press of a key. A key that is held stops at full service: the emergency position needs a press of its own. */
  step(name, way, held = false) {
    if (name === 'throttle' && this.notches) {
      const next = this.#notchAt(this.throttle) + way;
      this.set(name, this.notches[Math.min(this.notches.length - 1, Math.max(0, next))]);
      return;
    }
    // A key that is still held after it has asked for an emergency must not take that back.
    if (held && way > 0 && this[name] > FULL_SERVICE) {
      return;
    }
    const from = Math.min(this[name], FULL_SERVICE);
    const to = this[name] > FULL_SERVICE && way < 0 ? FULL_SERVICE : from + way * STEP;
    this.set(name, held ? Math.min(to, FULL_SERVICE) : to);
  }

  emergency() {
    this.set('throttle', 0);
    this.set('trainBrake', EMERGENCY);
    if (!this.replaying) {
      toast('Emergency brake');
    }
  }

  reverse(way) {
    if (this.throttle > 0 && !this.replaying) {
      return toast('Close the throttle before changing direction.');
    }
    if (!this.#send('reverser', way)) {
      return;
    }
    this.#showReverser(way);
    if (this.steam && way) {
      this.cutoff(Number($('cutoff').value));
    }
  }

  horn(on) {
    if (this.#send('horn', on ? 1 : 0)) {
      this.soundHorn(on);
    }
  }
  throwSwitch() {
    this.#send('switchAhead');
  }
  askSignal() {
    if (this.#send('signalPermission', this.reverser || 1)) {
      toast('Asked the signaller for permission to pass the signal.');
    }
  }

  cocks(open) {
    if (this.#send('cylinderCocks', open ? 1 : 0)) {
      press($('cocks'), open);
    }
  }
  toggleCocks() {
    if (this.steam) {
      this.cocks(!pressed($('cocks')));
    }
  }

  cutoff(percent) {
    const wanted = Math.min(MOST_CUTOFF, Math.max(LEAST_CUTOFF, percent));
    if (this.#send('cutoff', wanted * (this.reverser || 0))) {
      this.#showCutoff(wanted);
    }
  }
  stepCutoff(way) {
    if (this.steam) {
      this.cutoff(Number($('cutoff').value) + way * STEP);
    }
  }
}
