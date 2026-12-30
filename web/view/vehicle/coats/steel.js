// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Sheet steel between two ribs of a coal wagon.

import { clean, grey, surface, weather } from './marks.js';

/** Bulged by the load, scraped inside and out, black where coal ran over the top. */
export function drawSteel(c, h, r, w, tall, random) {
  clean(c, h, r, w, tall, 206);
  r.fillStyle = surface(0.72, 0.05);
  r.fillRect(0, 0, w, tall);
  for (let i = 0; i < 7; i++) {
    const x = (0.15 + random() * 0.7) * w;
    const y = (0.1 + random() * 0.8) * tall;
    const size = (0.2 + random() * 0.32) * w;
    const g = h.createRadialGradient(x, y, 0, x, y, size);
    const up = random() < 0.65;
    g.addColorStop(0, grey(up ? 255 : 0, 0.3));
    g.addColorStop(0.6, grey(up ? 255 : 0, 0.11));
    g.addColorStop(1, grey(up ? 255 : 0, 0));
    h.fillStyle = g;
    h.fillRect(0, 0, w, tall);
  }
  for (const y of [0.34, 0.67]) {
    h.fillStyle = grey(190);
    h.fillRect(0, tall * y - 3, w, 6);
    c.fillStyle = 'rgba(40,30,22,0.35)';
    c.fillRect(0, tall * y + 3, w, 3);
  }
  const top = c.createLinearGradient(0, 0, 0, tall * 0.3);
  top.addColorStop(0, 'rgba(14,12,12,0.75)');
  top.addColorStop(1, 'rgba(14,12,12,0)');
  c.fillStyle = top;
  c.fillRect(0, 0, w, tall);
  const low = c.createLinearGradient(0, tall * 0.7, 0, tall);
  low.addColorStop(0, 'rgba(112,86,62,0)');
  low.addColorStop(1, 'rgba(112,86,62,0.5)');
  c.fillStyle = low;
  c.fillRect(0, 0, w, tall);
  for (let i = 0; i < 26; i++) {
    const x = random() * w;
    const long = tall * (0.15 + random() * 0.75);
    const wide = 2 + random() * 15;
    const g = c.createLinearGradient(0, 0, 0, long);
    g.addColorStop(0, `rgba(20,17,16,${0.2 + random() * 0.35})`);
    g.addColorStop(1, 'rgba(20,17,16,0)');
    c.fillStyle = g;
    c.fillRect(x, 0, wide, long);
  }
  for (let i = 0; i < 9; i++) {
    const x = random() * w;
    const y = random() * tall;
    const size = 6 + random() * 24;
    const g = c.createRadialGradient(x, y, 0, x, y, size);
    g.addColorStop(0, 'rgba(150,84,46,0.6)');
    g.addColorStop(0.5, 'rgba(128,72,42,0.3)');
    g.addColorStop(1, 'rgba(120,70,42,0)');
    c.fillStyle = g;
    c.fillRect(x - size, y - size, size * 2, size * 2);
    c.fillStyle = 'rgba(128,72,42,0.18)';
    c.fillRect(x - size * 0.2, y, size * 0.4, size * (2 + random() * 5));
  }
  c.strokeStyle = grey(255, 0.16);
  c.lineWidth = 1.5;
  for (let i = 0; i < 16; i++) {
    const x = random() * w;
    const y = random() * tall;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + (random() - 0.5) * 90, y + (random() - 0.3) * 60);
    c.stroke();
  }
  weather(c, h, r, w, tall, random, { streaks: 20, chips: 60, dust: 30 });
}
