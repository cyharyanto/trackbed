// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The look of a vehicle that has none of its own: a plain grey body of the right size on two bogies. So a train is complete even
// if its content says nothing about how it looks.

const PAINTS = {
  body: { colour: '#7d8285', dust: 0.5 },
  roof: { colour: '#5f6466', dust: 0.6 },
  frame: { colour: '#3a3835', dust: 0.7 },
};

/** v: the vehicle as the engine describes it. */
export function plainLook({ width, height, length, wheelRadius }) {
  const half = width / 2;
  const floor = wheelRadius * 2.4;
  const eaves = height - width * 0.16;
  const end = length / 2 - 0.012 * length;
  const beam = height * 0.05;
  return {
    paints: PAINTS,
    parts: [
      {
        part: 'section',
        paint: 'body',
        outline: [
          [-half, floor],
          [-half, eaves],
          [half, eaves],
          [half, floor],
        ],
        from: -end,
        to: end,
      },
      {
        part: 'section',
        paint: 'roof',
        outline: [
          [-half, eaves],
          [-half * 0.6, height - width * 0.04],
          [0, height],
          [half * 0.6, height - width * 0.04],
          [half, eaves],
        ],
        from: -end,
        to: end,
      },
      {
        part: 'box',
        paint: 'frame',
        size: [width * 0.8, beam, end * 2],
        at: [0, floor - beam / 2, 0],
      },
      {
        part: 'rod',
        paint: 'frame',
        from: [0, floor - beam / 2, -end],
        to: [0, floor - beam / 2, -length / 2],
        r: beam / 3,
        ends: true,
      },
    ],
    bogies: {
      kind: 'plain',
      at: [-length * 0.33, length * 0.33],
      spread: wheelRadius * 5,
      under: floor - beam,
    },
  };
}
