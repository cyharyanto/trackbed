// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// How plants are drawn: they bend in the wind, and shrink away where their kind ends.

/** shared: values that all plants share and that change while driving: wind, eye, treeRange and ranges.
 *
 * Plants bend in the wind, keep their fullness at a distance, and shrink away at the edge of what is planted. fade and from name the distances where
 * they end and begin. thin: the most plants in a mesh, of which fewer are drawn the further away they are, each wider, so that the land stays covered.
 * Both sides of a leaf are lit alike, and light comes through it, so a crown reads as one soft mass and not as patches. */
export function plantShader(
  material,
  shared,
  {
    fade = null,
    from = null,
    thin = 0,
    sway = 0,
    size = 1024,
    soft = 0.55,
    up = 0,
    part = null,
  } = {},
) {
  const { wind, eye, treeRange } = shared;
  const ranges = {
    fadeOut: shared.ranges[fade],
    fadeIn: shared.ranges[from],
    dense: shared.ranges.dense,
  };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { wind, eye, treeRange });
    for (const [name, value] of Object.entries(ranges)) {
      if (value) {
        shader.uniforms[name] = value;
      }
    }
    shader.vertexShader =
      `uniform float wind, treeRange, fadeOut, fadeIn, dense; uniform vec3 eye;\n${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 root = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        ${fade ? 'transformed *= 1.0 - smoothstep(fadeOut * 0.7, fadeOut, distance(root.xz, eye.xz));' : ''}
        ${from ? 'transformed *= smoothstep(fadeIn * 0.65, fadeIn * 0.95, distance(root.xz, eye.xz));' : ''}
        ${thin ? `float part = min(1.0, pow(dense / max(distance(root.xz, eye.xz), 0.01), 1.4)); transformed *= clamp((part - float(gl_InstanceID) / ${thin.toFixed(1)}) / part * 5.0, 0.0, 1.0); transformed.xz *= min(3.0, inversesqrt(part));` : ''}
        ${part ? `if (distance(root.xz, eye.xz) ${part === 'near' ? '>' : '<='} treeRange) transformed *= 0.0;` : ''}
        ${
          sway
            ? `float gust = sin(wind * 1.3 + root.x * 0.35 + root.z * 0.21) * 0.6 + sin(wind * 3.1 + root.x * 1.7) * 0.25 + 0.25;
        transformed.xz += vec2(0.8, 0.45) * gust * ${sway.toFixed(4)} * max(position.y, 0.0) * max(position.y, 0.0);`
            : ''
        }
      #endif`,
      );
    if (soft) {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <normal_fragment_begin>',
          `vec3 normal = normalize(mix(normalize(vNormal), (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, ${up.toFixed(2)})), nonPerturbedNormal = normal; float faceDirection = 1.0;
      #if NUM_DIR_LIGHTS > 0
        normal = normalize(normal + directionalLights[0].direction * ${soft.toFixed(2)});
      #endif`,
        )
        .replace('#include <normal_fragment_maps>', '');
    }
    if (part) {
      // Against the light one sees the side of a crown that lies in its own shade.
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      #if NUM_DIR_LIGHTS > 0
        outgoingLight *= mix(1.0, ${part === 'far' ? '0.42' : '0.62'}, smoothstep(0.1, 0.95, dot(normalize(-vViewPosition), directionalLights[0].direction)));
      #endif
      #include <opaque_fragment>`,
      );
    }
    if (part && material.alphaMap) {
      // A crown is thousands of small leaves that look every way, so it has no gloss like one smooth surface.
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_physical_fragment>',
        '#include <lights_physical_fragment>\nmaterial.specularColor *= 0.2; material.specularF90 = 0.12;',
      );
    }
    if (material.alphaMap) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <alphatest_fragment>',
        `
      vec2 texel = vAlphaMapUv * ${size.toFixed(1)}; vec2 dx = dFdx(texel), dy = dFdy(texel);
      diffuseColor.a *= 1.0 + max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy)))) * 0.28;
      #include <alphatest_fragment>`,
      );
    }
  };
  material.customProgramCacheKey = () =>
    `plant ${fade} ${from} ${thin} ${sway} ${size} ${soft} ${up} ${part}`;
}
