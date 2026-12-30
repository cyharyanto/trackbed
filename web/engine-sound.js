// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The sound of a diesel engine from its cylinders, strokes and speed. It takes a second or two to make, so the page has a worker do it. Every number that
// belongs to one kind of engine is content and comes with its sound: see voices.js.

// A sound gives its noise by BANDS, in Hz, and how much the noise rises and falls by SWELLS, times a turn (or a cycle, if the lines are the engine's own).
export const BANDS = [
  31, 63, 90, 125, 180, 250, 355, 500, 710, 1000, 1400, 2000, 2800, 4000, 5600, 8000,
];
export const SWELLS = [1, 2, 3, 4, 5, 6, 8, 16];
const between = (rows, x, half = 0.5) => {
  const at = x < half ? Math.max(0, x) / half : 1 + Math.min(1, (x - half) / (1 - half));
  const k = Math.min(1, Math.floor(at));
  const f = at - k;
  return rows[k].map((v, i) => v * (1 - f) + rows[k + 1][i] * f);
};
export const RATE = 24000;

// A microphone that loses the bass gives lines that are too weak. So the bass is estimated from the harmonic series: an order that falls below a certain
// note at one speed is taken from the next faster speed that lifts it above. Orders that are never above it stay as they were heard.
const clearLines = ({ lines, clear }) =>
  !clear
    ? lines
    : lines.map((row, r) =>
        row.map((level, k) => {
          const at = clear.revs.findIndex(
            (rpm, q) => q >= r && (rpm / 120) * (k + 1) >= clear.above,
          );
          return at > r ? Math.max(level, lines[at][k]) : level;
        }),
      );

// How much of one band is heard in another, and how much of a line. The bands were measured with filters that overlap.
const through = (f, band) => (1 + (2.2 * (f / band - band / f)) ** 2) ** -2;
function bandLevels(noise, sung) {
  const grid = Array.from({ length: 300 }, (_, i) => 15 * 800 ** (i / 299));
  const pass = BANDS.map(a =>
    BANDS.map(b => {
      let all = 0;
      let got = 0;
      for (const f of grid) {
        const s = through(f, b) * f;
        all += s;
        got += s * through(f, a);
      }
      return got / all;
    }),
  );
  const want = noise.map(db => 10 ** (db / 10));
  const hummed = BANDS.map(band => sung.reduce((sum, [f, p]) => sum + p * through(f, band), 0));
  const level = want.slice();
  for (let turn = 0; turn < 40; turn++) {
    const got = pass.map(
      (row, a) => hummed[a] + row.reduce((sum, share, b) => sum + share * level[b], 0),
    );
    for (let b = 0; b < level.length; b++) {
      level[b] = Math.max(want[b] * 0.03, level[b] * Math.sqrt(want[b] / got[b]));
    }
  }
  return level;
}

const SINE = Float32Array.from({ length: 4097 }, (_, i) => Math.sin((i / 4096) * 2 * Math.PI));
const wave = turns => SINE[((turns - Math.floor(turns)) * 4096) | 0];
const power = db => 10 ** (db / 20);

/** An engine at one speed, as two loops of unlike length, so that together they do not repeat: the hum, and the rushing air that breathes with it.
 * `revs` are its turns a minute at idle and at full speed. */
export function running(sound, [idle, most], rpm) {
  const { heard, body } = sound;
  const x = (rpm - idle) / Math.max(1, most - idle);
  const [lines, full, noise, swell] = [
    heard.lines,
    clearLines(heard),
    heard.noise,
    heard.swell,
  ].map(rows => between(rows, x, heard.half));
  const cycle = ((60 / rpm) * RATE * sound.engine.strokes) / 2;
  // The frame, hood and doors ring at notes of their own, whatever the engine does: [frequency, sharpness, strength].
  const ring = f =>
    body.frame.reduce(
      (sum, [own, sharp, strength]) => sum + strength / (1 + (2 * sharp * (f / own - 1)) ** 2),
      0,
    );
  const { hum, sung } = humOf(sound, { lines, full, cycle, ring });
  const { air, turns } = airOf(sound, { noise, swell, cycle, sung });
  knock(air, turns, sound, { once: RATE / cycle, ring });
  return [hum, air];
}

/** An empty loop of about so many seconds that holds a whole number of cycles, so that its end meets its start. */
function emptyLoop(seconds, cycle) {
  const cycles = Math.max(6, Math.round((seconds * RATE) / cycle));
  return { samples: new Float32Array(Math.round(cycles * cycle)), cycles };
}

/** The hum: the whole harmonic series of the engine. Also returns each line as it was measured: [frequency, power]. */
function humOf({ engine: { bank }, heard, series, body }, { lines, full, cycle, ring }) {
  const { samples, cycles } = emptyLoop(6.1, cycle);
  const n = samples.length;
  const steady = Float64Array.from(
    { length: n },
    (_, i) => (cycles * i) / n + 0.002 * wave((3 * i) / n) + 0.001 * wave((11 * i) / n),
  );
  const once = RATE / cycle;
  const last = Math.min(series.most, Math.floor(series.to / once));
  const sung = [];
  const add = (order, level, measured = level) => {
    sung.push([order * once, measured * measured]);
    addLine(samples, steady, order, level, heard.scatter);
  };
  for (let order = 1; order <= last; order++) {
    if (heard.own) {
      // The lines were measured on this very engine, by the cycle of two turns. Above the measured part the series goes on falling.
      const beyond = -47 - (order - 52) * 0.12 + (order % 12 === 0 ? 5 : 0);
      add(order, power(full[order - 1] ?? beyond), power(lines[order - 1] ?? beyond));
      continue;
    }
    // Where a harmonic meets a note of the frame, the frame sings with it. The measured lines have that in them already.
    const measured = order === bank || (bank === 8 && order <= 24);
    const sings = measured ? 1 : 1 + ring(order * once) * body.size;
    add(order, power(likelyLevel(order, bank, heard.single, lines)) * sings);
  }
  return { hum: samples, sung };
}

/** The level of a harmonic, in decibels, for an engine that was not measured itself. The lines are those of an engine with banks of eight, by the turn.
 * One bank of cylinders gives the strongest line: order eight of sixteen cylinders. Other engines have it where their own bank puts it. */
function likelyLevel(order, bank, single, lines) {
  // A cylinder with an exhaust to itself gives single thumps, whose harmonics fall slowly (assumed, not measured).
  if (single) {
    return Math.max(single[2], single[0] + single[1] * (order - 1));
  }
  const like = order / (bank / 8);
  // Above the measured part the series goes on falling, with every bank's push still standing out.
  if (like > 24) {
    return -27 - (like - 24) * 0.3 + (order % bank === 0 ? 5 : 0);
  }
  if (like < 1) {
    return lines[0];
  }
  if (Number.isInteger(like)) {
    return lines[like - 1];
  }
  const low = Math.floor(like) - 1;
  const f = like - 1 - low;
  return lines[low] * (1 - f) + lines[Math.min(23, low + 1)] * f;
}

/** Adds one harmonic to a loop. `steady` counts the cycles at each sample. */
function addLine(samples, steady, order, level, scatter) {
  const n = samples.length;
  // The same start at every speed, so that two loops mixed on the way from one speed to the next add up and never cancel.
  // The start grows with the square of the order. In plain steps of the order it would be the same delay for all, and every line would peak at one
  // moment: a hard beat once a cycle. Spread like this, a GE 7FDL-8 beats as strongly as the measured one.
  // Its steps still make a pattern of 17 small beats a cycle, which is heard once the upper harmonics are strong. So a sound may give a number of its own
  // to scatter the starts by, found by trying thousands against the loudness curve of the real engine.
  const thrown = Math.sin(order * 12.9898 + scatter) * 43758.5453;
  const start = scatter ? thrown - Math.floor(thrown) : (order * order * 0.618034) % 1;
  const ways = [2, 5, 9].map(k => [k, Math.random()]);
  // No two strokes burn alike, and the high notes feel it most: there each line wanders for itself, so that no pattern stands still.
  const wander = scatter ? 0.3 * Math.min(1, Math.max(0, (order - 20) / 40)) : 0;
  const [a, b] = wander
    ? [7 + Math.floor(Math.random() * 12), 19 + Math.floor(Math.random() * 18)]
    : [0, 0];
  const [pa, pb] = ways.map(([, p]) => p);
  // No engine holds a note exactly. Each line drifts a little in strength, and all of them together in speed.
  // Both change slowly, so they are worked out at every 64th sample, with a straight line between.
  const slow = t => {
    let drift = 1;
    for (const [k, p] of ways) {
      drift += 0.13 * wave(k * t + p);
    }
    return [
      level * Math.SQRT2 * drift,
      start + (wander && wander * (wave(a * t + pa) + 0.6 * wave(b * t + pb))),
    ];
  };
  for (let from = 0, [loud, shift] = slow(0); from < n; from += 64) {
    const to = Math.min(n, from + 64);
    const [loud2, shift2] = slow(to / n);
    const up = (loud2 - loud) / (to - from);
    const on = (shift2 - shift) / (to - from);
    for (let i = from; i < to; i++) {
      const turns = order * steady[i] + shift;
      samples[i] += loud * SINE[((turns - Math.floor(turns)) * 4096) | 0];
      loud += up;
      shift += on;
    }
    loud = loud2;
    shift = shift2;
  }
}

/** The air: noise in the measured bands, joined end to start, then made to swell with the turn. */
function airOf({ engine: { strokes }, heard: { own }, body }, { noise, swell, cycle, sung }) {
  const { samples, cycles } = emptyLoop(7.9, cycle);
  const long = samples.length;
  const over = (RATE * 0.5) | 0;
  const raw = noiseInBands(long + over, bandLevels(noise, sung), body.pitch);
  const phases = SWELLS.map(() => Math.random() * 0.25);
  const turns = (cycles * strokes) / 2;
  const beats = own ? cycles : turns;
  for (let i = 0; i < long; i++) {
    const f = Math.min(1, i / over);
    const t = i / long;
    let v = raw[i];
    if (f < 1) {
      v = v * Math.sqrt(f) + raw[long + i] * Math.sqrt(1 - f);
    }
    let rise = 1 + 0.06 * wave(3 * t) + 0.05 * wave(7 * t + 0.3);
    SWELLS.forEach((k, q) => {
      rise += swell[q] * wave(k * beats * t + phases[q]);
    });
    samples[i] = v * Math.max(0.1, rise);
  }
  return { air: samples, turns };
}

/** Noise with a level of its own in each of the BANDS. */
function noiseInBands(length, levels, pitch) {
  const sum = new Float32Array(length);
  const white = Float32Array.from({ length }, () => Math.random() * 2 - 1);
  BANDS.forEach((band, b) => {
    // Each band from its own part of the noise, or neighbours cancel.
    const own = new Float32Array(length);
    const from = (b * 7919 * 3) % length;
    own.set(white.subarray(from));
    own.set(white.subarray(0, from), length - from);
    const filter = bandPass(Math.min(band * pitch, 10500));
    const heard = filter(filter(own));
    let energy = 0;
    for (const v of heard) {
      energy += v * v;
    }
    const level = Math.sqrt(levels[b] / (energy / length));
    for (let i = 0; i < length; i++) {
      sum[i] += heard[i] * level;
    }
  });
  return sum;
}

/** A filter that lets the notes around one frequency through. */
function bandPass(frequency) {
  const w = (2 * Math.PI * frequency) / RATE;
  const alpha = Math.sin(w) / 4.4;
  const a0 = 1 + alpha;
  const b0 = alpha / a0;
  const a1 = (-2 * Math.cos(w)) / a0;
  const a2 = (1 - alpha) / a0;
  return d => {
    const y = new Float32Array(d.length);
    let x1 = 0;
    let x2 = 0;
    let y1 = 0;
    let y2 = 0;
    for (let i = 0; i < d.length; i++) {
      const v = b0 * (d[i] - x2) - a1 * y1 - a2 * y2;
      x2 = x1;
      x1 = d[i];
      y2 = y1;
      y1 = v;
      y[i] = v;
    }
    return y;
  };
}

/** Loose doors and steps knock once a turn, a little late or early, and only while a strong harmonic shakes the frame at one of its notes. */
function knock(air, turns, { engine: { bank }, body }, { once, ring }) {
  const shaken = (ring(once * bank) + 0.5 * ring(once * bank * 2)) * body.size;
  if (shaken <= 0.25) {
    return;
  }
  const long = air.length;
  const lasts = (RATE * 0.06) | 0;
  for (let q = 0; q < Math.round(turns); q++) {
    const at = (((q + 0.3 + Math.random() * 0.12) / turns) * long) | 0;
    const level = 0.5 * Math.min(1, shaken) * (0.3 + 0.7 * Math.random() ** 2);
    for (const [f, fade] of body.loose) {
      const start = Math.random();
      const hit = level * (0.4 + 0.6 * Math.random());
      for (let i = 0; i < lasts; i++) {
        air[(at + i) % long] += hit * Math.exp(-i / RATE / fade) * wave((f * i) / RATE + start);
      }
    }
  }
}

// As a worker: asked for one engine at one speed, it answers with the two loops.
if (typeof WorkerGlobalScope !== 'undefined') {
  addEventListener('message', ({ data: { sound, revs, rpm } }) => {
    const loops = running(sound, revs, rpm);
    postMessage(
      loops,
      loops.map(loop => loop.buffer),
    );
  });
}
