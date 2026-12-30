// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// One stream of a sound file: it plays one recording at a time. Triggers say when to start and stop, and curves how loud and how high it is. The rules are those of
// Open Rails (RunActivity/Viewer3D/Sound.cs). One thing differs: a loop that takes the place of another fades over at once, and does not wait for the end of it.

const FADE = 0.04; // seconds
const PLAYS = ['once', 'loop', 'loopWithEnd'];
const LOOPS = ['loop', 'loopWithEnd'];

const between = ([least, most]) => least + Math.random() * (most - least);

/** Reads a curve, a list of [x, y] with rising x. Beyond its ends it stays level. */
export function readCurve(points, x) {
  if (!points.length) {
    return 1;
  }
  const above = points.findIndex(([at]) => at >= x);
  if (above === 0 || points.length === 1) {
    return points[0][1];
  }
  if (above < 0) {
    return points.at(-1)[1];
  }
  const [x0, y0] = points[above - 1];
  const [x1, y1] = points[above];
  return y0 + ((x - x0) / (x1 - x0 || 1)) * (y1 - y0);
}

/** Plays one recording after another into a node. */
class Player {
  constructor(context, to) {
    this.context = context;
    this.to = to;
    this.now = null; // what is heard: { sound, how, node, gain, released }
    this.next = []; // what follows a sound that plays once
    this.rate = 1;
  }

  get busy() {
    return this.now !== null;
  }

  play(sound, how) {
    const last = this.next.at(-1) ?? this.now;
    if (last?.sound === sound && last.how === how && !last.released) {
      return;
    }
    if (this.now?.how === 'once') {
      this.next = [...this.next.slice(-3), { sound, how }];
      return;
    }
    this.#start(sound, how);
  }

  /** Lets a loop run out: through its end, if it has one. `jump` goes to that end at once. */
  release(jump) {
    this.next = this.next.filter(({ how }) => how === 'once');
    const { now } = this;
    if (!now || now.released || !LOOPS.includes(now.how)) {
      return;
    }
    now.released = true;
    if (!jump) {
      now.node.loop = false;
    } else if (now.how === 'loopWithEnd' && now.sound.to < now.sound.buffer.duration) {
      this.#start(now.sound, now.how, now.sound.to);
    } else {
      this.stop();
    }
  }

  stop() {
    const { now, context } = this;
    this.now = null;
    if (now) {
      now.gain.gain.setTargetAtTime(0, context.currentTime, FADE / 2);
      now.node.stop(context.currentTime + FADE * 4);
    }
  }

  setRate(rate) {
    this.rate = rate;
    this.now?.node.playbackRate.setTargetAtTime(
      rate / this.now.sound.hertz,
      this.context.currentTime,
      0.05,
    );
  }

  /** `from`: where to start in the recording. Past the part that repeats, only the end is heard. */
  #start(sound, how, from = 0) {
    const { context } = this;
    const fades = this.busy;
    this.stop();
    const node = context.createBufferSource();
    const gain = context.createGain();
    const ending = from > 0;
    node.buffer = sound.buffer;
    node.loop = LOOPS.includes(how) && !ending;
    if (how === 'loopWithEnd') {
      node.loopStart = sound.from;
      node.loopEnd = sound.to;
    }
    if (this.pitched) {
      node.playbackRate.value = this.rate / sound.hertz;
    }
    gain.gain.value = fades ? 0 : 1;
    gain.gain.setTargetAtTime(1, context.currentTime, FADE / 2);
    node.connect(gain).connect(this.to);
    const now = (this.now = { sound, how, node, gain, released: ending });
    node.onended = () => {
      gain.disconnect();
      if (this.now === now) {
        this.now = null;
        const next = this.next.shift();
        if (next) {
          this.#start(next.sound, next.how);
        }
      }
    };
    node.start(0, from);
  }
}

export class Stream {
  /** `about`: the stream as src/Engine/SoundFiles.cs describes it. `recordings`: a map from file names to what readRecording gives. */
  constructor(context, about, stereo, recordings, to) {
    this.context = context;
    this.about = about;
    this.stereo = stereo;
    this.recordings = recordings;
    this.volume = about.volume;
    this.out = context.createGain();
    this.out.gain.value = 0;
    this.out.connect(to);
    this.player = new Player(context, this.out);
    this.player.pitched = Boolean(about.pitch);
    this.triggers = about.triggers.map(trigger => ({
      ...trigger,
      on: true,
      used: -1,
      // What it was before the drive: far away, and standing still.
      was: trigger.by === 'Distance' && trigger.when === 'below' ? Infinity : 0,
      due: null,
    }));
    this.start = this.triggers.find(({ when }) => when === 'start');
    this.steered = this.triggers.filter(({ when }) => when === 'above' || when === 'below');
  }

  /** `read` gives a number by its name. `loud`: how loud the whole source is now. */
  update(read, { loud, time, travelled }) {
    for (const trigger of this.triggers) {
      this.#check(trigger, read, { time, travelled });
    }
    this.#begin(read);
    const volume = this.about.loudness.reduce(
      (volume, curve) => volume * readCurve(curve.points, read(curve.by)),
      loud * this.volume,
    );
    this.out.gain.setTargetAtTime(Math.max(0, volume), this.context.currentTime, 0.05);
    if (this.about.pitch) {
      const mono = this.player.now?.sound.buffer.numberOfChannels === 1;
      const hertz = readCurve(this.about.pitch.points, read(this.about.pitch.by));
      if (hertz > 0) {
        this.player.setRate(hertz * (this.stereo && mono ? 2 : 1));
      }
    }
  }

  tell(event) {
    for (const trigger of this.triggers) {
      if (trigger.when === 'event' && trigger.event === event && trigger.on) {
        this.#run(trigger);
      }
    }
  }

  leave() {
    this.player.next = [];
    this.player.stop();
    this.out.gain.setTargetAtTime(0, this.context.currentTime, FADE);
    setTimeout(() => this.out.disconnect(), 400);
  }

  #check(trigger, read, { time, travelled }) {
    if (trigger.when === 'above' || trigger.when === 'below') {
      const value = read(trigger.by);
      const { past, was } = trigger;
      const crossed =
        trigger.when === 'above' ? value > past && past >= was : value < past && past <= was;
      trigger.was = value;
      if (crossed && trigger.on) {
        this.#run(trigger);
      }
    } else if (trigger.when === 'distance' || trigger.when === 'time') {
      const gone = trigger.when === 'time' ? time : travelled;
      trigger.due ??= gone + between(trigger.every);
      if (gone > trigger.due) {
        trigger.due = gone + between(trigger.every);
        if (trigger.on) {
          this.#run(trigger);
          this.volume = between(trigger.volume);
        }
      }
    }
  }

  /** The sound of a stream at rest, such as an engine that idles. It plays while nothing else does and every number is below its mark. */
  #begin(read) {
    const { start } = this;
    const alone = this.triggers.length === 1 || this.steered.length > 0;
    if (!start || !start.on || !alone || this.player.busy || !PLAYS.includes(start.do)) {
      return;
    }
    const resting = this.steered.every(({ by, past }) => read(by) < past);
    if (resting && !(start.do === 'once' && start.used >= 0)) {
      this.#run(start);
    }
  }

  #run(trigger) {
    const { player } = this;
    if (PLAYS.includes(trigger.do)) {
      const { files } = trigger;
      trigger.used = trigger.random
        ? Math.floor(Math.random() * files.length)
        : (trigger.used + 1) % files.length;
      const sound = this.recordings.get(files[trigger.used]);
      if (sound) {
        player.play(sound, trigger.do);
      }
    } else if (trigger.do === 'end' || trigger.do === 'endNow') {
      player.release(trigger.do === 'endNow');
    } else if (trigger.do === 'volume') {
      this.volume = trigger.to;
    } else if (trigger.do === 'enable' || trigger.do === 'disable') {
      const other = this.triggers[trigger.trigger];
      if (other) {
        other.on = trigger.do === 'enable';
      }
    }
  }
}
