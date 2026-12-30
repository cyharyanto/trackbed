// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Reads a recording (.wav). A browser can do that too, but it changes the speed of the samples and drops the marks that say which part repeats.

const PCM = 1;
const EXTENSIBLE = 0xfffe;

/** Finds the parts of a file: { fmt, data, cue }, each a view of its bytes. */
function partsOf(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const parts = {};
  for (let at = 12; at + 8 <= bytes.length;) {
    const name = String.fromCharCode(...bytes.subarray(at, at + 4)).trim();
    const length = Math.min(view.getUint32(at + 4, true), bytes.length - at - 8);
    parts[name] ??= new DataView(bytes.buffer, bytes.byteOffset + at + 8, length);
    at += 8 + length + (length % 2);
  }
  return parts;
}

const READERS = {
  1: (data, at) => (data.getUint8(at) - 128) / 128,
  2: (data, at) => data.getInt16(at, true) / 32768,
  3: (data, at) => (data.getUint8(at) + data.getInt16(at + 1, true) * 256) / 8388608,
};

/** { buffer, hertz, from, to }. `from` and `to` are the seconds between which it repeats while it is held. */
export function readRecording(context, bytes) {
  const { fmt, data, cue } = partsOf(bytes);
  if (!fmt || !data) {
    throw new Error('it is not a recording');
  }
  const kind = fmt.getUint16(0, true);
  const channels = fmt.getUint16(2, true);
  const hertz = fmt.getUint32(4, true);
  const width = fmt.getUint16(14, true) / 8;
  const read = READERS[width];
  if ((kind !== PCM && kind !== EXTENSIBLE) || !read) {
    throw new Error(`its form is not known here (${kind}, ${width * 8} bits)`);
  }
  const length = Math.floor(data.byteLength / (width * channels));
  const buffer = context.createBuffer(channels, Math.max(1, length), hertz);
  for (let channel = 0; channel < channels; channel++) {
    const samples = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) {
      samples[i] = read(data, (i * channels + channel) * width);
    }
  }
  const marks = [];
  for (let i = 0; cue && i < cue.getUint32(0, true) && 28 + i * 24 <= cue.byteLength; i++) {
    marks.push(cue.getUint32(24 + i * 24, true) / hertz);
  }
  marks.sort((a, b) => a - b);
  const repeats = marks.length > 1 && marks.at(-1) > marks[0];
  return {
    buffer,
    hertz,
    from: repeats ? marks[0] : 0,
    to: repeats ? Math.min(marks.at(-1), buffer.duration) : buffer.duration,
  };
}
