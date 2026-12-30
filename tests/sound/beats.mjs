// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The harmonics of an engine must not beat harder, or faster, than those of the real one.

export async function beats({ open, check }) {
  const page = await open();
  // Harmonics that all peak at one moment give a hard beat once a cycle. In the recordings the loud moments of a GE are 2.1 to 2.3 times the mean and
  // it beats with 0.15 to 0.30 of the mean once a cycle. An SD70ACe at 490 turns a minute has 1.9 to 2.3. Here each is tried at the speeds it was recorded at. With
  // harmonics that peak together the generator gave 3 to 4 and 0.4 to 0.6.
  for (const [name, revs, watts, speeds] of [
    ['GE 7FDL-8', [450, 1050], 1.5e6, [620, 1050]],
    ['EMD, 16 cylinders', [300, 900], 3e6, [490]],
  ]) {
    const found = await page.evaluate(
      async ([revs, watts, speeds]) => {
        const { running, RATE } = await import('/engine-sound.js');
        const { voicesFor } = await import('/voices.js');
        const { sounds } = await (await fetch('/content/index.json')).json();
        const kind = voicesFor({ revs, watts }, false, sounds).engine;
        return speeds.map(rpm => {
          const [hum] = running(kind, revs, rpm);
          const n = 4 * RATE;
          const curve = new Float64Array(n);
          const k = 1 - Math.exp((-2 * Math.PI * 60) / RATE);
          let y = 0;
          let low = 0;
          let mean = 0;
          for (let i = -RATE; i < n; i++) {
            const v = hum[i + RATE];
            low += (1 - Math.exp((-2 * Math.PI * 60) / RATE)) * (v - low);
            y += k * (Math.abs(v - low) - y);
            if (i >= 0) {
              curve[i] = y;
              mean += y / n;
            }
          }
          let re = 0;
          let im = 0;
          const f = ((rpm / 60) * 2) / kind.engine.strokes;
          for (let i = 0; i < n; i++) {
            const w = ((curve[i] / mean - 1) * (1 - Math.cos((2 * Math.PI * i) / n)) * 2) / n;
            re += w * Math.cos((2 * Math.PI * f * i) / RATE);
            im += w * Math.sin((2 * Math.PI * f * i) / RATE);
          }
          return [curve.slice().sort()[(n * 0.98) | 0] / mean, Math.hypot(re, im)];
        });
      },
      [revs, watts, speeds],
    );
    check(
      found.every(([loud, beat]) => loud < 2.5 && beat < 0.32),
      `${name}: no hard beat: loud moments ${found.map(([loud]) => loud.toFixed(1)).join(' and ')} times the mean, once a cycle ${found.map(([, beat]) => beat.toFixed(2)).join(' and ')}`,
    );
  }
  // The harmonics of a GE above 250 Hz must not line up in a pattern either. In the recording nothing beats faster than 12 times a cycle by more than
  // a tenth. With starts in even steps of the square there was a beat of 0.31 at 17 times a cycle.
  const fast = await page.evaluate(async () => {
    const { running, RATE } = await import('/engine-sound.js');
    const { resolve } = await import('/voices.js');
    const { sounds } = await (await fetch('/content/index.json')).json();
    const n = 4 * RATE;
    const k = 1 - Math.exp((-2 * Math.PI * 300) / RATE);
    const q = 1 - Math.exp((-2 * Math.PI * 250) / RATE);
    return [620, 1050].map(rpm => {
      const [hum] = running(resolve('ge-7fdl-8', sounds), [450, 1050], rpm);
      const curve = new Float64Array(n);
      let l1 = 0;
      let l2 = 0;
      let y1 = 0;
      let y2 = 0;
      let mean = 0;
      for (let i = -RATE; i < n; i++) {
        const v = hum[i + RATE];
        l1 += k * (v - l1);
        l2 += k * (v - l1 - l2);
        y1 += q * (Math.abs(v - l1 - l2) - y1);
        y2 += q * (y1 - y2);
        if (i >= 0) {
          curve[i] = y2;
          mean += y2 / n;
        }
      }
      return Math.max(
        ...Array.from({ length: 12 }, (_, b) => {
          const f = (rpm / 120) * (b + 13);
          let re = 0;
          let im = 0;
          for (let i = 0; i < n; i++) {
            const w = ((curve[i] / mean - 1) * (1 - Math.cos((2 * Math.PI * i) / n)) * 2) / n;
            re += w * Math.cos((2 * Math.PI * f * i) / RATE);
            im += w * Math.sin((2 * Math.PI * f * i) / RATE);
          }
          return Math.hypot(re, im);
        }),
      );
    });
  });
  check(
    Math.max(...fast) < 0.2,
    `GE 7FDL-8: no fast beat in the upper harmonics: at most ${fast.map(v => v.toFixed(2)).join(' and ')}`,
  );
}
