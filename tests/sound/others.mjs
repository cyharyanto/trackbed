// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The other locomotives. One of another train passes at 25 m/s while the listener rides in a silent train that stands still.

export async function others({ open, check }) {
  const page = await open();
  const id = 1002;
  const [coming, going, near, far, left] = await page.evaluate(async id => {
    const { Sound } = await import('/sound.js');
    const { voicesFor } = await import('/voices.js');
    const { sounds } = await (await fetch('/content/index.json')).json();
    const revs = [300, 900];
    const voice = voicesFor({ revs, watts: 3e6 }, false, sounds).engine;
    const state = { speed: 0, engineSpeed: 0, force: 0, brakePipe: 5e5 };
    const still = {
      radius: 0.5,
      travelled: 0,
      exhaust: 0,
      safety: 0,
      cocks: 0,
      inTunnel: false,
      curve: 0,
      cars: [],
    };
    const render = async (rate, seconds, others) => {
      const c = new OfflineAudioContext(1, rate * seconds, rate);
      const sound = new Sound(c);
      await sound.setVoices(voicesFor({ power: 'electric' }, false, sounds));
      await Promise.all(sound.library.loops(voice, revs));
      const step = t => sound.update(state, { ...still, others: others(t) });
      step(0);
      await new Promise(r => setTimeout(r, 50));
      for (let t = 0.02; t < seconds; t += 0.02) {
        c.suspend(t).then(() => {
          step(t);
          c.resume();
        });
      }
      const began = performance.now();
      const d = (await c.startRendering()).getChannelData(0);
      return [d, (performance.now() - began) / 1000 / seconds];
    };
    const engine = { ...still, voice, revs, engineSpeed: 900, force: 160000 };
    const rate = 8000;
    const [d] = await render(rate, 24, t => {
      const x = 25 * (t - 11);
      const away = Math.hypot(12, x);
      return t < 21 ? [{ ...engine, id, away, side: 0, point: [x, 0, 12], passing: true }] : [];
    });
    const heard = from => {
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
    const level = (a, b) => {
      let e = 0;
      for (let i = Math.round(a * rate); i < b * rate; i++) {
        e += d[i] ** 2;
      }
      return 10 * Math.log10(e / (b - a) / rate + 1e-12);
    };
    return [heard(3), heard(17), level(10.5, 11.5), level(2, 4), level(22.5, 23.5)];
  }, id);
  const own = 900 * (1 + (((id * 0.618034) % 1) - 0.5) * 0.012);
  const want = [(own * 343) / 318, (own * 343) / 368];
  check(
    Math.abs(coming / want[0] - 1) < 0.004 && Math.abs(going / want[1] - 1) < 0.004,
    `another train passes: its engine sounds like ${coming} and then ${going}, where ${want.map(Math.round).join(' and ')} are right`,
  );
  check(
    near > far + 6 && left < far - 15,
    `another train passes: ${far.toFixed(0)} dB far away, ${near.toFixed(0)} beside it, ${left.toFixed(0)} when it has gone`,
  );
}
