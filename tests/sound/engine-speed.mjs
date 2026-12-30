// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The revs that are heard are those of the engine.

export async function revs({ open, check }) {
  const page = await open();
  for (const [name, revs, watts, small, speeds] of [
    ['EMD, 8 cylinders', [300, 900], 1.49e6, false, [300, 420, 650, 900]],
    ['GE 7FDL-8', [450, 1050], 1.5e6, false, [450, 700, 1050]],
    ['GE 7FDL-16', [450, 1050], 3e6, false, [450, 700, 1050]],
    ['railcar', [400, 1500], 7.8e5, false, [400, 900, 1500]],
    ['small diesel', [600, 1800], 2e4, true, [600, 1200]],
  ]) {
    const heard = await page.evaluate(
      async ([revs, watts, small, speeds]) => {
        const { Sound } = await import('/sound.js');
        const { voicesFor } = await import('/voices.js');
        const { sounds } = await (await fetch('/content/index.json')).json();
        const rate = 8000;
        const out = [];
        for (const engineSpeed of speeds) {
          const c = new OfflineAudioContext(1, rate * 14, rate);
          const sound = new Sound(c);
          await sound.setVoices(voicesFor({ revs, watts }, small, sounds), revs);
          sound.update(
            { speed: 0, engineSpeed, force: 80000, brakePipe: 500000 },
            {
              radius: 0.5,
              travelled: 0,
              exhaust: 0,
              safety: 0,
              cocks: 0,
              inTunnel: false,
              curve: 0,
            },
          );
          const d = (await c.startRendering()).getChannelData(0);
          const n = 4 * rate;
          const turns = 2 / voicesFor({ revs, watts }, small, sounds).engine.engine.strokes;
          const window = Float64Array.from(
            { length: n },
            (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n),
          );
          // Three stretches of four seconds. Every sample counts: with every other one left out, the hiss above 2 kHz folds down onto the lines.
          const power = f => {
            const cr = Math.cos((2 * Math.PI * f) / rate);
            const ci = Math.sin((2 * Math.PI * f) / rate);
            let sum = 0;
            for (let part = 0; part < 3; part++) {
              let re = 0;
              let im = 0;
              let u = 1;
              let v = 0;
              for (let i = 0; i < n; i++) {
                const w = d[2 * rate + part * n + i - 1] * window[i];
                re += w * u;
                im += w * v;
                const s = u * cr - v * ci;
                v = u * ci + v * cr;
                u = s;
              }
              sum += re * re + im * im;
            }
            return sum / 12;
          };
          const P = Float64Array.from({ length: 1700 }, (_, q) => power(20 + q * 0.2));
          const at = f => {
            const q = (f - 20) / 0.2;
            const k = Math.floor(q);
            return k < 0 || k + 1 >= P.length
              ? 0
              : Math.log(1e-6 + P[k] * (1 - q + k) + P[k + 1] * (q - k));
          };
          let best = [-1e9, 0];
          for (let rpm = engineSpeed * 0.75; rpm < engineSpeed * 1.33; rpm += 1) {
            const line = (rpm / 60) * turns;
            let sum = 0;
            let many = 0;
            for (let k = Math.ceil(25 / line); k * line < 340; k++) {
              sum += at(k * line) - at((k + 0.5) * line);
              many++;
            }
            if (sum / many > best[0]) {
              best = [sum / many, rpm];
            }
          }
          out.push(best[1]);
        }
        return out;
      },
      [revs, watts, small, speeds],
    );
    check(
      heard.every((rpm, i) => Math.abs(rpm / speeds[i] - 1) < 0.02),
      `${name}: engine at ${speeds.join(', ')} a minute, heard at ${heard.map(Math.round).join(', ')}`,
    );
  }
}
