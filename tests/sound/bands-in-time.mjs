// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// An engine must not swell and fade a few times a cycle in any band of hearing. The whole sound can be steady while one band swells and another
// fades: they cancel in the sum, but the ear hears each band for itself. Nor may one note stand far above its neighbours, or the hiss rattle with
// the firing. All is measured in the sound of the page beside the track, with every part of the engine in it.

const SLOW = 7; // times a cycle. Faster ones in the low notes are the pulses of the engine itself
const FIRING = 16; // cylinders, so times a cycle
const WATCHED = [
  { band: 90, times: SLOW },
  { band: 180, times: SLOW },
  { band: 355, times: SLOW },
  { band: 710, times: SLOW },
  { band: 2800, times: FIRING },
];
const SPEEDS = [450, 750, 1050]; // turns a minute
// Of the mean power. In a recording of an NR class locomotive at idle the worst is 0.33, once a turn in the hiss. When a listener complained, it was
// 0.79 in the low notes, and later 0.67 in the hiss.
const MOST_SWELL = 0.45;
const MOST_ABOVE = 12; // decibels. It was 20 when a listener found the firing note too loud

/** The engine at one speed, as heard beside the track: how its bands swell, and how far its firing note stands out. Runs in the page. */
async function heard([name, revs, rpm, watched, firing]) {
  const { Sound } = await import('/sound.js');
  const { voicesFor } = await import('/voices.js');
  const { sounds } = await (await fetch('/content/index.json')).json();
  const rate = 24000;
  const settle = 3 * rate;
  const length = 6 * rate;

  const engine = async () => {
    const context = new OfflineAudioContext(1, settle + length, rate);
    const sound = new Sound(context);
    await sound.setVoices(
      voicesFor({ revs, watts: 3e6, sound: { engine: name } }, false, sounds),
      revs,
    );
    const force = ((rpm - revs[0]) / (revs[1] - revs[0])) * 300000;
    const place = {
      radius: 0.5,
      travelled: 0,
      exhaust: 0,
      safety: 0,
      cocks: 0,
      curve: 0,
      away: 14,
    };
    const update = () =>
      sound.update(
        { speed: 0, engineSpeed: rpm, force, brakePipe: 5e5 },
        { ...place, inTunnel: false, inside: false, beside: false },
      );
    update();
    for (let t = 0.1; t < (settle + length) / rate; t += 0.1) {
      context.suspend(t).then(() => {
        update();
        context.resume();
      });
    }
    return context.startRendering();
  };

  const inBand = async (sound, frequency) => {
    const context = new OfflineAudioContext(1, sound.length, rate);
    const source = context.createBufferSource();
    source.buffer = sound;
    let end = source;
    for (let i = 0; i < 2; i++) {
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = frequency;
      filter.Q.value = 1.6;
      end = end.connect(filter);
    }
    end.connect(context.destination);
    source.start();
    return (await context.startRendering()).getChannelData(0);
  };

  const powerOverTime = (sound, frequency) => {
    const follow = 1 - Math.exp((-2 * Math.PI * Math.min(0.7 * frequency, 220)) / rate);
    let power = 0;
    return sound.map(v => (power += follow * (v * v - power))).subarray(settle);
  };

  /** How strong one frequency is in a curve. */
  const strength = (curve, frequency) => {
    let re = 0;
    let im = 0;
    curve.forEach((v, i) => {
      const window = ((1 - Math.cos((2 * Math.PI * i) / length)) * 2) / length;
      const turn = (2 * Math.PI * frequency * i) / rate;
      re += v * window * Math.cos(turn);
      im += v * window * Math.sin(turn);
    });
    return Math.hypot(re, im);
  };

  const sound = await engine();
  const cycles = rpm / 120;
  const swells = [];
  for (const { band, times: most } of watched) {
    const curve = powerOverTime(await inBand(sound, band), band);
    const mean = curve.reduce((sum, v) => sum + v, 0) / length;
    const around = curve.map(v => v / mean - 1);
    for (let times = 1; times <= most; times++) {
      swells.push({ rpm, band, times, much: strength(around, cycles * times) });
    }
  }
  const steady = sound.getChannelData(0).subarray(settle);
  const near = Array.from({ length: 17 }, (_, i) => firing - 8 + i).filter(k => k !== firing);
  const others = near.map(k => strength(steady, k * cycles)).sort((a, b) => b - a);
  const above = 20 * Math.log10(strength(steady, firing * cycles) / others[3]);
  return { worst: swells.sort((a, b) => b.much - a.much)[0], above };
}

export async function bandsInTime({ open, check }) {
  const page = await open();
  const found = [];
  for (const rpm of SPEEDS) {
    found.push(await page.evaluate(heard, ['ge-7fdl-16', [450, 1050], rpm, WATCHED, FIRING]));
  }
  const { much, rpm, band, times } = found
    .map(({ worst }) => worst)
    .sort((a, b) => b.much - a.much)[0];
  check(
    much < MOST_SWELL,
    `GE 7FDL-16: no bands in time: at worst ${much.toFixed(2)} of the mean, ${times} times a cycle around ${band} Hz at ${rpm} turns a minute`,
  );
  const above = Math.max(...found.map(one => one.above));
  check(
    above < MOST_ABOVE,
    `GE 7FDL-16: the firing note stands ${above.toFixed(0)} dB above the notes around it`,
  );
}
