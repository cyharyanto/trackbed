// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Stations, bridges, tunnels, buildings, crossings and fences. Platforms come from the engine. The rest comes from
// the route's trackbed-scenery.json, and is only for show. Each kind of thing has its builder in structures/.

import * as THREE from 'three';
import { keepStill } from './still-scene.js';
import { Animals } from './animals.js';
import { farmSites, settle } from './land/farms.js';
import { Terraces, sowBesideLine } from './land/rice-fields.js';
import { townSites } from './land/towns.js';
import { villageHouses } from './land/villages.js';
import { bridge, stream, tunnel, viaduct } from './structures/bridges.js';
import { picnic, shed, signalbox } from './structures/buildings.js';
import { crossing, footcrossing } from './structures/crossings.js';
import { farms } from './structures/farm.js';
import { fences } from './structures/fences.js';
import { followRice, riceFields } from './structures/rice-fields.js';
import { silos } from './structures/silos.js';
import { Site } from './structures/site.js';
import { platform } from './structures/station.js';
import { village, villageRoads } from './structures/village.js';

const SEEN = 700; // metres from which a herd is drawn
const POSTS_SEEN = 600; // metres from which the posts of a fence are drawn, and its wire
const WIRE_SEEN = 170;
const TELEGRAPH_SEEN = 420; // metres from which the wires of the telegraph are drawn

/** The builder for each type of feature in trackbed-scenery.json. */
const BUILDERS = {
  tunnel,
  bridge,
  viaduct,
  signalbox,
  shed,
  silos,
  footcrossing,
  crossing,
  picnic,
};

export class Structures {
  constructor(scene, materials, plants, railway, scenery, land, size, night) {
    const others = new Set(scene.children);
    this.site = new Site(scene, materials, plants, land, size, night);
    this.site.making = 'platform';
    railway.platforms.forEach((place, i) => platform(this.site, place, i));
    for (const feature of scenery.features) {
      this.site.making = feature.type;
      BUILDERS[feature.type]?.(this.site, feature);
    }
    this.site.making = 'stream';
    land.crossings.filter(v => v.water).forEach(v => stream(this.site, v));
    this.site.making = 'fence';
    if (this.site.small) {
      fences(this.site, railway.track, scenery.features);
    }
    this.country(scenery.around, land);
    this.farm(railway, land);
    this.#settle(scene.children.filter(thing => !others.has(thing)));
  }

  /** Buildings stay where they are, so their places are worked out once and not for every picture. Only the windmills turn. */
  #settle(things) {
    const turning = new Set(this.wheels);
    for (const thing of things) {
      thing.updateMatrixWorld(true);
      let moves = false;
      thing.traverse(part => {
        part.matrixAutoUpdate = turning.has(part);
        moves ||= part.matrixAutoUpdate;
      });
      if (!moves) {
        keepStill(thing);
      }
    }
  }

  /** The villages and fields of a real place. The map says where they are, and the landscape file how they look. */
  country(around, land) {
    this.rice = [];
    const { village: paints, rice } = land.climate;
    if (!around || !paints) {
      return;
    }
    villageRoads(this.site, around.roads);
    land.villages = village(this.site, villageHouses(land, around), paints);
    if (rice?.besideLine && land.cover) {
      sowBesideLine(land, land.villages, rice.besideLine);
    }
    let plots = [];
    if (rice && land.cover) {
      const terraces = new Terraces(rice).lay(land, land.villages);
      plots = [...terraces.plots.values()];
      land.terraces = plots.length ? terraces : null;
    }
    this.rice = riceFields(this.site, plots, rice?.looks ?? {});
    land.fine.push(...land.villages, ...plots);
  }

  /** The farms that the landscape file asks for, with their herds. */
  farm(railway, land) {
    const { farms: spec, animals } = land.climate;
    // The town comes first, and the farms leave its place free.
    land.towns = townSites(land, railway, land.climate.town);
    this.farmland = farmSites(land, railway, spec);
    this.wheels = [];
    this.fences = [];
    this.telegraphs = [];
    if (this.farmland) {
      settle(land, this.farmland);
      Object.assign(this, farms(this.site, this.farmland, railway.track, land.climate));
    }
    this.animals = new Animals(this.site.scene, land, this.farmland?.herds ?? [], animals);
  }

  /** The floor of each building, for the validator. */
  get stands() {
    return this.site.stands;
  }
  /** Everybody beside the track, for the validator. */
  get watchers() {
    return this.site.watchers;
  }

  // At night, the nearest few lamps cast real light.
  light(count) {
    this.places = this.site.lamps.map(([kit, x, y, z]) =>
      new THREE.Vector3(x, y, z)
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), kit.group.rotation.y)
        .add(kit.group.position),
    );
    this.bulbs = this.site.night
      ? Array.from({ length: Math.min(count, this.places.length) }, () => {
          const bulb = new THREE.PointLight(
            '#ffc67a',
            this.site.small ? 7 : 60,
            this.site.small ? 11 : 34,
            2,
          );
          this.site.scene.add(bulb);
          return bulb;
        })
      : [];
  }

  /** eye: where the picture is seen from. train: where the player's train is, or null while it stands. */
  follow(eye, { elapsed = 0, train = null } = {}) {
    this.wheels.forEach((wheel, i) => {
      wheel.rotation.z -= elapsed * (1.1 + (i % 3) * 0.25);
    });
    this.animals.follow(eye, elapsed, train, SEEN);
    for (const { posts, wire, middle, radius } of this.fences) {
      const away = middle.distanceTo(eye) - radius;
      posts.forEach(mesh => {
        mesh.visible = away < POSTS_SEEN;
      });
      wire.visible = away < WIRE_SEEN;
    }
    for (const { mesh, middle, radius } of this.telegraphs) {
      mesh.visible = middle.distanceTo(eye) - radius < TELEGRAPH_SEEN;
    }
    followRice(this.rice, eye, !this.shown);
    this.shown = true;
    this.#lightNear(eye);
  }

  #lightNear(eye) {
    if (!this.bulbs.length) {
      return;
    }
    const near = [...this.places].sort(
      (a, b) => a.distanceToSquared(eye) - b.distanceToSquared(eye),
    );
    this.bulbs.forEach((bulb, i) => bulb.position.copy(near[i]));
  }
}
