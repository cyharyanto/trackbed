// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The material of the ground.

import * as THREE from 'three';

/** Grass, dry grass and bare earth, mixed by the first two numbers of each point's colour. The third is shade. */
export function groundMaterial(maps) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  // The land sets these to suit the climate.
  const tones = (material.userData.tones = {
    grassTone: new THREE.Color(),
    dryTone: new THREE.Color(),
    dirtTone: new THREE.Color(),
  });
  material.onBeforeCompile = shader => {
    for (const [name, value] of [...Object.entries(maps), ...Object.entries(tones)]) {
      shader.uniforms[name] = { value };
    }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 place; varying vec3 upward;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nplace = (modelMatrix * vec4(position, 1.0)).xyz; upward = normal;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <color_pars_fragment>',
        `#include <color_pars_fragment>
        varying vec3 place; varying vec3 upward;
        uniform vec3 grassTone, dryTone, dirtTone;
        uniform sampler2D grass, dry, dirt, grassNormal, dryNormal, dirtNormal;
        // The same picture at two sizes, so that its repeat does not show.
        vec3 both(sampler2D map, vec2 at, vec2 dx, vec2 dy) { return mix(textureGrad(map, at, dx, dy).rgb, textureGrad(map, at * 0.171 + 0.37, dx * 0.171, dy * 0.171).rgb, 0.45); }
        vec3 mixed(vec2 at, vec2 dx, vec2 dy, vec3 kind) { return both(grass, at, dx, dy) * grassTone * kind.x + both(dry, at, dx, dy) * dryTone * kind.y + both(dirt, at, dx, dy) * dirtTone * kind.z; }
        vec3 kinds() { float bare = vColor.g, arid = vColor.r * (1.0 - bare); return vec3(1.0 - arid - bare, arid, bare); }`,
      )
      .replace(
        '#include <map_fragment>',
        `vec2 at = place.xz / 2.1; vec3 kind = kinds();
        // From above, a picture is stretched down a steep face. There it is laid on from the side.
        vec3 facing = pow(abs(normalize(upward)), vec3(5.0)); facing /= facing.x + facing.y + facing.z;
        vec3 px = dFdx(place) / 2.1, py = dFdy(place) / 2.1, laid = vec3(0.0);
        if (facing.y > 0.02) laid += facing.y * mixed(at, px.xz, py.xz, kind);
        if (facing.x > 0.02) laid += facing.x * mixed(place.zy / 2.1, px.zy, py.zy, kind);
        if (facing.z > 0.02) laid += facing.z * mixed(place.xy / 2.1, px.xy, py.xy, kind);
        diffuseColor.rgb *= laid;`,
      )
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.b;')
      .replace(
        '#include <normal_fragment_maps>',
        `vec3 bump = (texture2D(grassNormal, at).xyz * kind.x + texture2D(dryNormal, at).xyz * kind.y + texture2D(dirtNormal, at).xyz * kind.z) * 2.0 - 1.0;
        normal = normalize((viewMatrix * vec4(normalize(upward + vec3(bump.x, 0.0, -bump.y) * 1.1), 0.0)).xyz);`,
      );
  };
  return material;
}
