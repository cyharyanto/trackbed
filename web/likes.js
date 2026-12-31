// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Descriptions in content files, such as sounds and looks, may be `like` another one, so that a file holds only what differs.

// @ts-check

/** @type {(v: unknown) => v is Record<string, unknown>} */
export const plain = v => v !== null && typeof v === 'object' && !Array.isArray(v);
/**
 * @param {Record<string, unknown>} base
 * @param {Record<string, unknown>} own
 */
const over = (base, own) => {
  const out = { ...base };
  for (const [key, value] of Object.entries(own)) {
    out[key] = plain(value) && plain(base[key]) ? over(base[key], value) : value;
  }
  return out;
};

/**
 * A description in full, from itself or from its name in a library.
 * @template {{ like?: string }} T
 * @param {string | T} thing
 * @param {Record<string, T>} library
 * @param {string} what its kind in one word, for messages
 * @param {string[]} seen the names on the way here
 * @returns {T}
 */
export function inFull(thing, library, what, seen = []) {
  if (typeof thing === 'string') {
    if (!library[thing]) {
      throw new Error(`there is no ${what} called ${thing}`);
    }
    if (seen.includes(thing)) {
      throw new Error(`${thing} is like itself`);
    }
    return inFull(library[thing], library, what, [...seen, thing]);
  }
  if (!plain(thing)) {
    throw new Error(`a ${what} is a name or an object`);
  }
  if (thing.like === undefined) {
    return thing;
  }
  const { like, ...own } = thing;
  // The two make one of the same kind. That each word fits is for the check of that kind to say.
  return /** @type {T} */ (over(inFull(like, library, what, seen), own));
}
