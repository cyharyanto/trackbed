// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// What is done to a picture after the scene is drawn: shade in corners, light that spills over, and the tones of a photograph.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Pass } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { mistForShader } from './mist.js';

// Draws the scene once, keeping its depth for the shading pass that follows.
class ScenePass extends Pass {
  constructor(scene, camera) {
    super();
    Object.assign(this, { scene, camera, needsSwap: false });
  }
  render(renderer, write, read) {
    renderer.setRenderTarget(read);
    renderer.clear();
    renderer.render(this.scene, this.camera);
  }
}

/** Shade in corners. depth: the depths of the drawn scene. small: whether the railway is a miniature. */
function cornerShade(scene, camera, depth, { small, fine }) {
  const ao = new GTAOPass(scene, camera, 4, 4);
  ao.setGBuffer(depth);
  // A blade of grass one pixel wide, or a gap between two leaves, has no surface to be shaded, and would come out black.
  ao.gtaoMaterial.fragmentShader = ao.gtaoMaterial.fragmentShader.replace(
    'ao = pow(ao, scale);',
    `ao = pow(ao, scale);
        { vec2 px = 1.0 / resolution; float here = viewPos.z, most = 0.05 + abs(here) * 0.01;
          #define AWAY(d) (getViewPosition(vUv + d * px, getDepth(vUv + d * px)).z - here)
          vec2 l = vec2(AWAY(vec2(-1.0, 0.0)), AWAY(vec2(0.0, -1.0))), r = vec2(AWAY(vec2(1.0, 0.0)), AWAY(vec2(0.0, 1.0)));
          vec2 lone = step(vec2(0.0), l * r) * step(vec2(most), min(abs(l), abs(r))); ao = mix(ao, 1.0, max(lone.x, lone.y)); ao = max(ao, 0.25);
          // Far away the leaves are smaller than a pixel, and mist hides what little shade is left.
          ao = mix(ao, 1.0, smoothstep(${small ? '15.0, 40.0' : '70.0, 180.0'}, abs(here)));
          if (mistLayer.y > 0.0) ao = mix(ao, 1.0, veil(cameraWorldMatrix[3].xyz, mat3(cameraWorldMatrix) * viewPos).a); }`,
  );
  ao.gtaoMaterial.fragmentShader = ao.gtaoMaterial.fragmentShader.replace(
    'void main()',
    `${mistForShader.code}\nvoid main()`,
  );
  Object.assign(ao.gtaoMaterial.uniforms, mistForShader.settings);
  ao.updateGtaoMaterial({
    radius: small ? 0.16 : 0.7,
    distanceExponent: 1.4,
    thickness: 1.2,
    scale: 1.15,
    samples: fine ? 20 : 12,
    distanceFallOff: 1,
    screenSpaceRadius: false,
  });
  ao.updatePdMaterial({
    lumaPhi: 10,
    depthPhi: 2,
    normalPhi: 3,
    radius: 5,
    radiusExponent: 1,
    rings: 2,
    samples: 12,
  });
  ao.blendIntensity = 0.9;
  return ao;
}

/** Returns the composer that draws the picture and its effects, or null if this level has none. `ao` is its shading pass. */
export function makeEffects(renderer, scene, camera, quality, { small, fine }) {
  if (!quality.ao && !quality.bloom) {
    return { composer: null, ao: null };
  }
  const target = new THREE.WebGLRenderTarget(4, 4, {
    type: THREE.HalfFloatType,
    samples: quality.samples,
    depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType),
  });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new ScenePass(scene, camera));
  let ao = null;
  if (quality.ao) {
    ao = cornerShade(scene, camera, composer.renderTarget2.depthTexture, { small, fine });
    composer.addPass(ao);
  }
  if (quality.bloom) {
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(4, 4), 0.22, 0.55, 1.05));
  }
  composer.addPass(new OutputPass());
  return { composer, ao };
}
