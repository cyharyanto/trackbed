// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// A farm gate of steel pipe with a brace across it, hung on a stout post.

import { at, strut } from './iron.js';

const HIGH = 1.15;

/** place: [x, z] of the post that it hangs on. turn: which way it lies, along its own x. */
export function gate(site, [x, z], turn, wide, post) {
  site.making = 'a gate';
  const kit = site.kit(x, site.land.height(x, z), z, turn);
  const pipe = (from, to, thick = 0.021) => kit.add(site.m.bright, strut(from, to, thick));
  kit.box(post, 0.2, 2.1, 0.2, 0, 0.55, 0);
  for (const y of [0.18, 0.42, 0.66, 0.9, HIGH]) {
    pipe(at(0.08, y, 0), at(wide, y, 0), y === 0.18 || y === HIGH ? 0.024 : 0.012);
  }
  for (const px of [0.14, wide]) {
    pipe(at(px, 0.18, 0), at(px, HIGH, 0));
  }
  pipe(at(0.14, 0.18, 0), at(wide * 0.5, HIGH, 0));
  pipe(at(wide * 0.5, HIGH, 0), at(wide, 0.18, 0));
  kit.done();
}
