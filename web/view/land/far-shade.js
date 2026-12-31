// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Shade under distant trees. True shadows are drawn only around the train, and without shade the trees beyond seem to float. There each
// one gets a soft dark patch on the ground, stretched away from the sun. It appears where the true shadows end.

import * as THREE from 'three';

const DARK = 0.5;
const LONGEST = 3.2; // times the height of a crown; low sun would stretch it without end

export class FarShade {
  /** sun: the direction to it. from: metres from the eye where true shadows end. to: where the patches end. */
  constructor(sun, from, to) {
    const flat = Math.hypot(sun.x, sun.z) || 1;
    this.away = [-sun.x / flat, -sun.z / flat];
    this.stretch = Math.min(LONGEST, flat / Math.max(0.05, sun.y));
    this.reach = { value: new THREE.Vector2(from, to) };
    this.shape = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.material = this.#makeMaterial();
  }

  #makeMaterial() {
    const material = new THREE.MeshBasicMaterial({
      color: '#0b1008',
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -40,
    });
    material.onBeforeCompile = shader => {
      shader.uniforms.reach = this.reach;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 across; varying float away;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          across = position.xz;
          away = distance((modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz, cameraPosition);`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec2 across; varying float away; uniform vec2 reach;',
        )
        .replace(
          '#include <color_fragment>',
          `diffuseColor.a = ${DARK.toFixed(2)} * (1.0 - smoothstep(0.35, 1.0, length(across)))
            * smoothstep(reach.x * 0.8, reach.x * 1.05, away) * (1.0 - smoothstep(reach.y * 0.7, reach.y, away));`,
        );
    };
    return material;
  }

  /** The patches of one square of land as one mesh. shades: from shadesUnder(). */
  meshOf(shades) {
    const mesh = new THREE.InstancedMesh(this.shape, this.material, 0);
    mesh.instanceMatrix = new THREE.InstancedBufferAttribute(shades, 16);
    mesh.count = shades.length / 16;
    mesh.renderOrder = 1;
    mesh.computeBoundingSphere();
    return mesh;
  }
}
