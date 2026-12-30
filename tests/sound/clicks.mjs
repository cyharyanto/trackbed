// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// A pure low tone passes by, with pictures that come unevenly and one that comes late. Whatever is heard above 2 kHz is a click: a jump in the delay.

export async function pure({ open, check }) {
  const page = await open();
  const [whole, clicks] = await page.evaluate(async () => {
    const { Place } = await import('/sound/place.js');
    const rate = 44100;
    const seconds = 20;
    const c = new OfflineAudioContext(1, rate * seconds, rate);
    const place = new Place(c, c.destination);
    const tone = c.createOscillator();
    tone.frequency.value = 105;
    tone.connect(place.input);
    tone.start();
    const step = t => {
      const x = 25 * (t - 10);
      place.at({ away: Math.hypot(12, x), side: 0, point: [x, 0, 12] }, [0, 0, 0], true, 45);
    };
    step(0);
    for (
      let t = 0.016;
      t < seconds;
      t += Math.abs(t - 7) < 0.01 ? 0.3 : 0.012 + Math.random() * 0.012
    ) {
      c.suspend(t).then(() => {
        step(t);
        c.resume();
      });
    }
    const audio = await c.startRendering();
    const o = new OfflineAudioContext(1, rate * seconds, rate);
    const s = o.createBufferSource();
    s.buffer = audio;
    let n = s;
    for (let k = 0; k < 4; k++) {
      const f = o.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = 2000;
      n.connect(f);
      n = f;
    }
    n.connect(o.destination);
    s.start();
    const peak = d =>
      d.subarray(rate, (seconds - 1) * rate).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    return [peak(audio.getChannelData(0)), peak((await o.startRendering()).getChannelData(0))];
  });
  const below = 20 * Math.log10(whole / clicks);
  // Some faint roughness is left where the train is nearest, about 60 dB below. With a delay that was set anew for each picture it was 7.
  check(
    below > 50,
    `a pure tone that passes by has no clicks: they are ${below.toFixed(0)} dB below it`,
  );
}
