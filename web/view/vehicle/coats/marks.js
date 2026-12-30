// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// What is drawn on painted metal again and again: dirt, joints, bolts and slats.
// The drawings take the pens of a sheet: c for its colour, h for how high it stands, r for how rough and metallic it is.

/** A grey from 0 to 255. */
export const grey = (v, a = 1) => `rgba(${v},${v},${v},${a})`;
/** How rough and how metallic a surface is, each from 0 to 1, as a colour of the third picture. */
export const surface = (rough, metal = 0.1) =>
  `rgb(0,${Math.round(rough * 255)},${Math.round(metal * 255)})`;

/** Dust, rain streaks and chips over a place. wrap: what leaves one side comes back on the other. */
export function weather(
  c,
  h,
  r,
  w,
  tall,
  random,
  { streaks = 20, chips = 30, dust = 60, wrap = false, soft = 1 } = {},
) {
  const shift = wrap ? [0, -w, w] : [0];
  for (let i = 0; i < dust; i++) {
    const x = random() * w;
    const y = random() * tall;
    const size = (0.05 + random() * 0.18) * w;
    const dark = random() < 0.6;
    const a = 0.05 + random() * 0.09;
    for (const sx of shift) {
      for (const sy of wrap ? [0, -tall, tall] : [0]) {
        const g = c.createRadialGradient(x + sx, y + sy, 0, x + sx, y + sy, size);
        g.addColorStop(0, dark ? `rgba(96,80,62,${a})` : grey(255, a));
        g.addColorStop(1, 'rgba(120,105,90,0)');
        c.fillStyle = g;
        c.fillRect(x + sx - size, y + sy - size, size * 2, size * 2);
      }
    }
  }
  for (let i = 0; i < streaks; i++) {
    const x = random() * w;
    const y = wrap ? 0 : random() * tall * 0.5;
    const long = wrap ? tall : tall * (0.2 + random() * 0.6);
    const a = (0.06 + random() * 0.17) * soft;
    const g = c.createLinearGradient(0, y, 0, y + long);
    g.addColorStop(0, 'rgba(70,56,44,0)');
    g.addColorStop(wrap ? 0.5 : 0.1, `rgba(70,56,44,${a})`);
    g.addColorStop(1, 'rgba(70,56,44,0)');
    c.fillStyle = g;
    c.fillRect(x, y, 1 + random() * 5, long);
  }
  for (let i = 0; i < chips; i++) {
    const x = random() * w;
    const y = random() * tall;
    const s = 0.8 + random() ** 4 * 5;
    c.fillStyle = random() < 0.55 ? 'rgba(92,58,38,0.55)' : grey(255, 0.25);
    c.beginPath();
    c.ellipse(x, y, s, s * (0.4 + random() * 0.6), random() * 3, 0, 7);
    c.fill();
    r.fillStyle = surface(0.9, 0);
    r.fillRect(x - s, y - s / 2, s * 2, s);
  }
}

/** A sunk or raised rectangle with a dark joint round it. */
export function plate(c, h, x, y, w, tall, rise = 14, round = 8) {
  h.fillStyle = grey(128 + rise);
  h.beginPath();
  h.roundRect(x, y, w, tall, round);
  h.fill();
  h.strokeStyle = grey(62);
  h.lineWidth = 4;
  h.stroke();
  c.strokeStyle = 'rgba(24,18,14,0.62)';
  c.lineWidth = 3.5;
  c.beginPath();
  c.roundRect(x, y, w, tall, round);
  c.stroke();
  c.strokeStyle = grey(255, 0.35);
  c.lineWidth = 1.5;
  c.beginPath();
  c.roundRect(x + 3.5, y + 3.5, w - 7, tall - 7, round);
  c.stroke();
}

/** The head of a bolt. */
export function bolt(c, h, x, y, s = 5) {
  h.fillStyle = grey(196);
  h.beginPath();
  h.arc(x, y, s, 0, 7);
  h.fill();
  c.fillStyle = 'rgba(30,22,16,0.4)';
  c.beginPath();
  c.arc(x + 0.8, y + 1.6, s * 1.25, 0, 7);
  c.fill();
  c.fillStyle = grey(235, 0.8);
  c.beginPath();
  c.arc(x, y, s * 0.8, 0, 7);
  c.fill();
}

/** Slats that lean outwards, each with its shadow under it. */
export function slats(c, h, r, x, y, w, tall, count) {
  c.fillStyle = grey(30);
  c.fillRect(x, y, w, tall);
  h.fillStyle = grey(40);
  h.fillRect(x, y, w, tall);
  const step = tall / count;
  for (let i = 0; i < count; i++) {
    const top = y + i * step;
    const light = c.createLinearGradient(0, top, 0, top + step);
    light.addColorStop(0, grey(235));
    light.addColorStop(0.45, grey(170));
    light.addColorStop(0.62, grey(40));
    light.addColorStop(1, grey(14));
    c.fillStyle = light;
    c.fillRect(x, top, w, step);
    const rise = h.createLinearGradient(0, top, 0, top + step * 0.62);
    rise.addColorStop(0, grey(96));
    rise.addColorStop(1, grey(190));
    h.fillStyle = rise;
    h.fillRect(x, top, w, step * 0.62);
  }
}

/** Fresh paint, level and even. */
export function clean(c, h, r, w, tall, tone = 238) {
  c.fillStyle = grey(tone);
  c.fillRect(0, 0, w, tall);
  h.fillStyle = grey(128);
  h.fillRect(0, 0, w, tall);
  r.fillStyle = surface(0.46);
  r.fillRect(0, 0, w, tall);
}
