// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The sizes of rail, sleepers and ballast, for a full-size railway and for a miniature one.

/** Sizes in metres. Miniature railways use lighter rail and closer sleepers. */
export function sizes(railway) {
  const small = railway.gauge < 0.7;
  const k = small ? 0.3 : 1;
  return {
    small,
    k,
    half: railway.gauge / 2,
    top: railway.railTop,
    railHeight: 0.16 * k,
    sleeper: small
      ? { length: 0.44, width: 0.062, height: 0.038, every: 0.17 }
      : { length: 2.5, width: 0.24, height: 0.15, every: 0.62 },
  };
}
