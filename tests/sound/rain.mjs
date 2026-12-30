// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Rain against the recordings named in template/sounds/rain.json: outside it is pink noise, from which single drops stand out a little.

const THIRDS = Array.from({ length: 15 }, (_, i) => 200 * 2 ** (i / 3)); // hertz, up to 5 kHz

/** For each third of an octave its level, and how far the loudest hundredth of the moments stands above the usual one, in decibels. Runs in the page. */
async function heard([place, thirds]) {
  const { RainSound } = await import('/weather-sound.js');
  const { sounds } = await (await fetch('/content/index.json')).json();
  const rate = 48000;
  const [from, seconds] = [2, 8];
  const context = new OfflineAudioContext(1, rate * (from + seconds), rate);
  new RainSound(context, context.destination, sounds.rain).update(place);
  const rain = await context.startRendering();
  const decibels = power => 10 * Math.log10(power);

  const third = async frequency => {
    const filtering = new OfflineAudioContext(1, rain.length, rate);
    const source = filtering.createBufferSource();
    source.buffer = rain;
    let end = source;
    for (let i = 0; i < 2; i++) {
      const filter = filtering.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = frequency;
      filter.Q.value = 4.3;
      end = end.connect(filter);
    }
    end.connect(filtering.destination);
    source.start();
    return (await filtering.startRendering()).getChannelData(0).subarray(from * rate);
  };

  const out = [];
  for (const frequency of thirds) {
    const sound = await third(frequency);
    const moment = 0.004 * rate;
    const powers = [];
    for (let at = 0; at + moment <= sound.length; at += moment) {
      const part = sound.subarray(at, at + moment);
      powers.push(part.reduce((sum, v) => sum + v * v, 0) / moment);
    }
    powers.sort((a, b) => a - b);
    const at = share => powers[Math.floor(powers.length * share)];
    const mean = powers.reduce((sum, v) => sum + v, 0) / powers.length;
    out.push({ level: decibels(mean), drops: decibels(at(0.99) / at(0.5)) });
  }
  return out;
}

export async function rain({ open, check }) {
  const page = await open();
  const outside = await page.evaluate(heard, ['outside', THIRDS]);
  const levels = outside.map(({ level }) => level);
  const uneven = Math.max(...levels) - Math.min(...levels);
  check(
    uneven < 8,
    `rain outside is pink: its thirds of an octave differ by ${uneven.toFixed(1)} dB`,
  );
  const drops = outside.map(({ drops }) => drops);
  const [least, most] = [Math.min(...drops), Math.max(...drops)];
  check(
    least > 5 && most < 15,
    `drops stand out of the rain outside by ${least.toFixed(0)} to ${most.toFixed(0)} dB`,
  );
  const inside = (await page.evaluate(heard, ['inside', THIRDS])).map(({ level }) => level);
  const duller = inside[0] - inside.at(-1) - (levels[0] - levels.at(-1));
  check(
    duller > 10,
    `a roof takes the high notes of the rain: ${duller.toFixed(0)} dB less at 5 kHz`,
  );
}
