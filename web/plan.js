// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// A signaller's view of the line: tracks, how the switches are set, what the signals show, where the trains are.

const LEAST = { full: 900, miniature: 90 }; // metres across the plan, for a train that is shorter
const AHEAD = 0.28; // of that is shown before the train at least
const ROOM = 0.88; // of the panel is used, so that nothing touches its edge

/**
 * How to show a whole train and some track ahead of it. places: [x, y] of its vehicles in metres, from the front. Gives the point in the middle of the panel and
 * how many of its points one metre takes.
 */
export function frameOf(places, { width, height, least }) {
  const [front, second = front] = places;
  const long = Math.hypot(front[0] - second[0], front[1] - second[1]) || 1;
  const ahead = [0, 1].map(i => front[i] + ((front[i] - second[i]) / long) * least * AHEAD);
  const span = i => {
    const all = [...places, ahead].map(place => place[i]);
    return [Math.min(...all), Math.max(...all)];
  };
  const [[x0, x1], [y0, y1]] = [span(0), span(1)];
  const scale = Math.min(
    width / least,
    (width * ROOM) / (x1 - x0 || 1),
    (height * ROOM) / (y1 - y0 || 1),
  );
  return { middle: [(x0 + x1) / 2, (y0 + y1) / 2], scale };
}

/** A signal beside the line, with a stroke towards where it is read from. side: metres from the track. */
function drawSignal(c, place, { at, heading }, { aspect, side }) {
  const x = at[0] - Math.cos(heading) * side;
  const z = at[2] - Math.sin(heading) * side;
  const [a, b] = place(x, z);
  const [p, q] = place(x + Math.sin(heading) * side, z - Math.cos(heading) * side);
  const long = Math.hypot(p - a, q - b) || 1;
  c.strokeStyle = '#8fa99a';
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(a, b);
  c.lineTo(a + ((p - a) / long) * 10, b + ((q - b) / long) * 10);
  c.stroke();
  c.fillStyle = aspect <= 1 ? '#ff4a35' : aspect <= 5 ? '#ffb82e' : '#2fe08d';
  c.beginPath();
  c.arc(a, b, 4.2, 0, 7);
  c.fill();
}

export class Plan {
  constructor(canvas, railway) {
    Object.assign(this, { canvas, railway, aspects: [], roads: [] });
    const all = railway.track.flatMap(points => {
      const list = [];
      for (let i = 0; i < points.length; i += 3) {
        list.push([points[i], points[i + 2]]);
      }
      return list;
    });
    // Turn the plan so that the line runs along the panel.
    const first = all[0];
    const far = all.reduce((best, p) =>
      Math.hypot(p[0] - first[0], p[1] - first[1]) >
      Math.hypot(best[0] - first[0], best[1] - first[1])
        ? p
        : best,
    );
    const a = -Math.atan2(far[1] - first[1], far[0] - first[0]);
    this.turn = ([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
    const turned = all.map(this.turn);
    const xs = turned.map(p => p[0]);
    const ys = turned.map(p => p[1]);
    this.box = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    this.follow = true;
  }

  /** Where the vehicles of the player's train are on the plan, from the front. Before the engine has told them, the first vehicle stands for all. */
  #train(state, vehicles) {
    const at = i => {
      const k = i * state.vehicleSize;
      return this.turn([state.vehicles[k], state.vehicles[k + 2]]);
    };
    const own = vehicles.flatMap(({ player }, i) => (player ? [at(i)] : []));
    return own.length ? own : [at(0)];
  }

  #wholeLine(width, height) {
    const [x0, x1, y0, y1] = this.box;
    return {
      middle: [(x0 + x1) / 2, (y0 + y1) / 2],
      scale: Math.min((width - 20) / (x1 - x0), (height - 20) / (y1 - y0)),
    };
  }

  draw(state, vehicles) {
    const { canvas, railway } = this;
    const ratio = Math.min(2, devicePixelRatio);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w) {
      return;
    }
    if (canvas.width !== w * ratio) {
      canvas.width = w * ratio;
      canvas.height = h * ratio;
    }
    const c = canvas.getContext('2d');
    const small = railway.gauge < 0.7;
    const {
      middle: [cx, cy],
      scale,
    } = this.follow
      ? frameOf(this.#train(state, vehicles), {
          width: w,
          height: h,
          least: small ? LEAST.miniature : LEAST.full,
        })
      : this.#wholeLine(w, h);
    const place = (x, z) => {
      const [a, b] = this.turn([x, z]);
      return [(a - cx) * scale + w / 2, (b - cy) * scale + h / 2];
    };
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.fillStyle = '#10231d';
    c.fillRect(0, 0, w, h);
    c.lineCap = c.lineJoin = 'round';
    const line = (points, colour, width) => {
      c.strokeStyle = colour;
      c.lineWidth = width;
      c.beginPath();
      for (let i = 0; i < points.length; i += 3) {
        c[i ? 'lineTo' : 'moveTo'](...place(points[i], points[i + 2]));
      }
      c.stroke();
    };
    railway.track.forEach(points => line(points, '#8fa99a', 2));
    railway.platforms.forEach(p => {
      const [ax, ay] = place(p.from[0], p.from[2]);
      const [bx, by] = place(p.to[0], p.to[2]);
      c.strokeStyle = '#e2ad3a';
      c.lineWidth = 5;
      c.globalAlpha = 0.45;
      c.beginPath();
      c.moveTo(ax, ay);
      c.lineTo(bx, by);
      c.stroke();
      c.globalAlpha = 1;
      c.fillStyle = '#f3eddc';
      c.font = '12px "Gill Sans", "Trebuchet MS", sans-serif';
      c.textAlign = 'center';
      c.fillText(p.station, (ax + bx) / 2, (ay + by) / 2 - 12);
    });
    // Each switch shows the road it is set for as a bright stub.
    railway.switches.forEach((s, i) => {
      const branch = s.branches[this.roads[i] ?? 0];
      const points = railway.track[railway.trackIndex[branch?.part]];
      if (!points) {
        return;
      }
      const list = [];
      for (let k = 0; k < points.length && list.length < (small ? 18 : 24); k += 3) {
        const j = branch.end === 'start' ? k : points.length - 3 - k;
        list.push(points[j], points[j + 1], points[j + 2]);
      }
      line(list, '#ffffff', 3);
      const [x, y] = place(s.at[0], s.at[2]);
      c.fillStyle = '#fff';
      c.beginPath();
      c.arc(x, y, 3.5, 0, 7);
      c.fill();
    });
    railway.signals.forEach((signal, i) => {
      drawSignal(c, place, signal, { aspect: this.aspects[i] ?? 0, side: small ? 1.3 : 7 });
    });
    vehicles.forEach((v, i) => {
      const k = i * state.vehicleSize;
      const [x, y] = place(state.vehicles[k], state.vehicles[k + 2]);
      c.fillStyle = v.player ? (v.driven ? '#fff' : '#ff8d5c') : '#6fb8ff';
      c.beginPath();
      c.arc(x, y, Math.max(3, v.length * scale * 0.4), 0, 7);
      c.fill();
    });
  }
}
