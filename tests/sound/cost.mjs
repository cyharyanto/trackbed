// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// What it costs: the driven engine at work with six cars, alone and with three more engines near. Measured when nothing else runs.

export async function cost({ open, check }) {
  const page = await open();
  const [one, four] = await page.evaluate(async () => {
    const { Sound, OTHERS } = await import('/sound.js');
    const { CARS } = await import('/sound/cars.js');
    const { voicesFor } = await import('/voices.js');
    const { sounds } = await (await fetch('/content/index.json')).json();
    const revs = [300, 900];
    const voices = voicesFor({ revs, watts: 3e6 }, false, sounds);
    const rate = 48000;
    const seconds = 10;
    const out = [];
    for (const many of [0, OTHERS]) {
      const c = new OfflineAudioContext(2, rate * seconds, rate);
      const sound = new Sound(c);
      await sound.setVoices(voices, revs);
      const doing = {
        radius: 0.5,
        travelled: 0,
        exhaust: 0,
        safety: 0,
        cocks: 0,
        engineSpeed: 900,
        force: 160000,
      };
      const step = t =>
        sound.update(
          { speed: 20, engineSpeed: 900, force: 160000, brakePipe: 5e5 },
          {
            ...doing,
            travelled: 20 * t,
            inTunnel: false,
            curve: 0,
            cars: Array.from({ length: CARS }, (_, id) => ({
              id,
              along: id * 16,
              away: 10 + id * 8,
              side: 0,
              point: [id * 16, 0, 8],
            })),
            others: Array.from({ length: many }, (_, i) => ({
              ...doing,
              id: i + 1,
              voice: voices.engine,
              revs,
              away: 20 + i * 18,
              side: 0,
              point: [20 + i * 18, 0, 0],
            })),
          },
        );
      step(0);
      await new Promise(r => setTimeout(r, 100));
      for (let t = 0.02; t < seconds; t += 0.02) {
        c.suspend(t).then(() => {
          step(t);
          c.resume();
        });
      }
      const began = performance.now();
      await c.startRendering();
      out.push((performance.now() - began) / 1000 / seconds);
    }
    return out;
  });
  check(
    four < 0.5,
    `the sound of one locomotive takes ${(one * 100).toFixed(0)} % of one processor thread, and of four ${(four * 100).toFixed(0)} %`,
  );
}
