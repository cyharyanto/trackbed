// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The colour of grass, near and far, so that the two meet without a seam.

/** Hue, saturation and light, from fresh grass to dried. dry and shade: 0 to 1. */
export const bladeTint = ({ fresh, dried }, dry, shade) => [
  fresh[0] + (dried[0] - fresh[0]) * dry,
  fresh[1] + (dried[1] - fresh[1]) * dry,
  fresh[2] + (dried[2] - fresh[2]) * dry + shade * 0.05,
];
