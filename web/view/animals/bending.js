// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Teaches a material to bend an animal at its joints. Each animal of a herd says how it is held in `held`: the turn of the neck and of the
// head, how far through a stride it is (below zero while it stands), and how far it lies down.

const STRIDE = 0.42; // how far a leg swings to each side, in radians

/** How far an animal walks in one stride. A hoof on the ground must not slide: during half of a stride the body passes over it. */
export const strideOf = hip => 4 * hip * Math.sin(STRIDE);

const JOINTS = `
attribute vec2 bend;
attribute vec4 limb, pivot, held;
uniform vec4 collar;
vec2 turned(vec2 p, vec2 about, float angle) {
  vec2 q = p - about;
  float s = sin(angle), c = cos(angle);
  return about + vec2(q.x * c - q.y * s, q.x * s + q.y * c);
}
/* p and the result are (y, z). A positive angle swings what hangs forward, and lifts what reaches forward. */
vec2 bent(vec2 p, float still) {
  float at = fract(held.z + limb.z);
  float walks = step(0.0, held.z);
  float ground = step(at, 0.5);
  float swing = mix(-cos((at - 0.5) * 6.28318), 1.0 - 4.0 * at, ground) * ${STRIDE.toFixed(3)} * walks;
  float lift = (1.0 - ground) * sin((at - 0.5) * 6.28318) * 0.75 * walks;
  float hip = mix(swing, limb.w > 0.0 ? 1.25 : 1.4, held.w);
  float knee = mix(-lift * limb.w, limb.w > 0.0 ? -2.75 : -0.35, held.w);
  p = turned(p, mix(pivot.zw, vec2(0.0), still), knee * limb.y);
  p = turned(p, mix(pivot.xy, vec2(0.0), still), hip * limb.x);
  p = turned(p, mix(collar.zw, vec2(0.0), still), held.y * bend.y);
  return turned(p, mix(collar.xy, vec2(0.0), still), held.x * bend.x);
}
`;

/** joints: from jointsOf. */
export function bends(material, { shoulder, poll }, name) {
  material.onBeforeCompile = shader => {
    shader.uniforms.collar = { value: [...shoulder, ...poll] };
    shader.vertexShader =
      JOINTS +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          '#include <beginnormal_vertex>\n objectNormal.yz = bent(objectNormal.yz, 1.0);',
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n transformed.yz = bent(transformed.yz, 0.0);',
        );
  };
  material.customProgramCacheKey = () => 'an animal';
  material.name = name;
  return material;
}
