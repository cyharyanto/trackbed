// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Forty cars of 15 m roll past, their engine far ahead. The wheels are heard as long as there are cars, and the last one leaves to the right.

// eslint-disable-next-line max-lines-per-function -- TODO: It runs inside the page as one piece, so it cannot call functions of this file. Put its measuring tools in a module that the page can import.
export async function rolling({ open, check }) {
  const page = await open();
  const [before, middle, late, gone, left, right, beat, hissing] = await page.evaluate(async () => {
    const { Sound } = await import('/sound.js');
    const { CARS } = await import('/sound/cars.js');
    const { voicesFor } = await import('/voices.js');
    const { sounds } = await (await fetch('/content/index.json')).json();
    const rate = 16000;
    const seconds = 46;
    const speed = 20;
    const c = new OfflineAudioContext(2, rate * seconds, rate);
    const sound = new Sound(c);
    await sound.setVoices(voicesFor({ power: 'electric' }, false, sounds));
    // The engine passes at 5 s, the last car at 34 s.
    const step = t => {
      const all = Array.from({ length: 40 }, (_, id) => {
        const x = speed * (t - 5) - id * 15;
        const away = Math.hypot(12, x);
        return { id, along: id * 15, away, side: (x / away) * 0.8 };
      });
      const nearest = all.reduce((a, b) => (b.away < a.away ? b : a)).id;
      const first = Math.max(0, Math.min(40 - CARS, nearest - 3));
      sound.update(
        { speed, engineSpeed: 0, force: 0, brakePipe: 5e5 },
        {
          radius: 0.5,
          travelled: speed * t,
          exhaust: 0,
          safety: 0,
          cocks: 0,
          inTunnel: false,
          curve: 0,
          beside: true,
          away: all[0].away,
          side: all[0].side,
          cars: all.slice(first, first + CARS),
        },
      );
    };
    step(0);
    for (let i = 1; i < seconds * 30; i++) {
      c.suspend(i / 30).then(() => {
        step(i / 30);
        c.resume();
      });
    }
    const audio = await c.startRendering();
    const level = (a, b, ways = [0, 1]) => {
      let e = 0;
      for (const way of ways) {
        const d = audio.getChannelData(way);
        for (let i = Math.round(a * rate); i < b * rate; i++) {
          e += d[i] ** 2;
        }
      }
      return 10 * Math.log10(e / (b - a) / rate + 1e-12);
    };
    return [
      level(0, 1),
      level(12, 17),
      level(24, 29),
      level(42, 45),
      level(37, 40, [0]),
      level(37, 40, [1]),
      ...(await (async () => {
        // How far the knocks stand above the rolling between them, and how much of the whole lies above 2 kHz.
        const short = [];
        for (let t = 14; t < 28; t += 0.04) {
          short.push(level(t, t + 0.04));
        }
        short.sort((a, b) => a - b);
        const o = new OfflineAudioContext(2, rate * seconds, rate);
        const s = o.createBufferSource();
        const high = o.createBiquadFilter();
        s.buffer = audio;
        high.type = 'highpass';
        high.frequency.value = 2000;
        s.connect(high).connect(o.destination);
        s.start();
        const d = (await o.startRendering()).getChannelData(0);
        let e = 0;
        let all = 0;
        for (let i = 14 * rate; i < 28 * rate; i++) {
          e += d[i] ** 2;
          all += audio.getChannelData(0)[i] ** 2;
        }
        return [
          short[Math.floor(short.length * 0.93)] - short[Math.floor(short.length * 0.3)],
          10 * Math.log10(e / all),
        ];
      })()),
    ];
  });
  check(
    Math.abs(middle - late) < 3 && middle > before + 5 && middle > gone + 10,
    `wheels: ${before.toFixed(0)} dB before the train, ${middle.toFixed(0)} and ${late.toFixed(0)} while it passes, ${gone.toFixed(0)} when it has gone`,
  );
  check(
    beat > 4 && hissing < -18,
    `wheels: the knocks stand ${beat.toFixed(1)} dB above the rolling, and the part above 2 kHz is ${(-hissing).toFixed(0)} dB below the whole`,
  );
  check(
    right > left + 3,
    `wheels: the last car leaves to the right (left ${left.toFixed(0)}, right ${right.toFixed(0)} dB)`,
  );
}
