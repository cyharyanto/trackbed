// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// An engine at 900 turns a minute passes 12 m away at 25 m/s, with frames that come unevenly. Its harmonics must be heard where physics puts them.

export async function passing({ open, check }) {
  const page = await open();
  const speed = 25;
  for (const beside of [true, false]) {
    const [coming, going] = await page.evaluate(
      async ([speed, beside]) => {
        const { Sound } = await import('/sound.js');
        const { voicesFor } = await import('/voices.js');
        const { sounds } = await (await fetch('/content/index.json')).json();
        const rate = 8000;
        const seconds = 22;
        const revs = [300, 900];
        const watts = 3e6;
        const c = new OfflineAudioContext(1, rate * seconds, rate);
        const sound = new Sound(c);
        await sound.setVoices(voicesFor({ revs, watts }, false, sounds), revs);
        const step = t => {
          const seen = t + (Math.random() - 0.5) * 0.004;
          const away = beside ? Math.hypot(12, speed * (seen - 11)) : 45;
          sound.update(
            { speed, engineSpeed: 900, force: 160000, brakePipe: 5e5 },
            {
              radius: 0.5,
              travelled: 0,
              exhaust: 0,
              safety: 0,
              cocks: 0,
              inTunnel: false,
              curve: 0,
              away,
              beside,
            },
          );
        };
        step(0);
        for (let t = 0.016; t < seconds; t += 0.012 + Math.random() * 0.012) {
          c.suspend(t).then(() => {
            step(t);
            c.resume();
          });
        }
        const d = (await c.startRendering()).getChannelData(0);
        const heard = from => {
          // The turns a minute whose harmonics, orders 4 to 12, are strongest together.
          const n = 3 * rate;
          const amount = f => {
            let re = 0;
            let im = 0;
            for (let i = 0; i < n; i++) {
              const w = d[from * rate + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
              const a = (2 * Math.PI * f * i) / rate;
              re += w * Math.cos(a);
              im += w * Math.sin(a);
            }
            return Math.hypot(re, im);
          };
          const F = Float64Array.from({ length: 1000 }, (_, q) => amount(45 + q * 0.16));
          let best = [0, 0];
          for (let turns = 780; turns < 1020; turns++) {
            let sum = 0;
            for (let k = 4; k <= 12; k++) {
              sum += F[Math.round(((turns / 60) * k - 45) / 0.16)];
            }
            if (sum > best[0]) {
              best = [sum, turns];
            }
          }
          return best[1];
        };
        return [heard(3), heard(17)];
      },
      [speed, beside],
    );
    const want = beside ? [(900 * 343) / (343 - speed), (900 * 343) / (343 + speed)] : [900, 900];
    check(
      Math.abs(coming / want[0] - 1) < 0.003 && Math.abs(going / want[1] - 1) < 0.003,
      `${beside ? 'passing by' : 'riding along'}: 900 turns a minute sound like ${coming} and then ${going}, where ${want.map(Math.round).join(' and ')} are right`,
    );
  }
}
