// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The body of a hoofed animal, from the few sizes in the landscape file. It stands along z and looks along -z. y is up from the ground.
// Every part is a round cone that belongs to a group: the trunk, the neck, the head, or the upper or lower half of a leg.

export const NECK_REST = 0.05; // radians: how the neck is held in the shape as it is built. Up is positive
const HEAD_REST = 0.6; // how far the head hangs below the line of the neck there

/** The joints that the skeleton turns about, each as [y, z]. */
export function jointsOf({ height, long, leg, neck }) {
  const belly = height * leg;
  const deep = height - belly;
  const shoulder = [belly + deep * 0.6, -long * 0.34];
  return {
    shoulder,
    poll: [shoulder[0] + Math.sin(NECK_REST) * neck, shoulder[1] - Math.cos(NECK_REST) * neck],
    fore: { hip: [belly + deep * 0.3, -long * 0.3], knee: [height * 0.27, -long * 0.3] },
    hind: { hip: [belly + deep * 0.42, long * 0.33], knee: [height * 0.33, long * 0.41] },
  };
}

function trunkOf({ height: H, long: L, wide: W, leg }) {
  const belly = H * leg;
  const D = H - belly;
  const cone = (a, b, r1, r2, more) => ({ of: 'trunk', a, b, r1, r2, ...more });
  const flat = W / (D * 0.94);
  return [
    cone([0, belly + D * 0.5, -L * 0.24], [0, belly + D * 0.47, L * 0.08], D * 0.45, D * 0.47, {
      flat,
    }),
    cone([0, belly + D * 0.47, L * 0.08], [0, belly + D * 0.6, L * 0.33], D * 0.47, D * 0.34, {
      flat,
    }),
    cone([0, H - D * 0.13, -L * 0.3], [0, H - D * 0.14, L * 0.36], D * 0.13, D * 0.13, {
      flat: 1.5,
    }),
    cone([0, belly + D * 0.16, -L * 0.4], [0, belly + D * 0.14, -L * 0.24], D * 0.15, D * 0.17),
    ...[-1, 1].map(s =>
      cone(
        [s * W * 0.24, H - D * 0.2, L * 0.27],
        [s * W * 0.16, H - D * 0.24, L * 0.45],
        D * 0.1,
        D * 0.08,
      ),
    ),
  ];
}

function neckOf({ height: H, long: L, leg, neck, head }) {
  const joints = jointsOf({ height: H, long: L, leg, neck });
  const D = H * (1 - leg);
  const [sy, sz] = joints.shoulder;
  const [py, pz] = joints.poll;
  const aim = NECK_REST - HEAD_REST;
  const ahead = (far, up = 0) => [
    py + Math.sin(aim) * far + Math.cos(aim) * up,
    pz - Math.cos(aim) * far + Math.sin(aim) * up,
  ];
  const cone = (of, a, b, r1, r2, more) => ({ of, a, b, r1, r2, ...more });
  const h = head;
  return [
    cone('neck', [0, sy - D * 0.03, sz + L * 0.06], [0, py, pz], D * 0.37, h * 0.29, {
      flat: 0.66,
    }),
    cone(
      'neck',
      [0, sy - D * 0.3, sz - L * 0.01],
      [0, py - h * 0.2, pz + h * 0.12],
      D * 0.2,
      h * 0.15,
      { flat: 0.5 },
    ),
    cone('head', [0, ...ahead(0)], [0, ...ahead(h * 0.42)], h * 0.235, h * 0.2, { flat: 0.92 }),
    cone('head', [0, ...ahead(h * 0.4)], [0, ...ahead(h * 0.88)], h * 0.185, h * 0.165, {
      flat: 0.95,
    }),
    cone(
      'head',
      [0, ...ahead(h * 0.08, -h * 0.13)],
      [0, ...ahead(h * 0.75, -h * 0.07)],
      h * 0.12,
      h * 0.085,
      { flat: 0.8 },
    ),
    ...[-1, 1].map(s =>
      cone(
        'head',
        [s * h * 0.17, ...ahead(-h * 0.02, h * 0.1)],
        [s * h * 0.6, ...ahead(-h * 0.08, h * 0.07)],
        h * 0.09,
        h * 0.07,
        { melt: 0.35 },
      ),
    ),
  ];
}

function legsOf(kind) {
  const { height: H, long: L, wide: W, leg } = kind;
  const belly = H * leg;
  const D = H - belly;
  const { fore, hind } = jointsOf(kind);
  const r = H * (kind.bone ?? 0.036);
  return [-1, 1].flatMap(s => {
    const side = s < 0 ? 'left' : 'right';
    const cone = (of, a, b, r1, r2, more) => ({
      of: `${of} ${side}`,
      a,
      b,
      r1,
      r2,
      melt: 0.6,
      ...more,
    });
    const [x, inner] = [s * W * 0.27, s * W * 0.23];
    const [fk, hk] = [fore.knee, hind.knee];
    return [
      cone(
        'fore upper',
        [x, belly + D * 0.52, -L * 0.29],
        [x, belly - D * 0.02, -L * 0.285],
        D * 0.2,
        r * 1.9,
        { flat: 0.62 },
      ),
      cone('fore upper', [x, belly, -L * 0.285], [inner, fk[0], fk[1]], r * 1.95, r * 1.12),
      cone('fore lower', [inner, fk[0], fk[1]], [inner, H * 0.075, fk[1]], r * 1.15, r * 0.95),
      cone(
        'fore lower',
        [inner, H * 0.075, fk[1]],
        [inner, H * 0.024, fk[1] - H * 0.02],
        r * 1.12,
        r * 1.2,
        { hoof: true },
      ),
      cone(
        'hind upper',
        [x, belly + D * 0.56, L * 0.35],
        [x, belly + D * 0.02, L * 0.3],
        D * 0.27,
        r * 2.3,
        { flat: 0.6 },
      ),
      cone('hind upper', [x, belly + D * 0.05, L * 0.31], [inner, hk[0], hk[1]], r * 2.4, r * 1.2, {
        flat: 0.8,
      }),
      cone('hind lower', [inner, hk[0], hk[1]], [inner, H * 0.08, L * 0.385], r * 1.25, r * 0.98),
      cone(
        'hind lower',
        [inner, H * 0.08, L * 0.385],
        [inner, H * 0.024, L * 0.37],
        r * 1.12,
        r * 1.2,
        { hoof: true },
      ),
    ];
  });
}

function tailOf({ height: H, long: L, leg, tail = 0.5 }) {
  const D = H * (1 - leg);
  const cone = (a, b, r1, r2) => ({ of: 'trunk', a, b, r1, r2, melt: 0.4 });
  const root = [0, H - D * 0.22, L * 0.44];
  const bend = [0, H - D * 0.42, L * 0.51];
  const end = [0, bend[1] - H * tail, L * 0.515];
  return [
    cone(root, bend, H * 0.025, H * 0.02),
    cone(bend, end, H * 0.017, H * 0.015),
    cone(end, [0, end[1] - H * 0.09, end[2]], H * 0.022, H * 0.018),
  ];
}

/** All round cones of an animal. */
export const partsOf = kind => [
  ...trunkOf(kind),
  ...neckOf(kind),
  ...legsOf(kind),
  ...tailOf(kind),
];

/** How the neck and the head are turned, in radians, so that the mouth reaches the ground. */
export function grazingOf(kind) {
  const { shoulder } = jointsOf(kind);
  let turn = 0;
  const hang = 0.95; // the head hangs steeper than the neck
  const mouth = angle =>
    shoulder[0] +
    Math.sin(angle) * kind.neck +
    Math.sin(Math.max(angle - hang, -1.75)) * kind.head * 1.0;
  while (turn > -1.45 && mouth(turn) > 0.02) {
    turn -= 0.01;
  }
  return {
    neck: turn - NECK_REST,
    head: Math.max(turn - hang, -1.75) - turn + HEAD_REST,
    mouth: mouth(turn),
  };
}
