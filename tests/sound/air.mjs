// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Compressors and brakes that let out air, against the recordings that template/sounds/ names.

const EMD = { revs: [300, 900], watts: 1.49e6 };
const RAILCAR = { revs: [600, 1500], watts: 3e5 };
const STEAM = { power: 'steam' };
const SOUND = 0.7; // a compressor in good order is mostly steady tones, multiples of its turning rate
const PLATFORM = { 2000: -10, 4000: -4, 8000: 0 }; // the recorded release, in decibels below its octave at 8 kHz

/** Renders a standing train without its engine's own sound, and returns the loudness of octaves and the rhythm. Runs in the page. */
// eslint-disable-next-line max-lines-per-function -- TODO: It runs inside the page as one piece, so it cannot call functions of this file. Put its measuring tools in a module that the page can import.
async function heard([
  vehicle,
  { engineSpeed = 0, compressor = 0, turns = 0, fall = 0, pipeFall = 0 },
]) {
  const { Sound } = await import('/sound.js');
  const { voicesFor } = await import('/voices.js');
  const { sounds } = await (await fetch('/content/index.json')).json();
  const [rate, seconds, from] = [48000, 8, 3];
  const context = new OfflineAudioContext(1, rate * seconds, rate);
  const sound = new Sound(context);
  const voices = voicesFor(vehicle, false, sounds);
  if (voices.engine.level) {
    voices.engine.level = { ...voices.engine.level, all: 0, rest: 0, work: 0 };
    voices.engine.turbo = null;
    voices.engine.recording = null;
  } else {
    voices.engine.boil = 0;
  }
  await sound.setVoices(voices, vehicle.revs ?? [0, 0]);
  const step = time => {
    const [brake, brakePipe] = [4e5 - fall * time, 5e5 - pipeFall * time];
    sound.update(
      { speed: 0, engineSpeed, force: 0, brakePipe },
      {
        travelled: 0,
        exhaust: 0,
        safety: 0,
        cocks: 0,
        compressor,
        curve: 0,
        cars: [{ id: 0, along: 0, away: 8, side: 0, brake }],
      },
    );
  };
  step(0);
  for (let i = 1; i < seconds * 60; i++) {
    context.suspend(i / 60).then(() => {
      step(i / 60);
      context.resume();
    });
  }
  const whole = await context.startRendering();

  const octave = async frequency => {
    const filtering = new OfflineAudioContext(1, whole.length, rate);
    const source = filtering.createBufferSource();
    const filter = filtering.createBiquadFilter();
    source.buffer = whole;
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = 1.4;
    source.connect(filter).connect(filtering.destination);
    source.start();
    return (await filtering.startRendering()).getChannelData(0).subarray(from * rate);
  };
  const octaves = {};
  for (const frequency of [250, 2000, 4000, 8000]) {
    const part = await octave(frequency);
    octaves[frequency] =
      10 * Math.log10(part.reduce((sum, v) => sum + v * v, 0) / part.length + 1e-15);
  }

  // The rhythm: how strongly the loudness around 250 Hz swings at each rate.
  const [thumps, moment] = [await octave(250), rate / 200];
  const loud = [];
  for (let at = 0; at + moment <= thumps.length; at += moment) {
    loud.push(Math.sqrt(thumps.subarray(at, at + moment).reduce((sum, v) => sum + v * v, 0)));
  }
  const mean = loud.reduce((sum, v) => sum + v, 0) / loud.length;
  const swingAt = hertz => {
    let [along, across] = [0, 0];
    loud.forEach((v, i) => {
      const angle = (2 * Math.PI * hertz * i) / 200;
      along += (v - mean) * Math.cos(angle);
      across += (v - mean) * Math.sin(angle);
    });
    return Math.hypot(along, across);
  };
  let rhythm = 0;
  for (let hertz = 1; hertz < 60; hertz += 0.1) {
    rhythm = swingAt(hertz) > swingAt(rhythm) ? hertz : rhythm;
  }
  // The share of the sound from 90 to 700 Hz that lies on multiples of the turning rate.
  const steady = part => {
    const tone = hertz => {
      let [along, across] = [0, 0];
      part.forEach((v, i) => {
        const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / part.length);
        const angle = (2 * Math.PI * hertz * i) / (rate / 24);
        along += v * window * Math.cos(angle);
        across += v * window * Math.sin(angle);
      });
      return along ** 2 + across ** 2;
    };
    let [on, all] = [0, 0];
    for (let hertz = 90; hertz < 700; hertz += 0.25) {
      const strength = tone(hertz);
      const times = (hertz * 60) / turns;
      all += strength;
      on += Math.abs(times - Math.round(times)) * (turns / 60) < 0.8 ? strength : 0;
    }
    return on / all;
  };
  // Every 24th sample is enough below 1000 Hz, once the higher notes are gone.
  const thin = async () => {
    const filtering = new OfflineAudioContext(1, whole.length, rate);
    const source = filtering.createBufferSource();
    source.buffer = whole;
    let end = source;
    for (let i = 0; i < 4; i++) {
      const filter = filtering.createBiquadFilter();
      filter.frequency.value = 750;
      end = end.connect(filter);
    }
    end.connect(filtering.destination);
    source.start();
    const all = (await filtering.startRendering()).getChannelData(0).subarray(from * rate);
    return all.filter((_, i) => i % 24 === 0);
  };
  return { octaves, rhythm, steady: turns ? steady(await thin()) : 0 };
}

/** Whether a rhythm is a rate or a small multiple of it. A compressor has more than one stroke in a turn. */
const keepsTo = (rhythm, rate) =>
  [1, 2, 3].some(times => Math.abs(rhythm - rate * times) < 0.15 * times);

export async function air({ open, check }) {
  const page = await open();
  const listen = (vehicle, doing) => page.evaluate(heard, [vehicle, doing]);

  for (const [name, vehicle, engineSpeed, turns] of [
    ['with a motor, beside an engine at idle', EMD, 300, 1100],
    ['with a motor, beside an engine at full speed', EMD, 900, 1100],
    ['turned by an engine at idle', RAILCAR, 600, 600],
    ['driven by steam', STEAM, 0, 88],
  ]) {
    const pumping = await listen(vehicle, { engineSpeed, compressor: 1, turns });
    const resting = await listen(vehicle, { engineSpeed });
    if (vehicle === STEAM) {
      check(
        keepsTo(pumping.rhythm, turns / 60),
        `a compressor ${name} beats ${pumping.rhythm.toFixed(1)} times a second at ${turns} turns a minute`,
      );
    } else {
      check(
        pumping.steady > SOUND,
        `a compressor ${name} runs evenly at ${turns} turns a minute: ${Math.round(pumping.steady * 100)} % of it is steady tones`,
      );
    }
    const louder = pumping.octaves[250] - resting.octaves[250];
    check(louder > 10, `a compressor ${name} is silent when the reservoir is full`);
  }

  const release = await listen(EMD, { fall: 40000 });
  const slow = await listen(EMD, { fall: 10000 });
  const still = await listen(EMD, {});
  const off = Object.entries(PLATFORM).map(([hertz, level]) =>
    Math.abs(release.octaves[hertz] - release.octaves[8000] - level),
  );
  check(
    Math.max(...off) < 3,
    `a brake that releases has the notes of the recording, within ${Math.max(...off).toFixed(1)} dB`,
  );
  check(
    release.octaves[8000] > slow.octaves[8000] + 3 && slow.octaves[8000] > still.octaves[8000] + 10,
    'the faster a brake releases, the louder its air, and brakes that hold are silent',
  );
  const emergency = await listen(EMD, { pipeFall: 60000 });
  const service = await listen(EMD, { pipeFall: 12000 });
  check(
    emergency.octaves[2000] > service.octaves[2000] + 3,
    'the brake pipe is heard to empty faster in an emergency than in service braking',
  );
}
