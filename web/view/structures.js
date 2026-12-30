// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Stations, bridges, tunnels, buildings, crossings and fences. Platforms come from the engine. The rest comes from
// the route's trackbed-scenery.json, and is only for show. Each kind of thing has its builder in structures/.

import * as THREE from 'three';
import { bridge, stream, tunnel, viaduct } from './structures/bridges.js';
import { picnic, shed, signalbox } from './structures/buildings.js';
import { crossing, footcrossing } from './structures/crossings.js';
import { fences } from './structures/fences.js';
import { Site } from './structures/site.js';
import { platform } from './structures/station.js';

/** The builder for each type of feature in trackbed-scenery.json. */
const BUILDERS = { tunnel, bridge, viaduct, signalbox, shed, footcrossing, crossing, picnic };

export class Structures {
  constructor(scene, materials, plants, railway, scenery, land, size, night) {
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

  follow(eye) {
    if (!this.bulbs.length) {
      return;
    }
    const near = [...this.places].sort(
      (a, b) => a.distanceToSquared(eye) - b.distanceToSquared(eye),
    );
    this.bulbs.forEach((bulb, i) => bulb.position.copy(near[i]));
  }
}
