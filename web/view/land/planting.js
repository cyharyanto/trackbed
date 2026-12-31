// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Decides what grows where in one square of land. The climate says which plants there are and how many. Here are the ways in
// which they spread: woods in clumps, planted rows, trees where people live, and undergrowth.

import { Color } from '../maths.js';
import { hash, layered, seeded } from '../random.js';

const FIELD = 0.14; // above this the land is planted, on a pattern from -1 to 1
const WILD = 0.1; // below this nobody plants, so that a strip stays open between a field and the wild

/** A number, or one between the two that a list gives. */
const between = (range, random) =>
  Array.isArray(range) ? range[0] + random() * (range[1] - range[0]) : range;

const shade = ({ hue, saturation, light }, random) =>
  new Color().setHSL(between(hue, random), between(saturation, random), between(light, random));

/** One name out of a mix such as { "gum": 2, "palm": 1 }, where a gum is twice as likely. */
function choose(mix, random) {
  const names = Object.keys(mix);
  if (names.length === 1) {
    return names[0];
  }
  const sum = names.reduce((total, name) => total + mix[name], 0);
  let left = random() * sum;
  return names.find(name => (left -= mix[name]) < 0) ?? names.at(-1);
}

export class Planting {
  /** trees: the parts of each kind by name. models: how many shapes each small plant has. density: the share of them that this device can draw. */
  constructor(land, climate, { trees, models, density }) {
    Object.assign(this, { land, climate, trees, models, density });
    this.farmed = climate.growth.some(({ rule }) => rule === 'rows');
  }

  /** The plants of one square, as { tree, k, places } for part k of a tree, or { model, k, places } for shape k of a small plant. */
  *grow(cx, cz) {
    const { land } = this;
    const square = {
      cx,
      cz,
      random: seeded(hash(cx, cz, land.seed)),
      trees: Object.fromEntries(Object.keys(this.trees).map(name => [name, []])),
    };
    for (const rule of this.climate.growth) {
      yield* this[rule.rule](rule, square);
    }
    const chosen = Object.entries(this.trees).flatMap(([name, parts]) =>
      parts.map((_, k) => ({ tree: name, k, places: square.trees[name] })),
    );
    yield;
    for (const [name, plants] of Object.entries(this.climate.undergrowth)) {
      if (plants.chance === undefined || square.random() < plants.chance) {
        yield* this.scatter(name, plants, square, chosen);
      }
    }
    return chosen.filter(({ places }) => places.length);
  }

  // --- the lie of the land ---
  wooded(x, z) {
    return layered(x / 170, z / 170, this.land.seed + 77, 3);
  }

  planted(x, z) {
    return this.farmed ? layered(x / 520, z / 520, this.land.seed + 141, 3) : -1;
  }

  /** A place in the square, or null where nothing may grow. */
  spot({ cx, cz, random }, margin, on) {
    const { land } = this;
    const x = (cx + random()) * land.square;
    const z = (cz + random()) * land.square;
    const near = land.nearest(x, z);
    const free = near.distance > margin && land.isClear(x, z, margin * 0.35) && !land.isWet(x, z);
    return free && this.isOn(on, x, z) ? { x, z, near } : null;
  }

  /** Whether the map of a real place has one of these letters here: see cover.js. Without a map everything may grow. */
  isOn(on, x, z) {
    const { cover } = this.land;
    return !on || !cover || on.includes(cover.at(x, z));
  }

  stand(rule, { trees, random }, { x, z, near }) {
    const name = choose(rule.mix, random);
    const tints = rule.tints?.[name];
    const tint = shade(tints ? tints[Math.floor(random() * tints.length)] : rule.tint, random);
    const size = between(rule.sizes?.[name] ?? rule.size, random);
    trees[name].push(this.land.standing(x, z, near, size, random, tint, rule.lean));
  }

  // --- the rules ---
  *wood(rule, square) {
    for (let i = 0; i < rule.count; i++) {
      const place = this.spot(square, rule.margin, rule.on);
      if (i % 20 === 19) {
        yield;
      }
      if (
        place &&
        this.planted(place.x, place.z) <= WILD &&
        this.wooded(place.x, place.z) >= between(rule.thicket, square.random)
      ) {
        this.stand(rule, square, place);
      }
    }
  }

  // Each second row is shifted by half a gap, so that every tree has six neighbours at the same distance.
  *rows(rule, square) {
    const { land } = this;
    const { cx, cz, random } = square;
    const across = rule.spacing;
    const along = across * 0.866;
    let made = 0;
    for (let j = Math.ceil((cz * land.square) / along); j * along < (cz + 1) * land.square; j++) {
      const shift = (j & 1) / 2;
      const first = Math.ceil((cx * land.square) / across - shift);
      for (let i = first; (i + shift) * across < (cx + 1) * land.square; i++) {
        const x = (i + shift) * across + (random() - 0.5) * 0.8;
        const z = j * along + (random() - 0.5) * 0.8;
        if (this.planted(x, z) <= FIELD || random() < rule.missing) {
          continue;
        }
        if (++made % 24 === 0) {
          yield;
        }
        const near = land.nearest(x, z);
        const free = near.distance >= rule.margin && land.isClear(x, z, 4) && !land.isWet(x, z);
        if (free && this.isOn(rule.on, x, z)) {
          this.stand(rule, square, { x, z, near });
        }
      }
    }
  }

  *homes(rule, square) {
    for (let i = 0; i < rule.count; i++) {
      const place = this.spot(square, rule.margin, rule.on);
      if (place && place.near.distance <= rule.within && this.planted(place.x, place.z) <= WILD) {
        this.stand(rule, square, place);
      }
    }
    yield;
  }

  // Trees of a village stand close around its houses: fruit trees, palms and bananas.
  *yards(rule, square) {
    const { land } = this;
    const { cx, cz } = square;
    const home = land.villages.filter(
      ({ x, z }) => Math.floor(x / land.square) === cx && Math.floor(z / land.square) === cz,
    );
    for (const { x, z, wide, deep } of home) {
      const random = seeded(hash(Math.round(x * 8), Math.round(z * 8), land.seed + 37));
      const count = Math.floor(between(rule.count, random) + random());
      for (let i = 0; i < count; i++) {
        const angle = random() * 6.283;
        const away = Math.max(wide, deep) / 2 + between(rule.within, random);
        const [px, pz] = [x + Math.sin(angle) * away, z - Math.cos(angle) * away];
        const near = land.nearest(px, pz);
        if (near.distance > rule.margin && land.isClear(px, pz, 0.7) && !land.isWet(px, pz)) {
          this.stand(rule, { trees: square.trees, random }, { x: px, z: pz, near });
        }
      }
      yield;
    }
  }

  // Trees of a town, where towns.js plans them. rule.roles: a mix, a size and a tint for each role.
  *streets(rule, square) {
    const { land } = this;
    const { cx, cz } = square;
    for (const { x, z, role } of land.towns.flatMap(({ trees }) => trees)) {
      if (Math.floor(x / land.square) === cx && Math.floor(z / land.square) === cz) {
        const random = seeded(hash(Math.round(x * 4), Math.round(z * 4), land.seed + 31));
        const near = land.nearest(x, z);
        if (near.distance > rule.margin && (role !== 'garden' || land.isClear(x, z, 0.6))) {
          this.stand(rule.roles[role], { trees: square.trees, random }, { x, z, near });
        }
      }
    }
    yield;
  }

  // Trees that a family planted around its house, for shade and against the wind. Most stand behind it and to the sides.
  *shelter(rule, square) {
    const { land } = this;
    const { cx, cz } = square;
    for (const home of land.homes) {
      const random = seeded(hash(Math.round(home.x), Math.round(home.z), land.seed + 29));
      const count = Math.round(between(rule.count, random));
      for (let i = 0; i < count; i++) {
        const angle = home.heading + Math.PI + (random() - 0.5) * 5;
        const away = between(rule.within, random);
        const [x, z] = [home.x + Math.sin(angle) * away, home.z - Math.cos(angle) * away];
        const near = land.nearest(x, z);
        if (
          Math.floor(x / land.square) === cx &&
          Math.floor(z / land.square) === cz &&
          near.distance > rule.margin &&
          land.isClear(x, z, 3) &&
          !land.isWet(x, z)
        ) {
          this.stand(rule, { trees: square.trees, random }, { x, z, near });
        }
      }
    }
    yield;
  }

  /** Undergrowth from photographed plants. Each has several shapes, which share the count. */
  *scatter(model, plants, square, chosen) {
    const shapes = this.models[model];
    const { land } = this;
    const { random } = square;
    const { count, margin, size, tint, wooded = -Infinity, damp = false } = plants;
    const each = (count / shapes) * this.density;
    for (let k = 0; k < shapes; k++) {
      const places = [];
      for (let i = 0; i < each; i++) {
        const place = this.spot(square, margin);
        if (
          place &&
          (this.wooded(place.x, place.z) > wooded || (damp && land.isWet(place.x + 3, place.z)))
        ) {
          const scale = between(size, random);
          const colour = tint && shade(tint, random);
          places.push(land.standing(place.x, place.z, place.near, scale, random, colour, 0.15));
        }
      }
      chosen.push({ model, k, places });
      yield;
    }
  }
}
