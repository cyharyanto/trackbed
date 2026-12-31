// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Lays track the way a surveyor would: straights and curves end to end, with switches, stations and signals. route-files.mjs writes the result.
//
// All dimensions are metres at full size. A miniature railway is a real railway with small dimensions.

import { n } from './files.mjs';

const RAD = Math.PI / 180;

export class Railway {
  constructor(spec) {
    this.spec = spec;
    this.at = {
      x: spec.origin.x,
      y: spec.origin.y,
      z: spec.origin.z,
      heading: spec.origin.heading * RAD,
      grade: 0,
    };
    this.sections = new Map(); // section shape -> index
    this.nodes = [];
    this.items = [];
    this.world = [];
    this.way = []; // junctions and loops in order, for writing paths
    this.features = []; // things to draw beside or over the track
    this.uid = 0;
    this.ends = [this.endNode()];
    this.vector = this.vectorNode();
    this.pin(this.vector, 'start', this.ends[0], 'in');
  }

  // --- nodes ---
  add(node) {
    this.nodes.push(node);
    node.index = this.nodes.length;
    return node;
  }
  endNode() {
    return this.add({ type: 'end', pins: {}, at: { ...this.at } });
  }
  vectorNode() {
    return this.add({ type: 'vector', pins: {}, sections: [], items: [], length: 0 });
  }
  junctionNode(shape, heading) {
    return this.add({ type: 'junction', pins: {}, shape, at: { ...this.at, heading } });
  }
  // A vector meets a junction at the junction's single end ('in') or at one of its two branches ('out0', 'out1').
  pin(vector, end, node, side) {
    vector.pins[end] = { link: node, direction: side === 'in' ? 1 : 0 };
    node.pins[side] = { link: vector, direction: end === 'start' ? 1 : 0 };
  }

  // --- geometry ---
  sectionIndex(length, radius, angle) {
    const key = radius ? `curve ${n(radius)} ${n(angle / RAD)}` : `straight ${n(length)}`;
    if (!this.sections.has(key)) {
      this.sections.set(key, { index: this.sections.size + 1, length, radius, angle });
    }
    return this.sections.get(key).index;
  }

  piece(length, radius = 0, angle = 0, shape = 0) {
    // Reading the rounded value back keeps this position the same as the one the engine works out.
    if (radius) {
      angle = Number(n(angle / RAD)) * RAD;
    } else {
      length = Number(n(length));
    }
    const { x, y, z, heading, grade } = this.at;
    const pitch = -Math.atan(grade);
    this.vector.sections.push({
      index: this.sectionIndex(length, radius, angle),
      shape,
      uid: ++this.uid,
      x,
      y,
      z,
      pitch,
      heading,
    });
    const across = radius ? Math.sign(angle) * radius * (1 - Math.cos(angle)) : 0;
    const along = radius ? radius * Math.abs(Math.sin(angle)) : length;
    this.at.x += Math.cos(heading) * across + Math.sin(heading) * Math.cos(pitch) * along;
    this.at.z += -Math.sin(heading) * across + Math.cos(heading) * Math.cos(pitch) * along;
    this.at.y += -Math.sin(pitch) * along;
    this.at.heading += angle;
    this.vector.length += radius ? radius * Math.abs(angle) : length;
  }

  // Gradients change a little at a time, which gives a smooth vertical curve.
  easeGrade(target) {
    const step = this.spec.gradeStep;
    const difference = target - this.at.grade;
    this.at.grade += Math.sign(difference) * Math.min(Math.abs(difference), step);
  }

  straight(length, grade = this.target ?? 0) {
    this.target = grade;
    const count = Math.max(1, Math.ceil(length / this.spec.pieceLength));
    for (let i = 0; i < count; i++) {
      this.easeGrade(grade);
      this.piece(length / count);
    }
    return this;
  }

  // Positive angles turn right.
  curve(radius, degrees, grade = this.target ?? 0) {
    this.target = grade;
    const length = radius * Math.abs(degrees) * RAD;
    const count = Math.max(
      1,
      Math.ceil(Math.max(length / this.spec.pieceLength, Math.abs(degrees) / 8)),
    );
    for (let i = 0; i < count; i++) {
      this.easeGrade(grade);
      this.piece(0, radius, (degrees * RAD) / count);
    }
    return this;
  }

  level() {
    while (Math.abs(this.at.grade) > 1e-9) {
      this.easeGrade(0);
      this.piece(this.spec.pieceLength / 4);
    }
    this.at.grade = 0;
    this.target = 0;
    return this;
  }

  // --- things beside the track ---
  item(kind, extra = {}, vector = this.vector, offset = this.vector.length, at = this.at) {
    const item = { kind, id: this.items.length, vector, offset, at: { ...at }, ...extra };
    this.items.push(item);
    vector.items.push(item);
    return item;
  }

  // towards: 'forward' signals trains running from the first end of the line to the last.
  signal(towards) {
    this.item('signal', { towards });
    return this;
  }

  station(name, length, side = 'right') {
    const first = this.item('platform', { name, side });
    this.straight(length);
    const last = this.item('platform', { name, side });
    first.other = last.id;
    last.other = first.id;
    return this;
  }

  // Splits the line in two and joins it again, so that trains can pass. The second track lies to the right.
  // length: how long the second track is beside the first, if longer than the platform.
  passingLoop(name, platform, { length = platform } = {}) {
    const { spacing, radius, angle } = this.spec.turnout;
    const a = angle * RAD;
    const diagonal = (spacing - 2 * radius * (1 - Math.cos(a))) / Math.sin(a);
    const lead = 2 * radius * Math.sin(a) + diagonal * Math.cos(a);
    const margin = this.spec.pieceLength / 2;

    this.level();
    this.signal('forward').straight(margin);
    const before = this.vector;
    const start = { ...this.at };
    const entry = this.junctionNode('right', start.heading + Math.PI);
    this.pin(before, 'end', entry, 'in');

    const main = (this.vector = this.vectorNode());
    this.pin(main, 'start', entry, 'out0');
    this.straight(lead + margin);
    this.signal('backward');
    const spare = (length - platform) / 2;
    if (spare > 0) {
      this.straight(spare);
    }
    this.station(name, platform, 'left');
    if (spare > 0) {
      this.straight(spare);
    }
    this.signal('forward');
    this.straight(lead + margin);
    const end = { ...this.at };

    this.at = { ...start };
    const loop = (this.vector = this.vectorNode());
    this.pin(loop, 'start', entry, 'out1');
    this.piece(0, radius, a);
    this.piece(diagonal);
    this.piece(0, radius, -a);
    this.straight(margin);
    this.signal('backward');
    const middleAt = { ...this.at };
    this.straight(length);
    this.signal('forward');
    this.straight(margin);
    this.piece(0, radius, -a);
    this.piece(diagonal);
    this.piece(0, radius, a);
    const gap = Math.hypot(this.at.x - end.x, this.at.y - end.y, this.at.z - end.z);
    if (gap > 0.002) {
      throw new Error(`${name}: the loop misses the main track by ${gap.toFixed(4)} m`);
    }

    this.at = end;
    const exit = this.junctionNode('left', end.heading);
    this.pin(main, 'end', exit, 'out0');
    this.pin(loop, 'end', exit, 'out1');
    this.vector = this.vectorNode();
    this.pin(this.vector, 'start', exit, 'in');
    this.straight(margin).signal('backward');

    const platformItem = this.items.find(item => item.kind === 'platform' && item.name === name);
    this.way.push(
      { junction: entry.at },
      { main: { ...platformItem.at }, loop: middleAt },
      { junction: exit.at },
    );
    return this;
  }

  // Tracks that leave the line and end, for storing trains. Each is [length, side]. A siding runs straight on, so the line
  // must stay straight until the siding has ended, or bend away from it.
  yard(name, tracks) {
    const { spacing, radius, angle } = this.spec.turnout;
    const a = angle * RAD;
    const diagonal = (spacing - 2 * radius * (1 - Math.cos(a))) / Math.sin(a);
    this.level();
    for (const [length, side] of tracks) {
      const turn = side === 'left' ? -1 : 1;
      const before = this.vector;
      const start = { ...this.at };
      const node = this.junctionNode(side, start.heading + Math.PI);
      this.way.push({ junction: node.at });
      this.pin(before, 'end', node, 'in');
      const siding = (this.vector = this.vectorNode());
      this.pin(siding, 'start', node, 'out1');
      this.piece(0, radius, turn * a);
      this.piece(diagonal);
      this.piece(0, radius, -turn * a);
      this.straight(this.spec.pieceLength / 2)
        .signal('backward')
        .straight(length);
      this.stops ??= [];
      this.stops.push({ name, at: { ...this.at } });
      const end = this.endNode();
      this.pin(siding, 'end', end, 'in');
      this.at = { ...start };
      this.vector = this.vectorNode();
      this.pin(this.vector, 'start', node, 'out0');
      this.straight(this.spec.yardGap ?? this.spec.pieceLength);
    }
    return this;
  }

  // Lays a stretch of real railway that tools/import-place.mjs has measured, with its stops and bridges.
  /** @param {import('../../../types/content.ts').Survey} survey */
  survey({ parts, terrain, sources, around }) {
    const lay = pieces => {
      for (const [length, radius, grade] of pieces) {
        this.at.grade = grade;
        this.target = grade;
        if (radius) {
          this.piece(0, Math.abs(radius), length / radius);
        } else {
          this.piece(length);
        }
      }
    };
    for (const part of parts) {
      if (part.kind === 'loop') {
        this.passingLoop(part.name, part.length, { length: part.loop });
      } else if (part.kind === 'station') {
        this.at.grade = this.target = 0;
        this.station(part.name, part.length);
      } else if (part.kind === 'track') {
        lay(part.pieces);
      } else {
        this.feature(
          part.kind,
          () => lay(part.pieces),
          part.kind === 'tunnel'
            ? { hill: 17 }
            : part.kind === 'crossing'
              ? {}
              : { water: true, angle: 90, depth: part.depth },
        );
      }
    }
    this.spec.terrain = terrain;
    this.spec.around = around;
    this.spec.credits = sources.map(({ name, licence }) => ({ name, licence }));
    return this;
  }

  // Marks the stretch laid by a function, so the page can draw a tunnel, a bridge or a crossing there.
  feature(type, lay, extra = {}) {
    const track = this.vector;
    const from = track.sections.length;
    const start = { ...this.at };
    lay(this);
    if (this.vector !== track) {
      throw new Error(`${type}: a feature cannot cross a junction`);
    }
    const points = [
      ...track.sections.slice(from).map(s => ({ ...s, grade: -Math.tan(s.pitch) })),
      { ...this.at },
    ];
    this.features.push({
      type,
      points: points.map(p => [p.x, p.y, p.z, p.heading].map(v => Number(n(v, 3)))),
      ...extra,
    });
    void start;
    return this;
  }

  // A thing at one place beside the track: how far to the right of it, and how far it is turned.
  beside(type, right, extra = {}) {
    const { x, y, z, heading } = this.at;
    this.features.push({
      type,
      points: [
        [x + Math.cos(heading) * right, y, z - Math.sin(heading) * right, heading].map(v =>
          Number(n(v, 3)),
        ),
      ],
      right,
      ...extra,
    });
    return this;
  }

  finish() {
    this.ends.push(this.endNode());
    this.pin(this.vector, 'end', this.ends[1], 'in');
    return this;
  }
}
