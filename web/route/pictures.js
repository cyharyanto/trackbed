// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Reads the two kinds of texture file that routes use. Gives { width, height, kind, levels: [{ data, width, height }], alpha },
// where kind is dxt1, dxt3 or dxt5 for blocks that a graphics card reads as they are, or rgba for plain colours.
// alpha is how much may be seen through it: 0 for nothing, 1 for all or nothing, 8 for any part.

export async function readPicture(bytes, name, compressed = true) {
  const picture = name.endsWith('.dds') ? readDds(bytes) : await readAce(bytes);
  checkWhole(picture);
  return compressed || picture.kind === 'rgba'
    ? picture
    : {
        ...picture,
        kind: 'rgba',
        levels: picture.levels.map(level => ({ ...level, data: unpack(level, picture.kind) })),
      };
}

const block = { dxt1: 8, dxt3: 16, dxt5: 16 };
const sizeOf = (kind, w, h) =>
  Math.max(1, Math.ceil(w / 4)) * Math.max(1, Math.ceil(h / 4)) * block[kind];

const LARGEST = 16384; // points across, which is the most that graphics cards take

/** Half a file gives half a picture, or none. Drawing such a one would stop everything else in the frame, so it is refused here. */
function checkWhole({ width, height, kind, levels }) {
  const fits = size => Number.isInteger(size) && size > 0 && size <= LARGEST;
  if (!fits(width) || !fits(height)) {
    throw new Error(`it cannot be ${width} by ${height} points large`);
  }
  const size = kind === 'rgba' ? width * height * 4 : sizeOf(kind, width, height);
  if (!levels.length || levels[0].data.length < size) {
    throw new Error('a part of the file is missing');
  }
}

function readDds(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset);
  if (view.getUint32(0, true) !== 0x20534444) {
    throw new Error('not a DDS file');
  }
  const height = view.getUint32(12, true);
  const width = view.getUint32(16, true);
  const many = Math.max(1, view.getUint32(28, true));
  const flags = view.getUint32(80, true);
  const code = String.fromCharCode(...bytes.subarray(84, 88)).toLowerCase();
  const kind =
    flags & 4
      ? { dxt1: 'dxt1', dxt2: 'dxt3', dxt3: 'dxt3', dxt4: 'dxt5', dxt5: 'dxt5' }[code]
      : 'rgba';
  if (!kind) {
    throw new Error(`a DDS file of kind ${code} cannot be read`);
  }
  const levels = [];
  let at = 128;
  let w = width;
  let h = height;
  if (kind !== 'rgba') {
    for (let i = 0; i < many; i++) {
      const size = sizeOf(kind, w, h);
      if (at + size > bytes.length) {
        break;
      }
      levels.push({ data: bytes.slice(at, at + size), width: w, height: h });
      at += size;
      if (w === 1 && h === 1) {
        break;
      }
      w = Math.max(1, w >> 1);
      h = Math.max(1, h >> 1);
    }
    return { width, height, kind, levels, alpha: kind === 'dxt1' ? 1 : 8 };
  }
  const bits = view.getUint32(88, true);
  const step = bits / 8;
  const masks = [92, 96, 100, 104].map(o => view.getUint32(o, true));
  const data = new Uint8Array(width * height * 4);
  const shifts = masks.map(mask => (mask ? Math.clz32(mask & -mask) ^ 31 : 0));
  const most = masks.map((mask, i) => (mask ? mask >>> shifts[i] : 0));
  for (let i = 0; i < width * height; i++) {
    let v = 0;
    for (let k = 0; k < step; k++) {
      v |= bytes[at + i * step + k] << (8 * k);
    }
    for (let c = 0; c < 4; c++) {
      data[i * 4 + c] = most[c]
        ? (((v & masks[c]) >>> shifts[c]) * 255) / most[c]
        : c === 3
          ? 255
          : 0;
    }
  }
  return { width, height, kind, levels: [{ data, width, height }], alpha: masks[3] ? 8 : 0 };
}

// Bytes left over after the end are an error to the browser, by which time everything has arrived.
async function inflate(bytes) {
  const reader = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream('deflate'))
    .getReader();
  const parts = [];
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      parts.push(value);
    }
  } catch (error) {
    if (!parts.length) {
      throw error;
    }
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

async function readAce(bytes) {
  const mark = String.fromCharCode(...bytes.subarray(0, 8));
  if (mark === 'SIMISA@F') {
    bytes = await inflate(bytes.subarray(16));
  } else if (mark === 'SIMISA@@') {
    bytes = bytes.slice(16);
  } else {
    throw new Error('not an ACE file');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset);
  const options = view.getInt32(4, true);
  const width = view.getInt32(8, true);
  const height = view.getInt32(12, true);
  const surface = view.getInt32(16, true);
  const channels = view.getInt32(20, true);
  let at = 152;
  const many = options & 1 ? 1 + Math.round(Math.log2(width)) : 1;
  const parts = [];
  for (let i = 0; i < channels; i++, at += 16) {
    parts.push({ size: bytes[at], type: bytes[at + 8] });
  }
  const alpha = parts.some(p => p.type === 6) ? 8 : parts.some(p => p.type === 2) ? 1 : 0;
  const levels = [];
  if (options & 16) {
    const kind = { 0x12: 'dxt1', 0x14: 'dxt3', 0x16: 'dxt5' }[surface];
    at += many * 4;
    if (!kind) {
      throw new Error(`an ACE file of kind ${surface} cannot be read`);
    }
    for (let i = 0; i < many; i++) {
      const w = width >> i;
      const h = height >> i;
      if (w < 4 || h < 4) {
        break;
      }
      const size = view.getInt32(at, true);
      if (at + 4 + size > bytes.length) {
        break;
      }
      levels.push({ data: bytes.slice(at + 4, at + 4 + size), width: w, height: h });
      at += 4 + size;
    }
    // The smallest levels are not in the file. The last one that is stands in for them.
    if (many > 1) {
      for (let i = levels.length; i < many; i++) {
        levels.push({
          data: levels.at(-1).data.slice(0, sizeOf(kind, 1, 1)),
          width: Math.max(1, width >> i),
          height: Math.max(1, height >> i),
        });
      }
    }
    return { width, height, kind, levels, alpha };
  }
  for (let i = 0; i < many; i++) {
    at += 4 * Math.max(1, height >> i);
  }
  if (at + width * height > bytes.length) {
    throw new Error('a part of the file is missing');
  }
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const row = {};
    for (const { size, type } of parts) {
      row[type] = at;
      at += size === 1 ? Math.ceil(width / 8) : width;
    }
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) {
        data[o + c] = bytes[row[3 + c] + x];
      }
      data[o + 3] =
        row[6] !== undefined
          ? bytes[row[6] + x]
          : row[2] !== undefined
            ? ((bytes[row[2] + (x >> 3)] >> (7 - (x % 8))) & 1) * 255
            : 255;
    }
  }
  return { width, height, kind: 'rgba', levels: [{ data, width, height }], alpha };
}

// For devices whose graphics cannot read these blocks, which is most phones.
function unpack({ data, width, height }, kind) {
  const out = new Uint8Array(width * height * 4);
  const view = new DataView(data.buffer, data.byteOffset);
  const colours = new Uint8Array(16);
  const step = block[kind];
  let at = 0;
  for (let by = 0; by < height; by += 4) {
    for (let bx = 0; bx < width; bx += 4, at += step) {
      const c = at + step - 8;
      const a = view.getUint16(c, true);
      const b = view.getUint16(c + 2, true);
      const bits = view.getUint32(c + 4, true);
      [a, b].forEach((v, i) => {
        colours[i * 4] = ((v >> 11) * 255) / 31;
        colours[i * 4 + 1] = (((v >> 5) & 63) * 255) / 63;
        colours[i * 4 + 2] = ((v & 31) * 255) / 31;
        colours[i * 4 + 3] = 255;
      });
      for (let k = 0; k < 3; k++) {
        const p = colours[k];
        const q = colours[4 + k];
        const thirds = kind !== 'dxt1' || a > b;
        colours[8 + k] = thirds ? (2 * p + q) / 3 : (p + q) / 2;
        colours[12 + k] = thirds ? (p + 2 * q) / 3 : 0;
      }
      colours[11] = 255;
      colours[15] = kind !== 'dxt1' || a > b ? 255 : 0;
      const a0 = data[at];
      const a1 = data[at + 1];
      for (let i = 0; i < 16; i++) {
        const x = bx + (i % 4);
        const y = by + (i >> 2);
        if (x >= width || y >= height) {
          continue;
        }
        const o = (y * width + x) * 4;
        const n = ((bits >>> (i * 2)) & 3) * 4;
        for (let k = 0; k < 4; k++) {
          out[o + k] = colours[n + k];
        }
        if (kind === 'dxt3') {
          out[o + 3] = ((data[at + (i >> 1)] >> ((i % 2) * 4)) & 15) * 17;
        }
        if (kind === 'dxt5') {
          const bit = i * 3;
          const n8 = 2 + (bit >> 3);
          const three =
            ((data[at + n8] | ((n8 < 7 ? data[at + n8 + 1] : 0) << 8)) >> (bit & 7)) & 7;
          out[o + 3] =
            three === 0
              ? a0
              : three === 1
                ? a1
                : a0 > a1
                  ? ((8 - three) * a0 + (three - 1) * a1) / 7
                  : three === 6
                    ? 0
                    : three === 7
                      ? 255
                      : ((6 - three) * a0 + (three - 1) * a1) / 5;
        }
      }
    }
  }
  return out;
}
