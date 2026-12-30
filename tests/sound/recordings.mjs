// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The generator against the numbers that were measured in recordings.

export async function measured({ open, check }) {
  const page = await open();
  // The generator against the numbers it was given: the strongest lines, and the bands, in decibels.
  for (const [ge, x, name] of [
    [false, 0, 'EMD, 16 cylinders, idle'],
    [false, 1, 'EMD, 16 cylinders, full speed'],
    [true, 0, 'GE 7FDL-8, idle'],
    [true, 1, 'GE 7FDL-8, full speed'],
  ]) {
    const [line, band, off] = await page.evaluate(
      async ([ge, x]) => {
        const { running, BANDS } = await import('/engine-sound.js');
        const { resolve } = await import('/voices.js');
        const { sounds } = await (await fetch('/content/index.json')).json();
        const rate = 24000;
        const kind = resolve(ge ? 'ge-7fdl-8' : 'emd-16', sounds);
        const HEARD = kind.heard;
        const revs = ge ? [450, 1050] : [300, 900];
        const rpm = revs[x];
        const length = rate * 6;
        const row = x * 2;
        const mix = async f => {
          const c = new OfflineAudioContext(1, length, rate);
          for (const loop of (mix.loops ??= running(kind, revs, rpm))) {
            const s = c.createBufferSource();
            const buffer = c.createBuffer(1, loop.length, rate);
            buffer.copyToChannel(loop, 0);
            s.buffer = buffer;
            s.loop = true;
            let n = s;
            if (f) {
              for (let q = 0; q < 2; q++) {
                const w = c.createBiquadFilter();
                w.type = 'bandpass';
                w.frequency.value = f;
                w.Q.value = 2.2;
                n.connect(w);
                n = w;
              }
            }
            n.connect(c.destination);
            s.start();
          }
          return (await c.startRendering()).getChannelData(0);
        };
        const power = d => {
          let e = 0;
          for (const v of d) {
            e += v * v;
          }
          return e / d.length;
        };
        const all = await mix(0);
        const whole = power(all);
        const db = v => 10 * Math.log10(v);
        const order = k => {
          const n = 2 * rate;
          let sum = 0;
          for (let at = 0; at < length; at += n) {
            let re = 0;
            let im = 0;
            for (let i = 0; i < n; i++) {
              const w = all[at + i] * (1 - Math.cos((2 * Math.PI * i) / n));
              const a = (((2 * Math.PI * rpm) / (ge ? 120 : 60)) * k * i) / rate;
              re += w * Math.cos(a);
              im += w * Math.sin(a);
            }
            sum += ((re * re + im * im) / n / n) * 2;
          }
          return sum / 3;
        };
        const bands = [];
        for (let b = 3; b < BANDS.length - 1; b++) {
          bands.push(db(power(await mix(BANDS[b])) / whole) - HEARD.noise[row][b]);
        }
        const strong = HEARD.lines[row]
          .map((level, k) => [level, k + 1])
          .filter(([, k]) => (k * rpm) / (ge ? 120 : 60) > 62 || !ge)
          .sort((a, b) => b[0] - a[0])
          .slice(0, 4);
        return [
          strong.reduce((sum, [level, k]) => sum + Math.abs(db(order(k) / whole) - level), 0) / 4,
          bands.reduce((a, b) => a + Math.abs(b), 0) / bands.length,
          bands.map(Math.round).join(' '),
        ];
      },
      [ge, x],
    );
    check(
      line < 4 && band < 3.5,
      `${name}: the four main lines are ${line.toFixed(1)} dB and the bands ${band.toFixed(1)} dB from the recordings (${off})`,
    );
  }
}
