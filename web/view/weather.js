// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Rain and snow: a grey sky, less to see, wet surfaces, and drops or flakes around the eye. docs/design/4-picture.md explains the idea.

import * as THREE from 'three';
import { TIMES } from './sky.js';

// number: how the simulation counts the weather. sight: how far one sees, in metres, as in the simulation. wet: from 0 to 1. fall: see Falling.
export const WEATHERS = {
  clear: { number: 0, name: 'Clear' },
  rain: {
    number: 2,
    name: 'Rain',
    sight: 1000,
    wet: 1,
    fall: { speed: 8, wind: 1.6, long: 0.024, wide: 0.0024, seen: 0.6, colour: '#d3dae0' },
  },
  snow: {
    number: 1,
    name: 'Snow',
    sight: 500,
    wet: 0.25,
    fall: { speed: 1.1, wind: 0.7, long: 0, wide: 0.006, seen: 0.85, colour: '#f2f5f8' },
  },
};

export const weatherOf = number =>
  Object.values(WEATHERS).find(weather => weather.number === number) ?? WEATHERS.clear;

// How the light changes under clouds. The sun is a pale spot at most, and nearly all light comes from the whole sky.
const CLOUDED = {
  dawn: { sky: 0.3, light: 0.42, exposure: 0.82, haze: '#8d8f93' },
  day: { sky: 0.72, light: 0.85, exposure: 0.74, haze: '#a3a9ae' },
  evening: { sky: 0.3, light: 0.42, exposure: 0.8, haze: '#77787c' },
  night: { sky: 0.03, light: 0.13, exposure: 0.9, haze: '#0a0d13', tint: '#6f86b4' },
};
const SUN_THROUGH_CLOUDS = 0.07;

/** The light at a time of day, as TIMES has it, in this weather. */
export function moodOf(time, weather) {
  const mood = TIMES[time];
  if (!weather.sight) {
    return mood;
  }
  return {
    ...mood,
    ...CLOUDED[time],
    picture: 'overcast',
    turned: false,
    sun: '#dfe4ea',
    strength: mood.strength * SUN_THROUGH_CLOUDS,
    mist: null,
    sight: weather.sight,
  };
}

// Three.js copies the settings of a material, but keeps lists of this kind as they are. So all materials share this one: how wet they are, and how many
// metres around the eye stay dry, because it sits under a roof.
const wetness = { value: new Float32Array(2) };

const UNDER_A_ROOF = 2.2; // metres from the driver's eye to the walls of the cab

/** wet: from 0 to 1. roofed: whether the eye sits in a cab or a carriage. */
export function setWet(wet, roofed) {
  wetness.value.set([wet, roofed ? UNDER_A_ROOF : 0]);
}

/** Teaches the materials of Three.js to be wet: darker, because water fills the pores, and hard ones smoother, most of all where they face the sky. */
function teach() {
  const { ShaderChunk, ShaderLib } = THREE;
  Object.assign(ShaderLib.physical.uniforms, { wetness });
  Object.assign(ShaderLib.standard.uniforms, { wetness });
  ShaderChunk.lights_physical_pars_fragment = `uniform vec2 wetness;\n${ShaderChunk.lights_physical_pars_fragment}`;
  ShaderChunk.lights_physical_fragment = `
if (wetness.x > 0.0 && length(vViewPosition) > wetness.y) {
  float up = smoothstep(0.1, 0.9, dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
  float wet = wetness.x * (0.35 + 0.65 * up) * (1.0 - metalnessFactor);
  // Soil and leaves are rough and soak the water up. On stone, paint and iron it stays as a film that shines.
  float film = wetness.x * (0.3 + 0.7 * up) * (1.0 - smoothstep(0.7, 0.95, roughnessFactor));
  #ifdef USE_ALPHATEST
  film *= 0.12; // leaves and grass shed the water
  #endif
  diffuseColor.rgb = pow(max(diffuseColor.rgb, vec3(0.0001)), vec3(1.0 + 0.25 * wet)) * (1.0 - 0.38 * wet);
  roughnessFactor = mix(max(roughnessFactor, 0.95 * wetness.x), max(roughnessFactor * 0.4, 0.16), film);
}
${ShaderChunk.lights_physical_fragment}`;
}
teach();

const VERTEX = `
attribute vec3 place;
uniform vec3 eye, box, drift, way;
uniform vec4 room; // half the width, the height and half the length of the vehicle that the eye sits in, and 1 if it does
uniform mat4 roomFrom;
uniform float wide, pixel, flake;
varying vec2 at;
varying float strength;
void main() {
  // Every drop stays in a box that moves with the eye: what leaves it on one side comes in on the other.
  vec3 centre = mod(place * box + drift * (0.85 + 0.3 * fract(place.x * 57.0)) - eye, box) - box * 0.5;
  centre.xz += flake * 0.12 * vec2(sin(drift.y * 1.7 + place.y * 40.0), cos(drift.y * 1.3 + place.x * 40.0));
  float away = length(centre);
  // A drop is thinner than a pixel. It is drawn one pixel wide and as much fainter.
  float half_ = max(wide, away * pixel);
  strength = min(1.0, wide / half_ * 1.6) * smoothstep(0.4, 1.4, away) * (1.0 - smoothstep(0.35, 0.5, away / box.x));
  if (room.w > 0.0) {
    vec3 inside = abs((roomFrom * vec4(centre + eye, 1.0)).xyz - vec3(0.0, room.y * 0.5, 0.0));
    if (inside.x < room.x && inside.y < room.y * 0.5 && inside.z < room.z) strength = 0.0;
  }
  vec3 look = centre / max(away, 0.001);
  vec3 along = flake > 0.5 ? normalize(cross(look, vec3(1.0, 0.0, 0.01))) * half_ : way;
  vec3 across = normalize(cross(look, along)) * half_;
  at = position.xy * 2.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(eye + centre + across * at.x + along * at.y, 1.0);
}`;
const FRAGMENT = `
uniform vec3 colour;
uniform float seen, flake;
varying vec2 at;
varying float strength;
void main() {
  float shape = flake > 0.5 ? 1.0 - smoothstep(0.5, 1.0, length(at)) : (1.0 - at.x * at.x) * (1.0 - at.y * at.y);
  float a = seen * strength * shape;
  if (a < 0.004) discard;
  gl_FragColor = vec4(colour, a);
  #include <colorspace_fragment>
}`;

/** Drops or flakes around the eye. They fall in the world, so from a moving train rain slants, as it does in reality. */
export class Falling {
  #last = null;

  /** light: how bright the day is, from 0 to 1. small: whether the railway is a miniature. */
  constructor(scene, { speed, wind, long, wide, seen, colour }, { count, light, small }) {
    const quad = new THREE.PlaneGeometry(1, 1);
    const shape = new THREE.InstancedBufferGeometry();
    shape.index = quad.index;
    shape.setAttribute('position', quad.attributes.position);
    const places = Float32Array.from({ length: count * 3 }, () => Math.random());
    shape.setAttribute('place', new THREE.InstancedBufferAttribute(places, 3));
    shape.instanceCount = count;
    const box = small ? [16, 10, 16] : [36, 22, 36]; // metres
    this.long = long;
    this.velocity = new THREE.Vector3(wind, -speed, wind * 0.4);
    this.seen = seen;
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      uniforms: {
        eye: { value: new THREE.Vector3() },
        box: { value: new THREE.Vector3(...box) },
        drift: { value: new THREE.Vector3() },
        way: { value: new THREE.Vector3() },
        room: { value: new THREE.Vector4() },
        roomFrom: { value: new THREE.Matrix4() },
        wide: { value: wide },
        pixel: { value: 0.0006 },
        flake: { value: long ? 0 : 1 },
        colour: { value: new THREE.Color(colour).multiplyScalar(light) },
        seen: { value: seen },
      },
    });
    this.mesh = new THREE.Mesh(shape, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.name = 'weather';
    scene.add(this.mesh);
  }

  /** seat: the vehicle that the eye sits in, if it does. covered: whether the eye is in a tunnel. */
  follow(camera, { elapsed, seat, covered, height }) {
    const { uniforms } = this.material;
    const moved = this.#last ? camera.position.clone().sub(this.#last) : new THREE.Vector3();
    this.#last = camera.position.clone();
    // The camera sees a streak: the way of the drop against the eye, while a picture is taken. A cut to another place is no movement.
    const eyeSpeed =
      elapsed > 0 && moved.length() < 4 ? moved.divideScalar(elapsed) : moved.set(0, 0, 0);
    uniforms.eye.value.copy(camera.position);
    uniforms.drift.value.addScaledVector(this.velocity, elapsed);
    uniforms.way.value.copy(this.velocity).sub(eyeSpeed).multiplyScalar(this.long);
    uniforms.pixel.value = Math.tan((camera.fov * Math.PI) / 360) / height;
    uniforms.seen.value = covered ? 0 : this.seen;
    if (seat) {
      uniforms.room.value.set(seat.width / 2 + 0.05, seat.height, seat.length / 2, 1);
      uniforms.roomFrom.value.copy(seat.group.matrixWorld).invert();
    } else {
      uniforms.room.value.w = 0;
    }
  }
}
