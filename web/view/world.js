// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Puts the picture together and moves the camera. Everything here can be replaced without touching the engine.

import * as THREE from 'three';
import { StillScene } from './still-scene.js';
import { Assets } from './assets.js';
import { loadMaterials } from './materials.js';
import { Cameras } from './camera/cameras.js';
import { listenToPointer } from './camera/pointer.js';
import { makeEffects } from './effects.js';
import { Hearing } from './hearing.js';
import { Land } from './land.js';
import { Watching } from './watching.js';
import { Line } from './line.js';
import { sizes } from './track/sizes.js';
import { Mist } from './mist.js';
import { loadPlants } from './plants.js';
import { LEVELS, farOf, qualityOf, ratioOf } from './quality.js';
import { seedOf } from './random.js';
import { placeScenery } from './scenery.js';
import { Sky } from './sky.js';
import { Smoke } from './smoke.js';
import { Structures } from './structures.js';
import { Trains } from './trains.js';
import { Falling, moodOf, setWet } from './weather.js';
import { Cab } from '../route/cab.js';
import { followTiles } from '../route/following.js';
import { Ground } from '../route/ground.js';
import { RouteScenery } from '../route/scenery.js';
import { RouteTrains } from '../route/vehicles.js';

const LONGEST_WAIT = 20000; // milliseconds that the first picture waits for the helpers
const MINIATURE = 0.3; // how low the mist is on a miniature railway, and how few drops of rain are around the eye

export class World {
  /** `faults` takes note of whatever could not be used. */
  constructor(canvas, level, faults) {
    this.faults = faults;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !LEVELS[level].ao && !LEVELS[level].bloom,
      powerPreference: 'high-performance',
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new StillScene();
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 14000);
    this.level = level;
    this.quality = qualityOf(level, this.renderer.capabilities);
    this.sharpness = 1;
    this.watching = new Watching(() => this.watched?.());
    this.cameras = new Cameras(this.camera, this.watching);
    this.ears = new Hearing(this.camera);
    listenToPointer(canvas, {
      drag: (dx, dy) => this.cameras.drag(dx, dy),
      zoom: by => this.cameras.zoom(by),
      tap: (x, y) => this.tap(x, y),
    });
    addEventListener('resize', () => this.resize());
  }

  /** The camera in use, one of VIEWS. */
  get view() {
    return this.cameras.view;
  }

  /** time: one of TIMES. weather: one of WEATHERS. */
  async build(railway, { time, weather }, progress) {
    this.small = railway.gauge < 0.7;
    this.railway = railway;
    this.night = time === 'night';
    const { scene, renderer, quality } = this;
    const assets = (this.assets = await new Assets(quality, progress, this.faults).open());
    const size = sizes(railway);
    const night = this.night;
    const mood = moodOf(time, weather);
    this.setReaches();
    const [materials, sky, plants] = await Promise.all([
      loadMaterials(assets),
      assets.sky(mood.picture),
      loadPlants(assets),
    ]);
    const reach = this.small ? 24 : 120;
    const scenery = placeScenery(railway);
    this.sky = new Sky(
      scene,
      renderer,
      sky,
      mood,
      quality,
      reach,
      farOf(quality, this.small).shadow,
    );
    this.mist = new Mist(mood.mist, this.sky.sun, this.small ? MINIATURE : 1);
    this.setWeather(weather);
    this.land = new Land(scene, materials, plants, railway, scenery, seedOf(railway.name), quality);
    this.land.shadeFrom(night ? null : this.sky.sun);
    this.cameras.setRailway(this.land, this.small);
    this.line = new Line(scene, materials, railway, this.land, quality);
    this.structures = new Structures(
      scene,
      materials,
      plants,
      railway,
      scenery,
      this.land,
      size,
      night,
    );
    this.structures.light(quality.ao ? 6 : 3);
    // The train starts at the middle of the picture's coordinates. The helpers begin there while the page goes on with the rest.
    this.land.callHelpers(error =>
      this.faults.add(`The land is made without helpers: ${error.message}`),
    );
    this.land.follow(0, 0);
    this.trains = new Trains(scene, materials, railway.gauge, night, this.quality.ground > 4);
    this.smoke = new Smoke(scene, this.sky, quality.smoke, this.small);
    this.camera.near = this.small ? 0.04 : 0.12;
    this.effects();
    this.resize();
  }

  /** A route from the user's device, drawn from its own files. */
  async buildRoute(railway, { time, weather }, content, progress) {
    this.small = false;
    this.railway = railway;
    this.night = time === 'night';
    this.content = content;
    const { scene, renderer, quality } = this;
    const assets = (this.assets = await new Assets(quality, () => {}, this.faults).open());
    const reach = 120;
    const mood = moodOf(time, weather);
    const [sky] = await Promise.all([
      assets.sky(mood.picture),
      content.choose(content.wanted.route, content.wanted.season, this.night, renderer),
    ]);
    this.sky = new Sky(scene, renderer, sky, mood, quality, reach);
    this.mist = new Mist(mood.mist, this.sky.sun, 1);
    this.setWeather(weather);
    const ground = (this.land = new Ground(scene, content, railway, quality.reach > 4 ? 3 : 2));
    const things = new RouteScenery(scene, content, ground, 1, quality.reach > 4 ? 2500 : 1500);
    const trains = (this.trains = new RouteTrains(scene, content, ground, this.night));
    // Mountains stand tens of kilometres away, so this air is clearer than that of a line in the woods.
    if (!mood.sight) {
      scene.fog.near = 900;
      scene.fog.far = 42000;
    }
    this.camera.far = 60000;
    await ground.around(0, 0, (done, all) => progress(done, all * 2));
    await ground.afar(0, 0);
    await things.around(0, 0, (done, all) => progress(all + done, all * 2));
    followTiles(ground, things);
    this.cameras.setRailway(ground, false);
    this.structures = {
      follow: eye => {
        things.follow(eye);
        trains.follow(eye);
      },
    };
    this.things = ground.things = things;
    this.line = { follow() {}, setSwitches() {}, show() {}, setQuality() {} };
    // The pictures on these shapes were painted for even light, so the shaded side gets more of the sky than bare paint would.
    scene.environmentIntensity *= 1.7;
    this.smoke = new Smoke(scene, this.sky, quality.smoke, false);
    this.camera.near = 0.25;
    this.effects();
    this.resize();
  }

  /** Rain and snow fall around the eye, and rain wets everything under the open sky. */
  setWeather(weather) {
    this.weather = weather;
    if (weather.fall) {
      this.falling = new Falling(this.scene, weather.fall, {
        count: this.quality.drops * (this.small ? MINIATURE : 1),
        light: this.sky.mood.light,
        small: this.small,
      });
    }
  }

  /** Whether the eye is under the roof of a vehicle. The cars of a miniature railway have none. */
  get roofed() {
    return !this.small && (this.view === 'cab' || this.view === 'rider');
  }

  /** Makes every shader before the drive starts. Made on first sight, they would stop the picture for a second or more. */
  async warm() {
    const { renderer, scene, camera } = this;
    const target = this.composer?.renderTarget1 ?? null;
    const samples = this.land?.samples?.() ?? [];
    scene.add(...samples);
    const seen = [];
    scene.traverse(o => {
      if (!o.visible && !o.isLight) {
        seen.push(o);
        o.visible = true;
      }
    });
    renderer.setRenderTarget(target);
    try {
      await renderer.compileAsync(scene, camera);
      // One picture of everything, wherever it stands, hands the shapes and photographs to the graphics card.
      const culled = [];
      scene.traverse(o => {
        if (o.frustumCulled && !o.isLight) {
          culled.push(o);
          o.frustumCulled = false;
        }
      });
      renderer.render(scene, camera);
      for (const o of culled) {
        o.frustumCulled = true;
      }
    } finally {
      renderer.setRenderTarget(null);
      for (const o of seen) {
        o.visible = false;
      }
      scene.remove(...samples);
    }
  }

  effects() {
    this.composer?.dispose();
    const { composer, ao } = makeEffects(this.renderer, this.scene, this.camera, this.quality, {
      small: this.small,
      fine: this.level === 'ultra',
    });
    this.composer = composer;
    this.ao = ao;
  }

  /** Tells the plants' shaders how far each kind is drawn. */
  setReaches() {
    const { treeRange, ranges } = this.assets;
    const far = farOf(this.quality, this.small);
    treeRange.value = far.tree;
    for (const name in ranges) {
      ranges[name].value = far[name];
    }
  }

  /** Changes the level during a drive. The picture stops for a moment, because the land is made anew before it is shown. */
  setLevel(level) {
    this.level = level;
    this.quality = qualityOf(level, this.renderer.capabilities);
    this.land.setQuality(this.quality);
    this.line.setQuality(this.quality);
    this.setReaches();
    if (this.railway && !this.content) {
      this.sky.setReach(farOf(this.quality, this.small).shadow, this.quality);
    }
    this.sky.light.shadow.map?.dispose();
    this.sky.light.shadow.map = null;
    this.effects();
    this.resize();
    if (!this.content) {
      this.shown = false;
    }
  }

  /** Draws fewer points, or all of them again. share: of the full number along one side. */
  sharpen(share) {
    this.sharpness = share;
    this.resize();
  }

  resize() {
    const { innerWidth: w, innerHeight: h } = window;
    const full = ratioOf(this.quality, { width: w, height: h, dense: devicePixelRatio });
    this.renderer.setPixelRatio(full * this.sharpness);
    this.renderer.setSize(w, h, false);
    this.composer?.setPixelRatio(this.renderer.getPixelRatio());
    this.composer?.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Follows the vehicle under a place on the screen, if there is one. */
  tap(x, y) {
    if (this.view === 'cab') {
      return;
    }
    const place = new THREE.Vector2(
      (x / window.innerWidth) * 2 - 1,
      1 - (y / window.innerHeight) * 2,
    );
    const caster = new THREE.Raycaster();
    caster.setFromCamera(place, this.camera);
    this.watching.pick(caster.ray, this.small);
  }

  /** The cab that came with the engine, if it has one. */
  async openCab(canvas, roster, instruments) {
    const picture = roster.find(v => v.driven)?.cab?.picture;
    if (!picture) {
      return;
    }
    const cab = new Cab(this.content, canvas, this.night);
    const opened = this.faults.without('cab', () => cab.open(picture, instruments), false);
    if (await opened) {
      this.cab = this.cameras.cab = cab;
      cab.show(this.view === 'cab');
    }
  }

  setView(view) {
    this.cab?.show(view === 'cab');
    this.cameras.setView(view);
    this.trains.vehicles.forEach((v, i) =>
      this.trains.look(v, view === 'cab' && i === this.driven),
    );
  }

  setRoster(roster) {
    this.trains.setRoster(roster);
    this.driven = Math.max(
      0,
      roster.findIndex(v => v.driven),
    );
    this.watching.setTrain(
      this.trains.vehicles.filter(v => v.player),
      this.trains.vehicles[this.driven],
    );
    this.setView(this.view);
  }

  /** Where the driven engine, the `count` nearest cars and up to `more` other locomotives within `reach` metres are heard from. */
  hearing(count, more = 0, reach = 0) {
    const { view, driven } = this;
    const seat = this.watching.vehicle(view);
    return this.ears.measure(this.trains.vehicles, { driven, view, seat, count, more, reach });
  }

  /** Brings the land around the place where the drive opens. Returns whether the first picture can be drawn: ask again until it can. */
  prepare(state) {
    if (!this.land.helpers) {
      return true; // the first picture makes it then, however long that takes
    }
    this.trains.place(state.vehicles, state.vehicleSize, state);
    this.moveCamera(this.watching.vehicle(this.view), state, 0);
    const { x, z } = this.camera.position;
    this.land.follow(x, z);
    this.preparedFrom ??= performance.now();
    return this.land.isReady || performance.now() - this.preparedFrom > LONGEST_WAIT;
  }

  render(state, elapsed) {
    const { trains, camera, renderer } = this;
    trains.place(state.vehicles, state.vehicleSize, state);
    const engine = trains.vehicles[this.driven];
    if (!engine) {
      return;
    }
    const seen = this.watching.vehicle(this.view);
    const at = seen.group.position;
    const short = this.watching.vehicles.filter(v => v.group.position.distanceTo(at) < 75);
    const middle = short[Math.floor((short.length - 1) / 2)].group.position;
    this.hidden = this.land.nearest(at.x, at.z).kind === 1;
    this.moveCamera(seen, state, elapsed);
    this.mist.follow(at.y, this.hidden && !this.cameras.waiting, state.time, elapsed);
    camera.updateMatrixWorld();
    const { x, z } = camera.position;
    this.falling?.follow(camera, {
      elapsed,
      seat: this.roofed ? seen : null,
      covered: this.hidden && !this.cameras.waiting,
      height: this.renderer.domElement.height,
    });
    setWet(this.weather.wet ?? 0, this.roofed);
    this.assets.wind.value = state.time % 10000;
    this.assets.eye.value.copy(camera.position);
    this.inTunnel = this.land.nearest(engine.group.position.x, engine.group.position.z).kind === 1;
    if (engine.light) {
      engine.light.intensity = this.night || this.inTunnel ? engine.light.userData.full : 0;
    }
    this.land.follow(x, z, !this.shown);
    this.line.follow(x, z, elapsed);
    this.structures.follow(camera.position, {
      elapsed: Math.min(elapsed, 0.1),
      train: state.speed > 1 ? engine.group.position : null,
    });
    const names = state.vehicleFields;
    const size = state.vehicleSize;
    const value = i => {
      const out = {};
      names.forEach((name, n) => {
        out[name] = state.vehicles[i * size + n];
      });
      return out;
    };
    if (elapsed > 0) {
      this.smoke.emit(trains.vehicles, value, Math.min(elapsed, 0.1), at => {
        const near = this.land.nearest(at.x, at.z);
        return near.kind === 1 && near.distance < 3;
      });
      this.smoke.update(Math.min(elapsed, 0.1), camera);
    }
    // Shadows are sharpest where the eye is looking.
    const focus =
      this.view === 'chase' || this.view === 'lineside'
        ? seen.group.position.clone().lerp(middle, 0.35)
        : camera.position
            .clone()
            .add(
              new THREE.Vector3(0, 0, -this.sky.reach * 0.45)
                .applyQuaternion(camera.quaternion)
                .setY(0),
            );
    this.sky.follow(focus);
    renderer.info.autoReset = false;
    renderer.info.reset();
    if (this.composer) {
      this.composer.render(elapsed);
    } else {
      renderer.render(this.scene, camera);
    }
    this.triangles = renderer.info.render.triangles;
    this.shown = true;
  }

  moveCamera(vehicle, state, elapsed) {
    this.cameras.follow(vehicle, state, { elapsed, hidden: this.hidden });
  }
}
