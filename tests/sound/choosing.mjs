// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// A vehicle's own file may change its sound. One that cannot be used is reported, and the sound that fits best is heard.

export async function choosing({ open, check }) {
  const page = await open();
  const out = await page.evaluate(async () => {
    const { voicesFor } = await import('/voices.js');
    const { sounds } = await (await fetch('/content/index.json')).json();
    const said = [];
    const diesel = { revs: [300, 900], watts: 3e6 };
    const choose = engine =>
      voicesFor({ ...diesel, sound: { engine } }, false, sounds, wrong => said.push(wrong)).engine;
    const own = choose({ like: 'emd-16', turbo: { song: 0.002 } });
    const named = choose('ge-7fdl-8');
    const plain = voicesFor(diesel, false, sounds).engine;
    const bad = ['no-such', 'steam', { like: 'emd-16', heard: { noise: [[1]] } }, 7].map(choose);
    return {
      own: own.turbo.song === 0.002 && own.turbo.geared === 375 && own.heard.lines.length === 3,
      named: named.engine.cylinders === 8,
      fallen: bad.every(sound => JSON.stringify(sound) === JSON.stringify(plain)),
      said,
    };
  });
  check(out.own && out.named, 'a file beside a vehicle can name a sound, or change a part of one');
  check(
    out.fallen && out.said.length === 4,
    `a file that cannot be used is reported, and another sound is heard (${out.said.join(' | ')})`,
  );
}
