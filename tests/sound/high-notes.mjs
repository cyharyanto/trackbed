// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// High notes and the hiss of the turbocharger, in the cab and beside the track.

// eslint-disable-next-line max-lines-per-function -- TODO: It runs inside the page as one piece, so it cannot call functions of this file. Put its measuring tools in a module that the page can import.
export async function highNotes({ open, check }) {
  const page = await open();
  // At full speed, then with the throttle just closed: the high notes belong under the engine. Outside they stay below the outdoor recordings, and
  // the turbocharger's hiss is there but faint.
  for (const [name, revs, watts, inside] of [
    ['GE', [450, 1050], 1.5e6, true],
    ['GE', [450, 1050], 1.5e6, false],
    ['EMD', [300, 900], 3e6, true],
    ['EMD', [300, 900], 3e6, false],
  ]) {
    const [full, closed, outdoors] = await page.evaluate(
      async ([revs, watts, inside]) => {
        const { Sound } = await import('/sound.js');
        const { BANDS } = await import('/engine-sound.js');
        const { voicesFor, resolve } = await import('/voices.js');
        const { sounds } = await (await fetch('/content/index.json')).json();
        const HEARD = resolve('emd-16', sounds).heard;
        const rate = 48000;
        const seconds = 21;
        const c = new OfflineAudioContext(1, rate * seconds, rate);
        const sound = new Sound(c);
        await sound.setVoices(voicesFor({ revs, watts }, false, sounds), revs);
        const step = t =>
          sound.update(
            {
              speed: 0,
              engineSpeed: revs[t < 16 ? 1 : 0],
              force: t < 16 ? 160000 : 0,
              brakePipe: 5e5,
            },
            {
              radius: 0.5,
              travelled: 0,
              exhaust: 0,
              safety: 0,
              cocks: 0,
              inTunnel: false,
              curve: 0,
              inside,
              away: inside ? 0 : 12,
            },
          );
        step(0);
        for (let t = 0.25; t < seconds; t += 0.25) {
          c.suspend(t).then(() => {
            step(t);
            c.resume();
          });
        }
        const all = await c.startRendering();
        const from = BANDS.indexOf(1000);
        const bands = BANDS.slice(from);
        const power = (d, a, b) => {
          let e = 0;
          for (let i = a * rate; i < b * rate; i++) {
            e += d[i] ** 2;
          }
          return e / (b - a) / rate;
        };
        const whole = power(all.getChannelData(0), 12, 15.5);
        const rows = await Promise.all(
          bands.map(async f => {
            const o = new OfflineAudioContext(1, rate * seconds, rate);
            const s = o.createBufferSource();
            s.buffer = all;
            let n = s;
            for (let q = 0; q < 2; q++) {
              const w = o.createBiquadFilter();
              w.type = 'bandpass';
              w.frequency.value = f;
              w.Q.value = 2.2;
              n.connect(w);
              n = w;
            }
            n.connect(o.destination);
            s.start();
            const d = (await o.startRendering()).getChannelData(0);
            return [
              [12, 15.5],
              [18, 20.5],
            ].map(([a, b]) => 10 * Math.log10(power(d, a, b) / whole));
          }),
        );
        return [rows.map(r => r[0]), rows.map(r => r[1]), HEARD.noise[2].slice(from)];
      },
      [revs, watts, inside],
    );
    const say = row => row.map(Math.round).join(' ');
    const hiss = row => (row[3] + row[4] + row[5]) / 3;
    const where = inside ? 'in the cab' : 'beside the track';
    const under = full.reduce((sum, v, i) => sum + outdoors[i] - v, 0) / full.length;
    if (!inside) {
      check(
        under > 6 && under < 22,
        `${name}, ${where}: from 1 to 8 kHz it is ${under.toFixed(1)} dB softer than the outdoor recordings (${say(full)} against ${say(outdoors)})`,
      );
    } else {
      check(
        hiss(full) > -42 && hiss(full) < -24,
        `${name}, ${where}: the high notes are there and faint (${say(full)})`,
      );
    }
    console.log(`       ${name}, ${where}, throttle just closed: ${say(closed)}`);
  }
}
