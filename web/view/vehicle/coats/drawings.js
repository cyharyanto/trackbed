// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The doors, grilles and other parts on the sheet of plates, each drawn from its own corner at 0, 0.

import { bolt, clean, grey, plate, slats, weather } from './marks.js';

// A door with its hinges and handles. more: draws what else is on it.
const door = more => (c, h, r, w, tall, random) => {
  clean(c, h, r, w, tall);
  plate(c, h, 10, 10, w - 20, tall - 20, 16, 10);
  for (const y of [0.13, 0.5, 0.87]) {
    h.fillStyle = grey(210);
    c.fillStyle = grey(205);
    for (const k of [h, c]) {
      k.fillRect(4, tall * y - 17, 22, 34);
    }
    c.strokeStyle = 'rgba(20,16,12,0.55)';
    c.lineWidth = 2;
    c.strokeRect(4, tall * y - 17, 22, 34);
  }
  for (const y of [0.3, 0.7]) {
    h.fillStyle = grey(70);
    h.beginPath();
    h.roundRect(w - 62, tall * y - 26, 34, 52, 8);
    h.fill();
    c.fillStyle = 'rgba(16,14,12,0.7)';
    c.beginPath();
    c.roundRect(w - 62, tall * y - 26, 34, 52, 8);
    c.fill();
    h.fillStyle = c.fillStyle = grey(200);
    for (const k of [h, c]) {
      k.fillRect(w - 50, tall * y - 19, 9, 38);
    }
  }
  more?.(c, h, r, w, tall);
  weather(c, h, r, w, tall, random, { streaks: 26, chips: 26, dust: 26 });
};

/** Each part by its name, in the order in which they are drawn. */
export const DRAWINGS = {
  door: door(),
  doorLouvre: door((c, h, r, w, tall) => {
    for (const y of [0.17, 0.76]) {
      slats(c, h, r, 48, tall * y, w - 118, 84, 6);
    }
  }),
  doorPort: door((c, h) => {
    h.fillStyle = grey(60);
    c.fillStyle = grey(20);
    for (const k of [h, c]) {
      k.beginPath();
      k.roundRect(100, 90, 88, 54, 26);
      k.fill();
    }
    c.strokeStyle = grey(90);
    c.lineWidth = 5;
    c.stroke();
  }),
  louvres: (c, h, r, w, tall, random) => {
    clean(c, h, r, w, tall);
    plate(c, h, 6, 6, w - 12, tall - 12, 40, 6);
    slats(c, h, r, 30, 30, w - 60, tall - 60, 15);
    for (const x of [0.335, 0.665]) {
      c.fillStyle = grey(215);
      h.fillStyle = grey(215);
      for (const k of [c, h]) {
        k.fillRect(w * x - 7, 24, 14, tall - 48);
      }
    }
    for (let i = 0; i < 9; i++) {
      for (const y of [17, tall - 17]) {
        bolt(c, h, 24 + (i * (w - 48)) / 8, y, 4.5);
      }
    }
    weather(c, h, r, w, tall, random, { streaks: 30, chips: 20, dust: 30 });
  },
  mesh: (c, h, r, w, tall, random) => {
    clean(c, h, r, w, tall);
    plate(c, h, 6, 6, w - 12, tall - 12, 40, 6);
    c.fillStyle = grey(12);
    c.fillRect(28, 28, w - 56, tall - 56);
    h.fillStyle = grey(30);
    h.fillRect(28, 28, w - 56, tall - 56);
    for (const k of [c, h]) {
      k.strokeStyle = grey(k === c ? 120 : 170);
      k.lineWidth = 3;
      k.save();
      k.beginPath();
      k.rect(28, 28, w - 56, tall - 56);
      k.clip();
      k.beginPath();
      for (let x = -tall; x < w + tall; x += 14) {
        k.moveTo(x, 0);
        k.lineTo(x + tall, tall);
        k.moveTo(x, 0);
        k.lineTo(x - tall, tall);
      }
      k.stroke();
      k.restore();
      k.fillStyle = grey(210);
      for (const x of [0.25, 0.5, 0.75]) {
        k.fillRect(w * x - 6, 24, 12, tall - 48);
      }
    }
    weather(c, h, r, w, tall, random, { streaks: 20, chips: 14, dust: 24 });
  },
  fan: (c, h, r, w, tall) => {
    clean(c, h, r, w, tall, 60);
    const m = w / 2;
    c.fillStyle = grey(16);
    c.beginPath();
    c.arc(m, m, m - 6, 0, 7);
    c.fill();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      for (const k of [c, h]) {
        k.fillStyle = grey(k === c ? 92 : 104);
        k.beginPath();
        k.moveTo(m + Math.cos(a) * 40, m + Math.sin(a) * 40);
        k.arc(m, m, m - 22, a + 0.05, a + 0.42);
        k.lineTo(m + Math.cos(a + 0.5) * 40, m + Math.sin(a + 0.5) * 40);
        k.fill();
      }
    }
    for (const k of [c, h]) {
      k.strokeStyle = grey(k === c ? 186 : 230);
      k.lineWidth = 4;
      for (let q = 1; q < 9; q++) {
        k.beginPath();
        k.arc(m, m, ((m - 8) * q) / 8, 0, 7);
        k.stroke();
      }
      k.lineWidth = 7;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI;
        k.beginPath();
        k.moveTo(m - Math.cos(a) * m, m - Math.sin(a) * m);
        k.lineTo(m + Math.cos(a) * m, m + Math.sin(a) * m);
        k.stroke();
      }
      k.fillStyle = grey(200);
      k.beginPath();
      k.arc(m, m, 34, 0, 7);
      k.fill();
    }
    c.globalCompositeOperation = 'destination-in';
    c.beginPath();
    c.arc(m, m, m - 2, 0, 7);
    c.fill(); // what is outside the ring is cut away
  },
  tread: (c, h, r, w, tall, random) => {
    clean(c, h, r, w, tall, 205);
    for (let y = 0; y < 20; y++) {
      for (let x = 0; x < 20; x++) {
        for (const k of [c, h]) {
          k.save();
          k.translate(x * 20 + 10, y * 20 + 10);
          k.rotate((x + y) % 2 ? 0.78 : -0.78);
          k.fillStyle = grey(k === c ? 240 : 205);
          k.beginPath();
          k.ellipse(0, 0, 8, 2.6, 0, 0, 7);
          k.fill();
          k.restore();
        }
      }
    }
    weather(c, h, r, w, tall, random, { streaks: 0, chips: 60, dust: 60 });
  },
  hazard: (c, h, r, w, tall, random) => {
    clean(c, h, r, w, tall);
    c.fillStyle = grey(18);
    for (let x = -200; x < w; x += 116) {
      c.beginPath();
      c.moveTo(x, tall);
      c.lineTo(x + 58, tall);
      c.lineTo(x + 58 + tall, 0);
      c.lineTo(x + tall, 0);
      c.fill();
    }
    weather(c, h, r, w, tall, random, { streaks: 8, chips: 40, dust: 12 });
  },
  // An empty table. What it says belongs to the vehicle, which writes it on top.
  data: (c, h, r, w, tall, random) => {
    clean(c, h, r, w, tall, 22);
    c.strokeStyle = c.fillStyle = grey(235);
    c.lineWidth = 5;
    c.strokeRect(7, 7, w - 14, tall - 14);
    c.beginPath();
    c.moveTo(w * 0.55, 8);
    c.lineTo(w * 0.55, tall * 0.62);
    c.moveTo(8, tall * 0.62);
    c.lineTo(w - 8, tall * 0.62);
    c.stroke();
    weather(c, h, r, w, tall, random, { streaks: 6, chips: 24, dust: 10 });
  },
  hatch: (c, h, r, w, tall, random) => {
    clean(c, h, r, w, tall);
    plate(c, h, 12, 12, w - 24, tall - 24, 18, 12);
    for (const x of [0.25, 0.75]) {
      for (const k of [c, h]) {
        k.fillStyle = grey(200);
        k.fillRect(w * x - 22, 4, 44, 18);
      }
    }
    h.fillStyle = grey(60);
    c.fillStyle = grey(26, 0.8);
    for (const k of [h, c]) {
      k.beginPath();
      k.roundRect(w / 2 - 30, tall - 62, 60, 26, 10);
      k.fill();
    }
    weather(c, h, r, w, tall, random, { streaks: 14, chips: 18, dust: 12 });
  },
  vents: (c, h, r, w, tall, random) => {
    clean(c, h, r, w, tall);
    plate(c, h, 10, 10, w - 20, tall - 20, 16, 8);
    slats(c, h, r, 36, 46, w - 72, tall - 92, 9);
    for (const x of [22, w - 22]) {
      for (const y of [22, tall - 22]) {
        bolt(c, h, x, y, 5);
      }
    }
    weather(c, h, r, w, tall, random, { streaks: 14, chips: 18, dust: 12 });
  },
  bolted: (c, h, r, w, tall, random) => {
    clean(c, h, r, w, tall);
    plate(c, h, 10, 10, w - 20, tall - 20, 22, 4);
    for (let i = 0; i < 7; i++) {
      for (const y of [27, tall - 27]) {
        bolt(c, h, 28 + (i * (w - 56)) / 6, y, 6);
      }
    }
    for (const y of [0.37, 0.63]) {
      for (const x of [28, w - 28]) {
        bolt(c, h, x, tall * y, 6);
      }
    }
    weather(c, h, r, w, tall, random, { streaks: 14, chips: 30, dust: 16 });
  },
};
