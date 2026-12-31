// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The shape of the land as one parcel of plain data, so that a worker can stand on the same land as the page. A message between the two carries numbers,
// texts, lists and maps, but no functions, and it forgets of what class a thing was. So the parcel leaves the functions out and notes the
// classes, and the other side gives them back.

import { Cover } from './cover.js';
import { Earth } from './earth.js';
import { Terraces } from './rice-fields.js';
import { Plan } from './towns.js';

/**
 * The classes that may be in a land. One that is missing here is refused, because its functions would be gone without a word. They have no private
 * functions, those with a # before the name: nobody can give them back to a thing that was not made by its own class.
 */
const CLASSES = { Cover, Plan, Terraces };
const CLASS = '#class';

/** What the land has noted while it answered. Each side makes its own notes. */
const NOTES = {
  clear: () => new Map(),
  cleared: () => 0,
  lattice: () => new Map(),
  candidates: () => new Map(),
};
/** What an Earth consists of. A Land has more, which is for drawing. */
const PARTS = [
  ...['seed', 'small', 'climate', 'scale', 'flat', 'drop', 'wall', 'cell', 'cells', 'far', 'fine'],
  ...['keepClear', 'features', 'cover', 'villages', 'terraces', 'towns', 'dams', 'homes', 'level'],
  ...['tunnels', 'crossings', 'bridgeEnds', 'front', 'portals'],
];

function classOf(value) {
  const kind = Object.getPrototypeOf(value)?.constructor;
  if (kind === Object || kind === undefined) {
    return null;
  }
  if (CLASSES[kind.name] !== kind) {
    throw new Error(`A ${kind.name} is part of the land, and snapshot.js does not know it`);
  }
  return kind.name;
}

/** A copy without functions. What stands in several places is one thing in the copy as well. */
function plain(value, known) {
  if (typeof value === 'function') {
    return undefined;
  }
  if (!value || typeof value !== 'object' || ArrayBuffer.isView(value)) {
    return value;
  }
  if (known.has(value)) {
    return known.get(value);
  }
  const copy = Array.isArray(value) ? [] : value instanceof Map ? new Map() : {};
  known.set(value, copy);
  if (Array.isArray(value)) {
    value.forEach(part => copy.push(plain(part, known)));
  } else if (value instanceof Map) {
    value.forEach((part, key) => copy.set(key, plain(part, known)));
  } else {
    const name = classOf(value);
    if (name) {
      copy[CLASS] = name;
    }
    for (const [word, part] of Object.entries(value)) {
      copy[word] = plain(part, known);
    }
  }
  return copy;
}

/** Gives the things in a parcel their classes back. */
function revive(value, known) {
  if (!value || typeof value !== 'object' || ArrayBuffer.isView(value) || known.has(value)) {
    return;
  }
  known.add(value);
  if (value[CLASS]) {
    Object.setPrototypeOf(value, CLASSES[value[CLASS]].prototype);
    delete value[CLASS];
  }
  const parts = value instanceof Map ? value.values() : Object.values(value);
  for (const part of parts) {
    revive(part, known);
  }
}

/** Say this when everything stands: whatever is built afterwards is unknown to the other side. */
export function snapshotOf(land) {
  const parts = Object.fromEntries(PARTS.map(name => [name, land[name]]));
  return plain({ ...parts, scenery: { terrain: land.scenery.terrain } }, new Map());
}

export function landFrom(snapshot) {
  revive(snapshot, new Set());
  const land = Object.assign(Object.create(Earth.prototype), snapshot);
  for (const [name, fresh] of Object.entries(NOTES)) {
    land[name] = fresh();
  }
  return land;
}
