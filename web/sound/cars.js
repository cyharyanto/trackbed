// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The nearest cars: how their wheels roll and knock on the joints of the rails, and how their brakes let out air.

import { ExhaustAir } from './exhaust-air.js';
import { Place } from './place.js';
import { easing } from './sources.js';

/** This many cars are heard, the nearest ones. */
export const CARS = 6;

export class Cars {
  constructor(sources, out) {
    this.sources = sources;
    this.context = sources.context;
    this.places = Array.from({ length: CARS }, () => {
      const place = new Place(this.context, out);
      place.input.gain.value = 0.42;
      place.joints = [];
      // The frame holds back the high notes of the wheels, but not of the air, which leaves in the open.
      place.wheels = this.context.createBiquadFilter();
      place.wheels.type = 'lowpass';
      place.wheels.connect(place.input);
      place.roll = sources.hiss(place.wheels, 'lowpass', 300, 0.4);
      place.vent = new ExhaustAir(sources, place.input);
      return place;
    });
    /** For each place a loop of recorded rolling, once there is one. */
    this.tapes = null;
  }

  setRecording(buffer) {
    this.tapes ??= this.places.map((place, i) =>
      this.sources.loop(buffer, place.wheels, (buffer.duration * i) / CARS),
    );
  }

  /** cars: the nearest ones. The other two are for all of them, unless a car has its own. */
  update(wheels, cars, usual, { ear, inside, beside }) {
    const ease = easing(this.context);
    // Each car keeps its place in the list while it is near, so that its sound goes on without a break. Wheels rumble more than they hiss: six cars that
    // hiss are heard as static. So the high notes are held back, sound falls off quickly to let each car swell as it passes, and no two cars are alike.
    const { rumble, roll: rolling, dull, joints, brakes } = wheels;
    const roll = this.tapes;
    for (const place of this.places) {
      if (!cars.some(({ id }) => id === place.id)) {
        place.id = null;
      }
    }
    const fresh = cars.filter(({ id }) => !this.places.some(place => place.id === id));
    this.places.forEach((place, i) => {
      const car = cars.find(({ id }) => id === place.id) ?? fresh.shift();
      const speed = Math.abs(car?.speed ?? usual.speed);
      const pace = speed / wheels.pace;
      const gone = car?.travelled ?? usual.travelled;
      const tape = roll?.[i];
      const own = car ? 0.55 + ((car.id * 0.618) % 1) * 0.6 : 0;
      ease(place.roll.gain, Math.min(rumble.most, pace * rumble.level) * (roll ? 0.5 : 1) * own);
      if (tape) {
        ease(tape.gain, Math.min(rolling.most, pace * rolling.level) * rolling.share * own);
      }
      if (!car || place.id !== car.id) {
        place.vent.forget();
      }
      place.vent.update(car?.brake, brakes?.vent, inside);
      if (!car) {
        return;
      }
      if (place.id !== car.id) {
        place.past = [];
      }
      place.at(car, ear, beside || car.passing, wheels.reach, 20000, 1.6);
      ease(
        place.wheels.frequency,
        inside ? dull.inside : dull.far + dull.near / (1 + car.away / dull.within),
        0.2,
      );
      ease(place.roll.filter.frequency, rumble.from + pace * rumble.rise);
      if (tape) {
        ease(
          tape.rate,
          (0.6 + Math.min(1.4, pace) * 0.5) *
            rolling.pitch *
            (0.94 + ((car.id * 0.382) % 1) * 0.12),
          0.3,
        );
      }
      // Rail joints: each of a car's two bogies comes to a joint in its turn, and its two axles knock one after the other.
      [0, joints.bogies].forEach((behind, bogie) => {
        const joint = Math.floor((gone - car.along - behind) / joints.rail);
        if (place.id === car.id && joint !== place.joints[bogie] && speed > 0.4) {
          [0, joints.axles / Math.max(speed, joints.slowest)].forEach((delay, axle) =>
            this.#knock(
              delay,
              joints.knocks,
              place.wheels,
              (axle ? 0.75 : 1) * Math.min(1, 0.35 + pace * 0.7) * (0.6 + own * 0.5),
            ),
          );
        }
        place.joints[bogie] = joint;
      });
      place.id = car.id;
    });
  }

  // A wheel on a joint: a dull thump from the track and a short click from the rail.
  #knock(delay, parts, to, strength) {
    const c = this.context;
    const now = c.currentTime + delay;
    for (const [frequency, q, level, fade] of parts) {
      const source = c.createBufferSource();
      const filter = c.createBiquadFilter();
      const gain = c.createGain();
      source.buffer = this.sources.noise;
      filter.type = 'bandpass';
      filter.frequency.value = frequency;
      filter.Q.value = q;
      gain.gain.setValueAtTime(level * strength, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + fade * 2);
      source.connect(filter).connect(gain).connect(to);
      source.start(now, Math.random() * 1.7, fade * 2.2);
    }
  }
}
