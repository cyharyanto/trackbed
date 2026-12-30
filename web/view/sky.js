// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// A photographed sky lights the scene. The sun or moon is found in the picture, so shadows fall the right way.

import * as THREE from 'three';

// name and clock: what the first screen calls it, and when a drive then starts. turned: the same photograph seen the other way round, so that the evening sun
// becomes the morning sun on the opposite side. mist: see mist.js. strength: sun or moon. light: how much the sky lights the shade. sky: how bright the sky itself looks. haze: its colour far away.
export const TIMES = {
  dawn: {
    name: 'Misty morning',
    clock: '06:10',
    picture: 'evening',
    turned: true,
    sun: '#ffb066',
    strength: 5,
    light: 0.5,
    exposure: 0.78,
    sky: 0.75,
    haze: '#c9a27c',
    clear: 0.6,
    limit: 7,
    mist: {
      thick: 0.0045,
      height: 8,
      colour: '#c4ab98',
      bright: 0.5,
      glow: '#ffbe73',
      glare: 1.25,
    },
  },
  day: {
    name: 'Day',
    clock: '09:30',
    picture: 'day',
    sun: '#fff0dc',
    strength: 4.8,
    light: 0.72,
    exposure: 0.7,
    sky: 1,
    haze: null,
    clear: 1,
    limit: 24,
  },
  evening: {
    name: 'Evening',
    clock: '17:40',
    picture: 'evening',
    sun: '#ff9a55',
    strength: 5.4,
    light: 0.45,
    exposure: 0.72,
    sky: 0.62,
    haze: '#b58768',
    clear: 0.75,
    limit: 24,
  },
  night: {
    name: 'Night',
    clock: '21:00',
    picture: 'night',
    sun: '#8fb0f0',
    strength: 1.25,
    light: 0.24,
    exposure: 0.9,
    sky: 0.11,
    tint: '#5f86d8',
    haze: '#070b14',
    clear: 0.6,
    limit: 4,
  },
};

/** The light at a time on the clock, as one of TIMES. */
export function lightAt(clock) {
  const [hours, minutes] = clock.split(':').map(Number);
  const hour = hours + minutes / 60;
  if (hour < 5 || hour >= 20) {
    return 'night';
  }
  if (hour < 7.5) {
    return 'dawn';
  }
  return hour < 16.5 ? 'day' : 'evening';
}

export class Sky {
  /** mood: one of TIMES, or what the weather makes of it. sight: how far one sees, in metres, when the weather limits it. */
  constructor(scene, renderer, texture, mood, quality, reach, shadow = reach) {
    const { data, width, height } = texture.image;
    Object.assign(this, { scene, reach, mood });
    // City glow in the night photograph is turned to moonlight.
    if (mood.tint && !texture.tinted) {
      const to = new THREE.Color(mood.tint);
      const half = data instanceof Uint16Array;
      const get = v => (half ? THREE.DataUtils.fromHalfFloat(v) : v);
      const put = v => (half ? THREE.DataUtils.toHalfFloat(v) : v);
      for (let i = 0; i < data.length; i += 4) {
        const grey = get(data[i]) * 0.3 + get(data[i + 1]) * 0.59 + get(data[i + 2]) * 0.11;
        ['r', 'g', 'b'].forEach((c, k) => {
          data[i + k] = put(get(data[i + k]) * 0.15 + grey * to[c] * 2.4);
        });
      }
      texture.tinted = texture.needsUpdate = true;
    }
    const half = data instanceof Uint16Array;
    const read = i => (half ? THREE.DataUtils.fromHalfFloat(data[i]) : data[i]);
    // Find the brightest place in the upper half, and the colour along the horizon.
    let best = -1;
    let at = [0, 0];
    const horizon = new THREE.Color(0, 0, 0);
    let count = 0;
    for (let y = 0; y < height * 0.5; y += 2) {
      for (let x = 0; x < width; x += 2) {
        const i = (y * width + x) * 4;
        const v = read(i) + read(i + 1) + read(i + 2);
        if (v > best) {
          best = v;
          at = [x, y];
        }
      }
    }
    for (let x = 0; x < width; x += 4) {
      const i = (Math.floor(height * 0.47) * width + x) * 4;
      horizon.r += read(i);
      horizon.g += read(i + 1);
      horizon.b += read(i + 2);
      count++;
    }
    horizon.multiplyScalar(1 / count);
    const around = (at[0] / width - 0.5) * 2 * Math.PI;
    const down = (at[1] / height) * Math.PI;
    this.sun = new THREE.Vector3(
      Math.cos(around) * Math.sin(down),
      Math.cos(down),
      Math.sin(around) * Math.sin(down),
    );
    this.sun.y = Math.max(this.sun.y, 0.16);
    if (mood.turned) {
      this.sun.x *= -1;
      this.sun.z *= -1;
    }
    this.sun.normalize();
    scene.backgroundRotation.y = scene.environmentRotation.y = mood.turned ? Math.PI : 0;

    // The lamp below stands for the sun itself, so its glare is taken out of the light from the picture.
    const limited = texture.clone();
    limited.image = { ...texture.image, data: new data.constructor(data) };
    const most = half ? THREE.DataUtils.toHalfFloat(mood.limit) : mood.limit;
    for (let i = 0; i < limited.image.data.length; i++) {
      if (i % 4 !== 3 && read(i) > mood.limit) {
        limited.image.data[i] = most;
      }
    }
    limited.needsUpdate = true;
    const maker = new THREE.PMREMGenerator(renderer);
    scene.environment = maker.fromEquirectangular(limited).texture;
    scene.environmentIntensity = mood.light;
    limited.dispose();
    maker.dispose();
    scene.background = texture;
    scene.backgroundIntensity = mood.sky;
    renderer.toneMappingExposure = mood.exposure;
    scene.fog = new THREE.Fog(
      mood.haze ? new THREE.Color(mood.haze) : horizon,
      mood.sight ? 0 : reach * 4 * mood.clear,
      mood.sight ?? (reach < 60 ? 900 : 6500) * mood.clear,
    );

    this.light = new THREE.DirectionalLight(mood.sun, mood.strength);
    this.light.castShadow = true;
    this.light.shadow.bias = -0.00035;
    this.light.shadow.radius = 2;
    this.setReach(shadow, quality);
    scene.add(this.light, this.light.target);
  }

  /** How far around the train shadows fall, in metres. */
  setReach(reach, quality) {
    const { shadow } = this.light;
    this.reach = reach;
    this.texel = (reach * 2) / quality.shadow;
    shadow.mapSize.setScalar(quality.shadow);
    shadow.normalBias = (reach / quality.shadow) * 1.8;
    Object.assign(shadow.camera, {
      left: -reach,
      right: reach,
      top: reach,
      bottom: -reach,
      near: 1,
      far: reach * 8,
    });
    shadow.camera.updateProjectionMatrix();
  }

  follow(point) {
    // Moving the shadow in whole texels, seen from the light, keeps its edges still.
    const look = new THREE.Matrix4().lookAt(
      this.sun,
      new THREE.Vector3(),
      new THREE.Vector3(0, 1, 0),
    );
    const back = look.clone().invert();
    const place = point.clone().applyMatrix4(back);
    place.x = Math.round(place.x / this.texel) * this.texel;
    place.y = Math.round(place.y / this.texel) * this.texel;
    this.light.target.position.copy(place.applyMatrix4(look));
    this.light.position.copy(this.light.target.position).addScaledVector(this.sun, this.reach * 4);
  }
}
