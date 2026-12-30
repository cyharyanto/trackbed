// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Mist that lies on the ground in the early morning. It is thickest at the rails and thins with height, so trees stand out of it, and it glows towards
// the sun. docs/design/4-picture.md explains the sum.

import * as THREE from 'three';

const PATCHY = 0.35; // how far the thickness differs from place to place, as a part of the whole
const SETTLE = 1.5; // seconds until the mist has followed a change, such as the end of a tunnel

// Three.js copies the settings of a material, but keeps lists of this kind as they are. So all materials share these.
const shared = {
  mistLayer: { value: new Float32Array(4) }, // height of its foot, thickness there per metre, metres until it is a third, time
  mistColour: { value: new Float32Array(3) },
  mistGlow: { value: new Float32Array(3) },
  mistSun: { value: new Float32Array(3) },
};
const DECLARED = `
uniform vec4 mistLayer; uniform vec3 mistColour, mistGlow, mistSun;`;

/** Shader code: `veil` looks from `eye` along `way`, both in metres in the world. It gives the colour of the mist and, as the fourth number, how much of what lies behind it is hidden. */
const VEIL = `${DECLARED}
vec4 veil(vec3 eye, vec3 way) {
  float away = length(way), thick = mistLayer.y;
  vec3 towards = way / max(away, 0.001);
  // The thickness along the way, added up: it falls by the same part with every metre of height.
  float climb = way.y / mistLayer.z, start = exp(-max(0.0, eye.y - mistLayer.x) / mistLayer.z);
  float mean = abs(climb) < 0.001 ? 1.0 : (1.0 - exp(-climb)) / climb;
  vec2 place = (eye.xz + way.xz) * 0.013;
  float patches = sin(place.x + sin(place.y * 1.7 + mistLayer.w * 0.03)) * sin(place.y - mistLayer.w * 0.02);
  float passed = thick * away * start * min(mean, 60.0) * (1.0 + ${PATCHY} * patches);
  float glow = pow(max(dot(towards, mistSun), 0.0), 6.0);
  return vec4(mix(mistColour, mistGlow, glow), 1.0 - exp(-passed));
}`;

/** The same for a shader that is written out in full and gets its settings from `shared`. */
export const mistForShader = { code: VEIL, settings: shared };

/** Teaches every material of Three.js, and the sky, to draw the mist. It must happen before the first material is used. */
function teach() {
  const { ShaderChunk, ShaderLib } = THREE;
  ShaderChunk.fog_pars_vertex += '\n#ifdef USE_FOG\nvarying vec3 vMistWay;\n#endif';
  ShaderChunk.fog_vertex +=
    '\n#ifdef USE_FOG\nvMistWay = mvPosition.xyz * mat3(viewMatrix);\n#endif';
  ShaderChunk.fog_pars_fragment += `\n#ifdef USE_FOG\nvarying vec3 vMistWay;${VEIL}\n#endif`;
  ShaderChunk.opaque_fragment += `
#ifdef USE_FOG
if (mistLayer.y > 0.0) { vec4 mist = veil(cameraPosition, vMistWay); gl_FragColor.rgb = mix(gl_FragColor.rgb, mist.rgb, mist.a); }
#endif`;
  for (const { uniforms } of Object.values(ShaderLib)) {
    if (uniforms.fogColor) {
      Object.assign(uniforms, shared);
    }
  }
  const sky = ShaderLib.backgroundCube;
  Object.assign(sky.uniforms, shared);
  sky.fragmentShader = sky.fragmentShader
    .replace('void main()', `${VEIL}\nvoid main()`)
    .replace(
      '#include <tonemapping_fragment>',
      `if (mistLayer.y > 0.0) { vec4 mist = veil(cameraPosition, normalize(vWorldDirection) * SKY); gl_FragColor.rgb = mix(gl_FragColor.rgb, mist.rgb, mist.a); }
      #include <tonemapping_fragment>`,
    )
    .replace('SKY', '4000.0');
}
teach();

export class Mist {
  /** `mood`: the thickness, height and colours, or nothing for clear air. `sun`: the way to the sun. `scale`: 1, or less for a miniature railway. */
  constructor(mood, sun, scale) {
    this.thick = (mood?.thick ?? 0) / scale;
    shared.mistLayer.value.set([0, this.thick, (mood?.height ?? 1) * scale, 0]);
    if (mood) {
      new THREE.Color(mood.colour).multiplyScalar(mood.bright).toArray(shared.mistColour.value);
      new THREE.Color(mood.glow).multiplyScalar(mood.glare).toArray(shared.mistGlow.value);
      sun.toArray(shared.mistSun.value);
    }
    this.settled = false;
  }

  /** Keeps the foot of the mist at the height of the rails near the train. There is none inside a tunnel. */
  follow(height, inTunnel, time, elapsed) {
    if (!this.thick) {
      return;
    }
    const layer = shared.mistLayer.value;
    const part = this.settled ? Math.min(1, elapsed / SETTLE) : 1;
    layer[0] += (height - layer[0]) * part;
    layer[1] += ((inTunnel ? 0 : this.thick) - layer[1]) * part;
    layer[3] = time % 10000;
    this.settled = true;
  }
}
