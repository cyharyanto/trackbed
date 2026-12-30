// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// A diesel and a steam engine at rest, at work and coasting, with horn and whistle, written to files to listen to.

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

// eslint-disable-next-line max-lines-per-function -- TODO: It runs inside the page as one piece, so it cannot call functions of this file. Put its measuring tools in a module that the page can import.
export async function drives({ open, check, out }) {
  const page = await open();
  for (const steam of [false, true]) {
    const result = await page.evaluate(async steam => {
      const { Sound } = await import('/sound.js');
      const { voicesFor } = await import('/voices.js');
      const { sounds } = await (await fetch('/content/index.json')).json();
      const rate = 24000;
      const seconds = 40;
      const c = new OfflineAudioContext(1, rate * seconds, rate);
      const sound = new Sound(c);
      await sound.setVoices(
        voicesFor(steam ? { power: 'steam' } : { revs: [300, 900], watts: 1.49e6 }, false, sounds),
        [300, 900],
      );
      let speed = 0;
      let travelled = 0;
      const step = t => {
        const work = t < 6 ? 0 : t < 24 ? Math.min(1, (t - 6) / 4) : 0.1;
        speed += 0.05 * (t > 6 && t < 24 ? 0.75 : 0);
        travelled += speed * 0.05;
        sound.update(
          {
            speed,
            engineSpeed: steam ? 0 : 300 + work * 600,
            force: work * 160000,
            brakePipe: 500000,
          },
          { radius: 0.7, travelled, exhaust: work, safety: 0, cocks: 0, inTunnel: false, curve: 0 },
        );
        if (Math.abs(t - 32) < 0.02) {
          sound.blow(true);
        }
        if (Math.abs(t - 35) < 0.02) {
          sound.blow(false);
        }
      };
      for (let i = 1; i < seconds * 20; i++) {
        c.suspend(i / 20).then(() => {
          step(i / 20);
          c.resume();
        });
      }
      step(0);
      const data = (await c.startRendering()).getChannelData(0);
      const level = (a, b) => {
        let e = 0;
        for (let i = a * rate; i < b * rate; i++) {
          e += data[i] ** 2;
        }
        return 10 * Math.log10(e / (b - a) / rate + 1e-12);
      };
      // The loudest single tone between 250 and 1500 Hz.
      const tone = (a, b) => {
        let best = 0;
        let all = 0;
        for (let f = 250; f < 1500; f += 4) {
          let re = 0;
          let im = 0;
          for (let i = a * rate; i < b * rate; i += 4) {
            re += data[i] * Math.cos((6.28318 * f * i) / rate);
            im += data[i] * Math.sin((6.28318 * f * i) / rate);
          }
          const p = re * re + im * im;
          all += p;
          best = Math.max(best, p);
        }
        return (best / all) * 313;
      };
      let peak = 0;
      let bad = 0;
      const bytes = new Uint8Array(
        new Int16Array(data.length).map((_, i) => {
          if (!Number.isFinite(data[i])) {
            bad++;
          }
          peak = Math.max(peak, Math.abs(data[i]));
          return Math.max(-1, Math.min(1, data[i])) * 32767;
        }).buffer,
      );
      let text = '';
      for (let i = 0; i < bytes.length; i += 32768) {
        text += String.fromCharCode(...bytes.subarray(i, i + 32768));
      }
      return {
        tapes:
          Object.keys(sound.main.tapes).length +
          (sound.main.beats.recording ? 1 : 0) +
          (sound.cars.tapes ? 1 : 0),
        rest: level(2, 5),
        work: level(16, 23),
        coast: level(27, 31),
        call: level(33, 34.5),
        callTone: tone(33, 34),
        coastTone: tone(29, 30),
        peak,
        bad,
        data: btoa(text),
      };
    }, steam);
    const name = steam ? 'steam' : 'diesel';
    const { data, ...numbers } = result;
    const pcm = Buffer.from(data, 'base64');
    const head = Buffer.alloc(44);
    head.write('RIFF', 0);
    head.writeUInt32LE(36 + pcm.length, 4);
    head.write('WAVEfmt ', 8);
    head.writeUInt32LE(16, 16);
    head.writeUInt16LE(1, 20);
    head.writeUInt16LE(1, 22);
    head.writeUInt32LE(24000, 24);
    head.writeUInt32LE(48000, 28);
    head.writeUInt16LE(2, 32);
    head.writeUInt16LE(16, 34);
    head.write('data', 36);
    head.writeUInt32LE(pcm.length, 40);
    writeFileSync(join(out, `${name}.wav`), Buffer.concat([head, pcm]));
    const say = Object.entries(numbers)
      .map(([k, v]) => `${k} ${+v.toFixed(2)}`)
      .join(', ');
    check(numbers.tapes === 3, `${name}: its three recordings are there`);
    check(!numbers.bad && numbers.peak < 1, `${name}: nothing clips`);
    check(numbers.work > numbers.rest + 3, `${name}: work is louder than rest`);
    check(
      numbers.callTone > numbers.coastTone * 2,
      `${name}: the ${steam ? 'whistle' : 'horn'} is heard over the train`,
    );
    console.log(`       ${say}`);
  }
}
