// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The page's side of the engine interface. Holds the last two states and blends them, so the picture stays smooth
// whatever the screen's refresh rate.

export class Engine extends EventTarget {
  #worker;
  #states = [];
  #fields;
  #names;
  #vehicle;
  #offset = null;

  constructor() {
    super();
    this.#worker = new Worker(new URL('./engine-worker.js', import.meta.url), { type: 'module' });
    this.#worker.onerror = error =>
      this.#tell('failed', error.message || 'The engine could not start.');
    this.#worker.onmessage = ({ data }) => {
      if (data.type === 'state') {
        return this.#receive(data);
      }
      if (data.type === 'ready') {
        this.#fields = data.value.stateFields;
        this.#names = data.value.vehicleFields;
        this.#vehicle = this.#names.length;
      }
      this.#tell(data.type, data.value);
    };
  }

  #tell(type, value) {
    this.dispatchEvent(Object.assign(new Event(type), { value }));
  }

  start(options) {
    this.#worker.postMessage({ type: 'start', ...options });
  }
  command(name, value = 0) {
    this.#worker.postMessage({ type: 'command', name, value });
  }
  pause(value) {
    this.#worker.postMessage({ type: 'pause', value });
  }
  ask(type, extra) {
    return new Promise(resolve => {
      this.addEventListener(type, event => resolve(event.value), { once: true });
      this.#worker.postMessage({ type, ...extra });
    });
  }
  stop() {
    this.#worker.terminate();
  }

  #receive({ value, simulated, cost }) {
    this.cost = cost ? (this.cost ?? cost) * 0.95 + cost * 0.05 : this.cost;
    this.#states.push({ value, simulated });
    if (this.#states.length > 6) {
      this.#states.shift();
    }
    // Simulated time minus page time, eased, so that uneven message arrival does not show.
    const offset = simulated - performance.now() / 1000;
    this.#offset =
      this.#offset === null || Math.abs(offset - this.#offset) > 0.2
        ? offset
        : this.#offset * 0.95 + offset * 0.05;
  }

  /** The state a moment ago: named numbers, and vehicles as a flat list of positions and rotations. */
  sample() {
    const states = this.#states;
    if (!states.length || !this.#fields) {
      return null;
    }
    const at = performance.now() / 1000 + this.#offset - 0.04;
    let b = states.length - 1;
    while (b > 0 && states[b - 1].simulated >= at) {
      b--;
    }
    const to = states[b];
    const from = states[Math.max(0, b - 1)];
    const span = to.simulated - from.simulated;
    const t = span > 0 ? Math.min(1, Math.max(0, (at - from.simulated) / span)) : 1;
    const values = {};
    const count = this.#fields.length;
    for (let i = 0; i < count; i++) {
      values[this.#fields[i]] = to.value[i];
    }
    const vehicles = to.value.slice(count);
    if (from !== to && from.value.length === to.value.length) {
      for (let i = 0; i < vehicles.length; i++) {
        const k = i % this.#vehicle;
        const a = from.value[count + i];
        if (k >= 3 && k <= 6) {
          // Opposite quaternions are the same rotation. Blend along the shorter way.
          const first = count + i - k + 3;
          const dot =
            from.value[first] * to.value[first] +
            from.value[first + 1] * to.value[first + 1] +
            from.value[first + 2] * to.value[first + 2] +
            from.value[first + 3] * to.value[first + 3];
          vehicles[i] = a + ((dot < 0 ? -1 : 1) * vehicles[i] - a) * t;
          if (dot < 0 && t === 1) {
            vehicles[i] = to.value[count + i];
          }
        } else {
          vehicles[i] = a + (vehicles[i] - a) * t;
        }
      }
    }
    return { ...values, vehicles, vehicleSize: this.#vehicle, vehicleFields: this.#names };
  }
}
