// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The words of a climate file: the colours of a landscape, its trees, and what grows where. The files are in template/climates.

// @ts-check

/** @import { Animal, Climate, Farms, GrowthRule, Herd, Paddock, TownRole, Tree, UndergrowthName, Verge } from '../../../types/content.ts' */

// The lists below are what a file must have. The types of types/content.ts say the same, so the checker refuses a word here that is not there, and a kind
// that is missing here.

import { plain } from '../../likes.js';

/**
 * Words that a T may have. Where T is one of several kinds, the words of each.
 * @template T
 * @typedef {(T extends unknown ? keyof T & string : never)[]} WordsOf
 */

/** @type {{ [Rule in GrowthRule as Rule['rule']]: WordsOf<Rule> }} */
const RULES = {
  wood: ['count', 'margin', 'thicket'],
  rows: ['spacing', 'margin', 'missing'],
  homes: ['count', 'margin', 'within'],
  shelter: ['count', 'margin', 'within'],
  streets: ['margin', 'roles'],
  yards: ['count', 'margin', 'within'],
};
/** @type {TownRole[]} */
const ROLES = ['palm', 'street', 'garden'];
/** @type {{ [Kind in Tree as Kind['form']]: WordsOf<Kind> }} */
const FORMS = {
  limbs: ['seed', 'height', 'limbs', 'reach', 'spray', 'sprays', 'leaves', 'trunk'],
  palm: ['seed', 'height', 'fronds', 'long', 'wide', 'trunk', 'lean', 'rise', 'droop', 'leaves'],
};
/** @type {{ [Place in 'ground' | 'hills' | 'grass']: WordsOf<Climate[Place]> }} */
const PLACES = {
  ground: ['grass', 'straw', 'soil', 'drought'],
  hills: ['bush', 'open'],
  grass: ['fresh', 'dried', 'wilting', 'tall'],
};
/** @type {Tree['leaves'][]} */
const LEAVES = ['leaves', 'fronds', 'palm', 'banana'];
/** @type {UndergrowthName[]} */
const UNDERGROWTH = ['shrub', 'fern', 'rocks', 'stump', 'log'];

/** @type {WordsOf<Farms>} */
const FARMS = [
  'homes',
  'sheds',
  'buildings',
  'within',
  'rise',
  'dams',
  'walls',
  'renders',
  'trims',
  'roofs',
  'rust',
  'herds',
];
/** @type {WordsOf<Herd>} */
const HERD = ['animal', 'count', 'spread'];
/** @type {WordsOf<Animal>} */
const ANIMAL = ['height', 'long', 'wide', 'leg', 'neck', 'head', 'lift', 'coat', 'face', 'legs'];

/** @type {NonNullable<Climate['weather']>} */
const WEATHER = ['clear', 'rain', 'snow']; // kinds that a player may choose. Without the word it is always clear

/**
 * The words that a thing lacks, as sentences.
 * @template {object} T
 * @param {string} where
 * @param {T} thing
 * @param {NoInfer<WordsOf<T>>} names
 */
const missing = (where, thing, names) =>
  names
    .filter(name => /** @type {Record<string, unknown>} */ (thing)[name] === undefined)
    .map(name => `${where} has no ${name}`);

/**
 * @param {string} name
 * @param {Tree} tree
 */
function treeFaults(name, tree) {
  if (!FORMS[tree.form]) {
    return [`the tree ${name} has the form ${tree.form}. The forms are ${Object.keys(FORMS)}`];
  }
  const wrong = missing(`the tree ${name}`, tree, FORMS[tree.form]);
  return LEAVES.includes(tree.leaves)
    ? wrong
    : [...wrong, `the tree ${name} has the leaves ${tree.leaves}. There are ${LEAVES}`];
}

/**
 * @param {GrowthRule} rule
 * @param {Record<string, unknown>} trees
 */
function ruleFaults(rule, trees) {
  if (rule.rule === 'streets') {
    const roles = rule.roles ?? {};
    const planted = Object.entries(roles).flatMap(([role, spec]) => [
      ...missing(`the ${role} trees of a town`, spec, ['mix', 'size', 'tint']),
      ...Object.keys(spec.mix ?? {})
        .filter(name => !trees[name])
        .map(name => `the ${role} trees of a town name a tree ${name}, which is not described`),
    ]);
    return [
      ...missing('the rule streets', rule, RULES.streets),
      ...missing('the roles of the rule streets', roles, ROLES),
      ...planted,
    ];
  }
  if (!RULES[rule.rule]) {
    return [`there is no rule of growth ${rule.rule}. The rules are ${Object.keys(RULES)}`];
  }
  const unknown = Object.keys(rule.mix ?? {}).filter(name => !trees[name]);
  return [
    ...missing(`the rule ${rule.rule}`, rule, [...RULES[rule.rule], 'mix', 'size', 'tint']),
    ...unknown.map(name => `the rule ${rule.rule} names a tree ${name}, which is not described`),
  ];
}

/**
 * The things in a list by name, apart from the words about them.
 * @template T
 * @param {Record<string, T>} things
 * @returns {Record<string, T>}
 */
const without = things =>
  Object.fromEntries(Object.entries(things).filter(([name]) => name !== 'about'));

/**
 * How the villages of a real place are built and painted, and how its rice stands.
 * @param {Climate} climate
 */
const countryFaults = ({ village, rice }) => [
  ...(village
    ? missing('village', village, [
        'walls',
        'trims',
        'doors',
        'shutters',
        'boards',
        'plinth',
        'tiled',
        'tiles',
        'irons',
        'mosques',
      ])
    : []),
  ...(rice
    ? missing('rice', rice, ['size', 'heading', 'within', 'together', 'stages', 'looks'])
    : []),
  ...Object.keys(rice?.stages ?? {})
    .filter(stage => !rice?.looks?.[stage])
    .map(stage => `rice has a stage ${stage} without looks`),
];

/**
 * Where a railway has a town: at names its stations, and along says how far from the middle of the platform the main street begins.
 * @param {Climate} climate
 */
const townFaults = ({ town }) => (town ? missing('town', town, ['at', 'along']) : []);

/** @param {Climate} climate */
function farmFaults(climate) {
  const { farms } = climate;
  const animals = climate.animals ?? {}; // `= {}` in the line above would stand in for a word left out, and not for null
  if (!farms) {
    return [];
  }
  const absent = FARMS.filter(word => farms[word] === undefined || farms[word] === null).map(
    word => `farms has no ${word}`,
  );
  if (absent.length) {
    return absent;
  }
  return [
    ...missing('the climate', climate, ['verge', 'paddock']),
    ...missing('verge', /** @type {Partial<Verge>} */ (climate.verge ?? {}), [
      'fence',
      'thick',
      'height',
      'stalks',
      'telegraph',
      'road',
    ]),
    ...missing('paddock', /** @type {Partial<Paddock>} */ (climate.paddock ?? {}), [
      'drought',
      'height',
      'flowers',
    ]),
    ...missing('dams', farms.dams, ['count', 'size']),
    ...missing('herds', farms.herds, ['count', 'kinds']),
    ...(farms.herds.kinds ?? []).flatMap(herd => missing('a herd', herd, HERD)),
    ...(farms.herds.kinds ?? [])
      .filter(({ animal }) => !animals[animal])
      .map(({ animal }) => `a herd names the animal ${animal}, which is not described`),
    ...Object.entries(without(animals)).flatMap(([name, kind]) =>
      missing(`the animal ${name}`, kind, ANIMAL),
    ),
  ];
}

/**
 * Trees and colours may come from another landscape by `like`. How people farm belongs to a country, so a landscape says that itself.
 * @param {{ farms?: unknown, animals?: unknown }} own what its file holds
 * @param {{ farms?: unknown, animals?: unknown }} whole with all that it is like
 */
export function borrowedPeople(own, whole) {
  return /** @type {const} */ (['farms', 'animals'])
    .filter(word => whole[word] && own[word] === undefined)
    .map(
      word =>
        `it takes its ${word} from the landscape that it is like. Describe its own, or write "${word}": null`,
    );
}

/**
 * What is wrong with a climate, in words that say what to change.
 * @param {Climate} climate as its file claims to be. Nothing in it is sure before this function has found no fault
 * @returns {string[]}
 */
export function faults(climate) {
  const absent = missing('the climate', climate, [
    .../** @type {(keyof typeof PLACES)[]} */ (Object.keys(PLACES)),
    'trees',
    'growth',
    'undergrowth',
  ]);
  if (absent.length || !plain(climate.trees) || !Array.isArray(climate.growth)) {
    return absent.length ? absent : ['trees must be an object, and growth a list'];
  }
  return [
    ...(climate.weather ?? [])
      .filter(kind => !WEATHER.includes(kind))
      .map(kind => `there is no weather ${kind}. There are ${WEATHER}`),
    // Object.keys and Object.entries promise only text, because an object may hold more than its type says. PLACES holds just these.
    ...Object.entries(PLACES).flatMap(([name, words]) =>
      missing(name, climate[/** @type {keyof typeof PLACES} */ (name)], words),
    ),
    ...Object.entries(climate.trees).flatMap(([name, tree]) => treeFaults(name, tree)),
    ...farmFaults(climate),
    ...townFaults(climate),
    ...countryFaults(climate),
    ...climate.growth.flatMap(rule => ruleFaults(rule, climate.trees)),
    ...Object.entries(climate.undergrowth).flatMap(([name, plants]) =>
      UNDERGROWTH.includes(/** @type {UndergrowthName} */ (name))
        ? missing(name, plants, ['count', 'margin', 'size'])
        : [`there is no undergrowth ${name}. There are ${UNDERGROWTH}`],
    ),
  ];
}
