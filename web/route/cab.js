// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The cab picture that came with an engine, laid over the view ahead, with its instruments and levers showing what the
// engine reports. Cab files count in a picture 640 wide and 480 high, whatever its real size.

const SPEED = 100; // at most ten pictures of the instruments a second

export class Cab {
  constructor(content, canvas, night) {
    Object.assign(this, {
      content,
      canvas,
      night,
      c: canvas.getContext('2d'),
      values: [],
      pictures: [],
      drawn: 0,
    });
  }

  async open(picture, instruments) {
    const read = async path => {
      if (!path) {
        return null;
      }
      const cut = path.lastIndexOf('\\');
      const folder = path.slice(0, cut);
      const name = path.slice(cut + 1);
      const found =
        (this.night &&
          (await this.content
            .ask('picture', { name, folders: [`${folder}\\NIGHT`], plain: true })
            .catch(() => null))) ||
        (await this.content
          .ask('picture', { name, folders: [folder], plain: true })
          .catch(() => null));
      if (!found) {
        this.content.missing.add(path);
        return null;
      }
      const { data, width, height } = found.levels[0];
      return createImageBitmap(
        new ImageData(
          new Uint8ClampedArray(data.buffer, data.byteOffset, width * height * 4),
          width,
          height,
        ),
      );
    };
    this.instruments = instruments.filter(i => i.view === 0);
    this.at = this.instruments.map(i => instruments.indexOf(i));
    [this.back, ...this.pictures] = await Promise.all([
      read(picture),
      ...this.instruments.map(i => read(i.picture)),
    ]);
    return Boolean(this.back);
  }

  /** The part of a 4 by 3 picture that fills this screen: { w, h, x, y }, in the screen's own points. */
  fit(width, height) {
    const w = Math.max(width, (height * 4) / 3);
    const h = w * 0.75;
    return { w, h, x: (w - width) / 2, y: (h - height) * 0.62 };
  }

  show(on) {
    this.canvas.hidden = !on;
    this.stale = true;
  }

  draw(now) {
    if (this.canvas.hidden || !this.back || now - this.drawn < SPEED) {
      return;
    }
    const ratio = Math.min(devicePixelRatio, 2);
    const width = Math.round(innerWidth * ratio);
    const height = Math.round(innerHeight * ratio);
    const news = this.values.join();
    if (
      !this.stale &&
      news === this.told &&
      this.canvas.width === width &&
      this.canvas.height === height
    ) {
      return;
    }
    this.stale = false;
    this.told = news;
    this.drawn = now;
    if (this.canvas.width !== width || this.canvas.height !== height) {
      Object.assign(this.canvas, { width, height });
    }
    const { c } = this;
    const { w, h, x, y } = this.fit(width, height);
    const k = w / 640;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, width, height);
    c.imageSmoothingQuality = 'high';
    c.drawImage(this.back, -x, -y, w, h);
    this.instruments.forEach((i, n) => {
      c.setTransform(k, 0, 0, k, -x, -y);
      this[i.kind]?.(i, this.values[this.at[n]] ?? 0, this.pictures[n]);
    });
  }

  share({ range: [least, most] }, value) {
    return most === least ? 0 : Math.min(1, Math.max(0, (value - least) / (most - least)));
  }

  dial(i, value, picture) {
    if (!picture) {
      return;
    }
    const { c } = this;
    const [x, y, , tall] = i.box;
    const [from, to, centre, back] = i.turn;
    const k = tall < picture.height ? tall / picture.height : 1;
    const way = back ? -1 : 1;
    let sweep = way * (to - from);
    while (sweep <= 0) {
      sweep += 360;
    }
    c.translate(x + (picture.width * k) / 2, y + centre);
    c.rotate(((from + way * sweep * this.share(i, value)) * Math.PI) / 180);
    c.drawImage(picture, (-picture.width * k) / 2, -centre, picture.width * k, picture.height * k);
  }

  frames(i, value, picture) {
    if (!picture) {
      return;
    }
    const [x, y, wide, tall] = i.box;
    const [, across, down] = i.sheet;
    const w = picture.width / Math.max(1, across);
    const h = picture.height / Math.max(1, down);
    const n = Math.round(value);
    this.c.drawImage(
      picture,
      (n % Math.max(1, across)) * w,
      Math.floor(n / Math.max(1, across)) * h,
      w,
      h,
      x,
      y,
      Math.min(wide, w),
      Math.min(tall, h),
    );
  }

  gauge(i, value, picture) {
    const { c } = this;
    const [x, y, wide, tall] = i.box;
    const [upright, back] = i.lie;
    const share = this.share(i, value);
    const [least, most] = i.range;
    if (i.style === 'POINTER' || i.type === 'REVERSER_PLATE') {
      if (!picture) {
        return;
      }
      const slide = back ? 1 - share : share;
      c.drawImage(
        picture,
        ...(upright
          ? [x, y + tall * slide - picture.height / 2, wide, picture.height]
          : [x + wide * slide - picture.width / 2, y, picture.width, tall]),
      );
      return;
    }
    const none = least < 0 ? -least / (most - least) : 0;
    const a = Math.min(none, share);
    const b = Math.max(none, share);
    const [start, end] = back ? [1 - b, 1 - a] : [a, b];
    c.fillStyle = colour(value < 0 ? i.below : i.above);
    // An upright bar that grows downwards has direction 0. One that grows upwards has direction 1.
    if (upright) {
      c.fillRect(x, y + tall * start, wide, tall * (end - start));
    } else {
      c.fillRect(x + wide * start, y, wide * (end - start), tall);
    }
  }

  digital(i, value) {
    const [zeros, places, fine, lie, size] = i.digits;
    const least =
      i.range[0] < i.range[1] ? Math.min(i.range[1], Math.max(i.range[0], value)) : value;
    const digits = Math.abs(value) < fine ? places + 1 : places;
    const text = (least < 0 && i.below[3] ? Math.abs(least) : least).toFixed(digits);
    this.words(
      i,
      text.padStart(digits ? zeros + 2 + digits : zeros + 1, '0'),
      least < 0 && i.below[3] ? i.below : i.above,
      lie,
      size,
    );
  }
  clock(i, seconds) {
    const s = this.content.clock?.() ?? seconds;
    const h = Math.floor(s / 3600) % 24;
    const two = n => String(Math.floor(n)).padStart(2, '0');
    this.words(
      i,
      `${two(i.style === '_12HOUR' ? h % 12 || 12 : h)}:${two((s / 60) % 60)}${i.digits[1] > 0 ? `:${two(s % 60)}` : ''}`,
      i.above,
      1,
      i.digits[4],
    );
  }
  words(i, text, ink, lie, size) {
    const { c } = this;
    const [x, y, wide, tall] = i.box;
    c.font = `${i.digits[5] ? 'bold ' : ''}${((size || 10) * 4) / 3}px Arial, Helvetica, sans-serif`;
    c.textBaseline = 'middle';
    c.fillStyle = colour(ink);
    const middle = lie === 1;
    const right = lie === 3;
    c.textAlign = middle ? 'center' : right ? 'right' : 'left';
    c.translate(x + (middle ? wide / 2 : right ? wide : 0), y + tall / 2);
    c.rotate(i.digits[6] ?? 0);
    c.fillText(text, 0, 0);
  }
}

const colour = ([r, g, b, a]) =>
  a || r || g || b ? `rgb(${[r, g, b].map(v => Math.round(v * 255)).join()})` : '#fff';
