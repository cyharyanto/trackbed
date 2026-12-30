#!/usr/bin/env node
// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Cuts short pieces from open recordings into web/sounds/. The recordings are fetched into artifacts/sounds/ once.
//
//   node tools/make-sounds.mjs
//
// It decodes with the Chrome on this computer. The pieces are kept in Git because a build must not need a browser.
// Name every recording in CREDITS.md. Only CC0, public domain and CC BY 4.0 may be used.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openBrowser } from '../tests/browser.mjs';
import { root } from './lib/engine.mjs';

const from = 'https://upload.wikimedia.org/wikipedia/commons/';
const works = {
  horn: { url: 'f/f3/Nathan_P5.ogg', start: 9.7, end: 11.7 },
  whistle: { url: '5/51/WWS_SteamWhistle.ogg', start: 1.6, end: 3.5, low: 300 },
  diesel: {
    url: 'd/d7/WWS_Locomotive664-11882118220REAGAN8221.ogg',
    start: 29,
    end: 35,
    even: true,
  },
  roll: {
    url: 'd/d7/WWS_Locomotive664-11882118220REAGAN8221.ogg',
    start: 45.5,
    end: 50.5,
    even: true,
  },
  chuff: { url: '6/6c/Steam_engine.ogg', start: 34, end: 39, beats: 6, low: 110 },
};

const cache = join(root, 'artifacts', 'sounds');
const out = join(root, 'web', 'sounds');
mkdirSync(cache, { recursive: true });
mkdirSync(out, { recursive: true });
for (const { url } of Object.values(works)) {
  const file = join(cache, url.split('/').at(-1));
  if (existsSync(file)) {
    continue;
  }
  const reply = await fetch(from + url, {
    headers: { 'User-Agent': 'Trackbed/0.1 (open-source railway simulator)' },
  });
  if (!reply.ok) {
    throw new Error(`${url}: ${reply.status}`);
  }
  writeFileSync(file, Buffer.from(await reply.arrayBuffer()));
  await new Promise(done => setTimeout(done, 4000));
}

const { context, close } = await openBrowser();
const page = await context.newPage();
try {
  for (const [name, work] of Object.entries(works)) {
    const made = await page.evaluate(
      async ([work, data]) => {
        const rate = 24000;
        const raw = await new OfflineAudioContext(1, 1, rate).decodeAudioData(
          Uint8Array.from(atob(data), c => c.charCodeAt(0)).buffer,
        );
        const fade = work.beats ? 0 : 0.35;
        // One channel, without the rumble below what the piece is for.
        const c = new OfflineAudioContext(
          1,
          Math.round((work.end - work.start + fade) * rate),
          rate,
        );
        const source = c.createBufferSource();
        const cut = c.createBiquadFilter();
        source.buffer = raw;
        cut.type = 'highpass';
        cut.frequency.value = work.low ?? 35;
        source.connect(cut).connect(c.destination);
        source.start(0, work.start);
        let d = (await c.startRendering()).getChannelData(0);
        const loud = (at, half) => {
          let e = 0;
          let n = 0;
          for (let i = Math.max(0, at - half); i < Math.min(d.length, at + half); i++) {
            e += d[i] * d[i];
            n++;
          }
          return Math.sqrt(e / n) + 1e-5;
        };
        if (work.even) {
          const step = 600;
          const levels = [];
          for (let i = 0; i <= d.length + step; i += step) {
            levels.push(loud(Math.min(i, d.length - 1), rate * 0.5));
          }
          d = d.map((v, i) => {
            const k = (i / step) | 0;
            const f = i / step - k;
            return v / (levels[k] * (1 - f) + levels[k + 1] * f);
          });
        }
        let result;
        let marks = [];
        if (work.beats) {
          // Every beat begins with a sharp rise. The clearest are kept, one after another.
          const hop = 120;
          const rise = [];
          for (let i = 1200; i < d.length - 7200; i += hop) {
            rise.push([loud(i + 600, 600) / loud(i - 600, 600), i]);
          }
          const chosen = [];
          for (const beat of rise.sort((a, b) => b[0] - a[0])) {
            if (
              chosen.length < work.beats &&
              chosen.every(other => Math.abs(other[1] - beat[1]) > 4000)
            ) {
              chosen.push(beat);
            }
          }
          const long = 6000;
          result = new Float32Array(long * chosen.length);
          marks = chosen.map(([strength]) => +strength.toFixed(2));
          chosen.forEach(([, at], n) => {
            for (let i = 0; i < long; i++) {
              result[n * long + i] =
                d[at - 120 + i] *
                Math.min(1, i / 120) *
                Math.exp(-i / 1900) *
                Math.min(1, (long - i) / 600);
            }
          });
        } else {
          // The end runs into the start, so that the loop has no seam.
          const over = Math.round(fade * rate);
          const long = d.length - over;
          result = d.slice(0, long);
          for (let i = 0; i < over; i++) {
            const f = i / over;
            result[i] =
              d[i] * Math.sin((f * Math.PI) / 2) + d[long + i] * Math.cos((f * Math.PI) / 2);
          }
        }
        let e = 0;
        let peak = 0;
        for (const v of result) {
          e += v * v;
          peak = Math.max(peak, Math.abs(v));
        }
        const gain = Math.min(0.14 / Math.sqrt(e / result.length), 0.97 / peak);
        // Eight bits to a sample, on the curve that telephones use. Every browser reads it.
        const bytes = Array.from(result, v => {
          let s = Math.round(v * gain * 32635);
          const sign = s < 0 ? 0x80 : 0;
          s = Math.min(32635, Math.abs(s)) + 132;
          const power = Math.max(0, 31 - Math.clz32(s) - 7);
          return ~(sign | (power << 4) | ((s >> (power + 3)) & 15)) & 255;
        });
        return { rate, bytes, marks, seconds: result.length / rate };
      },
      [work, readFileSync(join(cache, work.url.split('/').at(-1))).toString('base64')],
    );
    const head = Buffer.alloc(44);
    head.write('RIFF', 0);
    head.writeUInt32LE(36 + made.bytes.length, 4);
    head.write('WAVEfmt ', 8);
    head.writeUInt32LE(16, 16);
    head.writeUInt16LE(7, 20);
    head.writeUInt16LE(1, 22);
    head.writeUInt32LE(made.rate, 24);
    head.writeUInt32LE(made.rate, 28);
    head.writeUInt16LE(1, 32);
    head.writeUInt16LE(8, 34);
    head.write('data', 36);
    head.writeUInt32LE(made.bytes.length, 40);
    writeFileSync(join(out, `${name}.wav`), Buffer.concat([head, Buffer.from(made.bytes)]));
    console.log(
      `${name}: ${made.seconds.toFixed(2)} s, ${(made.bytes.length / 1024).toFixed(0)} KB ${made.marks}`,
    );
  }
} finally {
  await close();
}
