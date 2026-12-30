// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Plain paint that repeats: dust, streaks and chips.

import { seeded } from '../../random.js';
import { grey, surface, weather } from './marks.js';
import { Sheet } from './sheet.js';

export function drawWorn(size) {
  const s = new Sheet(size, 1024);
  const random = seeded(911);
  s.at([0, 0, 1024, 1024], (c, h, r, w, tall) => {
    c.fillStyle = grey(236);
    c.fillRect(0, 0, w, tall);
    h.fillStyle = grey(128);
    h.fillRect(0, 0, w, tall);
    r.fillStyle = surface(0.5);
    r.fillRect(0, 0, w, tall);
    for (let i = 0; i < 60; i++) {
      const x = random() * w;
      const y = random() * tall;
      const size = 40 + random() * 130;
      const up = random() < 0.5 ? 255 : 0;
      for (const dx of [-w, 0, w]) {
        for (const dy of [-tall, 0, tall]) {
          const g = h.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, size);
          g.addColorStop(0, grey(up, 0.12));
          g.addColorStop(1, grey(up, 0));
          h.fillStyle = g;
          h.fillRect(x + dx - size, y + dy - size, size * 2, size * 2);
        }
      }
    }
    weather(c, h, r, w, tall, random, {
      streaks: 46,
      chips: 150,
      dust: 190,
      wrap: true,
      soft: 0.45,
    });
  });
  return s.textures(3, true);
}
