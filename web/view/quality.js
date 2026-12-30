// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// How much to draw. "Ultra" is meant for a strong graphics card, and uses the larger pictures when they were fetched.

// grass: how thick close grass is. far: how many metres things are drawn on a railway of ordinary size. grass: single tufts. dense and meadow: the light
// grass beyond them, whole up to dense and ever thinner up to meadow. low and bush: whole shrubs and ferns, and thinned ones. tree: whole trees. shadow.
// pixels: points for each of the page's own, see ratioOf(). colours: only the
// colours of surfaces and plants, without the pictures of their bumps and gloss, which are 27 MB to fetch.
// drops: of rain or flakes of snow around the eye. reach: how many squares of land with trees there are in each direction.
export const LEVELS = {
  low: {
    ground: 4,
    pixels: 1,
    colours: true,
    shadow: 1024,
    ao: false,
    bloom: false,
    samples: 0,
    reach: 4,
    grass: 0.35,
    far: { grass: 30, dense: 35, meadow: 110, low: 90, bush: 130, tree: 130, shadow: 110 },
    plants: 0.35,
    stones: 0,
    drops: 4000,
    smoke: 260,
    anisotropy: 4,
    large: false,
  },
  medium: {
    ground: 4,
    pixels: 1.25,
    shadow: 2048,
    ao: false,
    bloom: true,
    samples: 2,
    reach: 6,
    grass: 0.5,
    far: { grass: 42, dense: 50, meadow: 220, low: 110, bush: 200, tree: 160, shadow: 120 },
    plants: 0.7,
    stones: 0.5,
    drops: 10000,
    smoke: 420,
    anisotropy: 8,
    large: false,
  },
  high: {
    ground: 8,
    pixels: 1.5,
    shadow: 4096,
    ao: true,
    bloom: true,
    samples: 4,
    reach: 9,
    grass: 0.6,
    far: { grass: 52, dense: 70, meadow: 420, low: 120, bush: 320, tree: 190, shadow: 130 },
    plants: 1,
    stones: 1,
    drops: 20000,
    smoke: 700,
    anisotropy: 16,
    large: false,
  },
  ultra: {
    ground: 8,
    pixels: 2,
    shadow: 8192,
    ao: true,
    bloom: true,
    samples: 8,
    reach: 14,
    grass: 1,
    far: { grass: 70, dense: 110, meadow: 800, low: 150, bush: 600, tree: 280, shadow: 220 },
    plants: 1.6,
    stones: 2,
    drops: 28000,
    smoke: 1200,
    anisotropy: 16,
    large: true,
  },
};

const SHARP = 1e6; // points: about those of a 720p screen
/** How many points are drawn for each of the page's own, along one side. */
export const ratioOf = ({ pixels }, { width, height, dense }) =>
  Math.min(dense, Math.max(pixels, Math.sqrt(SHARP / (width * height))));

/** The same distances for a railway of this size. On a miniature railway everything is nearer. */
export const farOf = ({ far }, small) =>
  small
    ? Object.fromEntries(
        Object.entries(far).map(([name, metres]) => [
          name,
          metres * ({ tree: 0.39, low: 0.35, bush: 0.35, shadow: 0.2 }[name] ?? 0.27),
        ]),
      )
    : far;

const handheld = () => matchMedia('(pointer: coarse)').matches;

/** The levels to choose from. Ultra needs more graphics memory than a phone or a tablet gives to a page. */
export const levelsHere = () =>
  Object.keys(LEVELS).filter(level => level !== 'ultra' || !handheld());

/** The level below, or null when there is none. */
export const levelBelow = level =>
  Object.keys(LEVELS)[Object.keys(LEVELS).indexOf(level) - 1] ?? null;

const LARGEST_SHADOW = 4096; // points across, in the hand
/** A level as far as this graphics chip can go. */
export function qualityOf(level, { maxTextureSize, maxSamples }) {
  const { shadow, samples, ...rest } = LEVELS[level];
  const most = Math.min(maxTextureSize, handheld() ? LARGEST_SHADOW : Infinity);
  return { ...rest, shadow: Math.min(shadow, most), samples: Math.min(samples, maxSamples) };
}

export function savedLevel() {
  try {
    const level = localStorage.getItem('trackbed.picture');
    if (levelsHere().includes(level)) {
      return level;
    }
  } catch {
    /* storage may be refused */
  }
  return handheld() ? 'low' : 'high';
}
export function saveLevel(level) {
  try {
    localStorage.setItem('trackbed.picture', level);
  } catch {
    /* storage may be refused */
  }
}
