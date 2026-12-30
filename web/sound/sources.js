// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The simplest things that make sound: noise through a filter, a plain wave and a loop of samples. Each starts silent, and gives its loudness to change.

/** A function that moves a value of the audio graph gently from now on, so that nothing clicks. */
export function easing(context) {
  const now = context.currentTime;
  return (param, value, time = 0.12) => param.setTargetAtTime(value, now, time);
}

/** What a band of noise must be raised by to have a loudness of 1, however narrow it is: a narrow one lets less through. */
export const evenLoudness = (context, frequency, q) =>
  1 / (0.577 * Math.sqrt(Math.min(1, (1.57 * frequency) / q / (context.sampleRate / 2))));

export class Sources {
  constructor(context) {
    this.context = context;
    /** Two seconds of white noise, which all hisses share. */
    this.noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
  }

  /** Noise through a filter. */
  hiss(to, type, frequency, q) {
    const c = this.context;
    const source = c.createBufferSource();
    const filter = c.createBiquadFilter();
    const gain = c.createGain();
    source.buffer = this.noise;
    source.loop = true;
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(to);
    source.start(0, Math.random() * 2);
    return { source, filter, node: gain, gain: gain.gain };
  }

  /** A plain wave, dulled above the cutoff. */
  tone(to, type, frequency, cutoff) {
    const c = this.context;
    const source = c.createOscillator();
    const filter = c.createBiquadFilter();
    const gain = c.createGain();
    source.type = type;
    source.frequency.value = frequency;
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(to);
    source.start();
    return { source, frequency: source.frequency, gain: gain.gain, filter };
  }

  /** A loop of samples. */
  loop(buffer, to, from = 0) {
    const c = this.context;
    const source = c.createBufferSource();
    const gain = c.createGain();
    source.buffer = buffer;
    source.loop = true;
    gain.gain.value = 0;
    source.connect(gain).connect(to);
    source.start(0, from);
    return { source, gain: gain.gain, rate: source.playbackRate };
  }
}

/** What walls and hills send back: silent until its loudness, which this returns, is raised. */
export function addEcho(context, from, to, seconds) {
  const length = context.sampleRate * seconds;
  const buffer = context.createBuffer(2, length, context.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      d[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
    }
  }
  const node = context.createConvolver();
  const gain = context.createGain();
  node.buffer = buffer;
  gain.gain.value = 0;
  from.connect(node).connect(gain).connect(to);
  return gain.gain;
}
