// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The driver's screen of a modern cab: the air brake, the speed, the pull and the levers in one picture. It is this project's own drawing.

import * as THREE from 'three';

const WIDTH = 1440;
const HEIGHT = 512;
// Three panels beside each other: the air, the speed and the work. Nothing of one reaches into the next.
const LEFT = 24;
const RIGHT = 1010;
const PANEL = 406;
const ROWS = [34, 148, 262, 376];
const HALF = 190; // the width of a box when two share a row
const SECOND = PANEL - HALF;
const DIAL = { x: 720, y: 236, r: 200 };
const REST = 200; // milliseconds between two pictures. Real screens do not change faster either
const INK = '#eef2f0';
const DIM = '#8c9896';
const AIR = '#4d8dff';
const PULL = '#5fd06a';
const RED = '#ff5a43';
const FONT = '"Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

const kPa = pascals => String(Math.round(pascals / 1000));

/** Where a value from 0 to most stands on the round speed scale, as an angle. */
const speedAngle = share => Math.PI * (0.75 + 1.5 * Math.min(1, Math.max(0, share)));

export class DriverScreen {
  /** width: metres. topSpeed: km/h, and topPull: kN, are the ends of the scales. */
  constructor(width, { topSpeed, topPull, topPressure, notches, night }) {
    Object.assign(this, { topSpeed, topPull, topPressure, notches, drawn: -Infinity });
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    // Kept by the processor: a picture that the graphics card draws and then hands over costs a frame 10 ms.
    this.pen = canvas.getContext('2d', { willReadFrequently: true });
    this.map = new THREE.CanvasTexture(canvas);
    this.map.colorSpace = THREE.SRGBColorSpace;
    this.map.anisotropy = 8;
    const glass = new THREE.MeshBasicMaterial({ map: this.map, color: night ? '#b0b0b0' : '#fff' });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, (width * HEIGHT) / WIDTH), glass);
  }

  /** Draws what the engine reports, but not more often than anyone can read. */
  show(state) {
    const now = performance.now();
    if (now - this.drawn < REST) {
      return;
    }
    this.drawn = now;
    this.pen.fillStyle = '#05080a';
    this.pen.fillRect(0, 0, WIDTH, HEIGHT);
    this.#air(state);
    this.#speed(Math.abs(state.speed) * 3.6);
    this.#work(state);
    this.map.needsUpdate = true;
  }

  #air(state) {
    const hasAir = state.mainReservoir >= 0;
    const read = pascals => (hasAir ? kPa(pascals) : '–');
    [
      ['ER, kPa', state.equalizing],
      ['BP, kPa', state.brakePipe],
    ].forEach(([name, pressure], row) => {
      this.#box(name, read(pressure), LEFT, ROWS[row], 140);
      this.#bar(pressure, LEFT + 164, ROWS[row] + 22, PANEL - 164);
    });
    const colour = state.brakeCylinder > 1000 ? RED : INK;
    this.#box('BC, kPa', kPa(state.brakeCylinder), LEFT, ROWS[2], HALF, colour);
    this.#box('Main, kPa', read(state.mainReservoir), LEFT + SECOND, ROWS[2], HALF);
    this.#box('Rear, kPa', read(state.pipeRear), LEFT, ROWS[3], HALF);
    const flow = hasAir ? (state.pipeFlow * 60).toFixed(1) : '–';
    this.#box('Flow, m³/min', flow, LEFT + SECOND, ROWS[3], HALF);
  }

  #speed(speed) {
    const { pen } = this;
    const { x, y, r } = DIAL;
    pen.strokeStyle = INK;
    pen.lineWidth = 4;
    pen.beginPath();
    pen.arc(x, y, r, speedAngle(0), speedAngle(1));
    pen.stroke();
    for (let v = 0; v <= this.topSpeed; v += 10) {
      const angle = speedAngle(v / this.topSpeed);
      const [along, down] = [Math.cos(angle), Math.sin(angle)];
      const numbered = v % 20 === 0;
      const long = numbered ? 24 : 14;
      this.#line(x + along * r, y + down * r, -along * long, -down * long);
      if (numbered) {
        this.#text(String(v), x + along * (r - 50), y + down * (r - 50), 30);
      }
    }
    const angle = speedAngle(speed / this.topSpeed);
    const [along, down] = [Math.cos(angle), Math.sin(angle)];
    pen.lineWidth = 8;
    this.#line(x + along * 44, y + down * 44, along * 78, down * 78);
    this.#text(speed.toFixed(speed < 10 ? 1 : 0), x, y + 128, 68);
    this.#text('km/h', x, y + 182, 28, DIM);
  }

  #work(state) {
    this.#pull(Math.abs(state.force) / 1000);
    const second = RIGHT + SECOND;
    const reverser = { 1: 'Fwd', 0: 'N', [-1]: 'Rev' }[state.reverser];
    const notch = this.notches?.findLastIndex(place => place * 100 <= state.throttle + 1);
    const lever = this.notches ? `N${notch}` : `${Math.round(state.throttle)}%`;
    const throttle = state.throttle < 1 ? 'Idle' : lever;
    this.#box('Reverser', reverser, RIGHT, ROWS[1], HALF);
    this.#box('Throttle', throttle, second, ROWS[1], HALF, PULL);
    this.#box('Engine, rpm', String(Math.round(state.engineSpeed)), RIGHT, ROWS[2], HALF);
    this.#box('Distance, km', (state.distance / 1000).toFixed(2), second, ROWS[2], HALF);
    const emergency = state.trainBrake > 100;
    const service = state.trainBrake > 99 ? 'Full service' : `${Math.round(state.trainBrake)}%`;
    const brake = emergency ? 'Emergency' : state.trainBrake < 1 ? 'Released' : service;
    this.#box('Train brake', brake, RIGHT, ROWS[3], PANEL, emergency ? RED : INK);
  }

  /** The pull as a bar over a scale, in kilonewtons. */
  #pull(pull) {
    const { pen } = this;
    const [x, y, long] = [RIGHT + 20, 76, PANEL - 156];
    pen.fillStyle = PULL;
    pen.fillRect(x, y - 30, long * Math.min(1, pull / this.topPull), 30);
    pen.lineWidth = 3;
    pen.strokeStyle = INK;
    this.#line(x, y, long, 0);
    for (let i = 0; i <= 4; i++) {
      this.#line(x + (long * i) / 4, y, 0, 10);
      this.#text(String((this.topPull * i) / 4), x + (long * i) / 4, y + 28, 24);
    }
    this.#text(String(Math.round(pull)), RIGHT + PANEL - 42, 58, 44, PULL);
    this.#text('kN pull', RIGHT + PANEL - 42, 98, 24, DIM);
  }

  /** A framed number with its name in the frame. */
  #box(name, value, x, y, wide, colour = INK) {
    const { pen } = this;
    pen.lineWidth = 3;
    pen.strokeStyle = colour;
    pen.strokeRect(x, y, wide, 80);
    pen.font = `400 24px ${FONT}`;
    const nameWide = pen.measureText(name).width + 14;
    pen.fillStyle = '#05080a';
    pen.fillRect(x + (wide - nameWide) / 2, y - 6, nameWide, 12);
    this.#text(name, x + wide / 2, y, 24, DIM);
    this.#text(value, x + wide / 2, y + 47, 44, colour);
  }

  #bar(pressure, x, y, long) {
    const { pen } = this;
    pen.fillStyle = AIR;
    pen.fillRect(x, y, long * Math.min(1, Math.max(0, pressure / this.topPressure)), 34);
    pen.lineWidth = 2;
    pen.strokeStyle = INK;
    pen.strokeRect(x, y, long, 34);
  }

  #line(x, y, along, down) {
    this.pen.beginPath();
    this.pen.moveTo(x, y);
    this.pen.lineTo(x + along, y + down);
    this.pen.stroke();
  }

  #text(text, x, y, size, colour = INK) {
    const { pen } = this;
    pen.font = `600 ${size}px ${FONT}`;
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.fillStyle = colour;
    pen.fillText(text, x, y);
  }
}
