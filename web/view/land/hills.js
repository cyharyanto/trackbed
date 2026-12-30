// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Distant hills: one coarse sheet that follows the camera, sunk under the detailed ground.

import * as THREE from 'three';
import { layered, step } from '../random.js';

export class Hills {
  constructor(scene, earth) {
    this.earth = earth;
    const size = this.earth.small ? 2600 : 12000;
    const n = 80;
    const geometry = new THREE.PlaneGeometry(size, size, n, n).rotateX(-Math.PI / 2);
    geometry.setAttribute(
      'color',
      new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count * 3), 3),
    );
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
    // The middle of the finished squares of ground, and how far they reach.
    this.finished = { value: new THREE.Vector3() };
    // It lies deep under the squares that are there already. More of them come while the train is on its way.
    material.onBeforeCompile = shader => {
      shader.uniforms.finished = this.finished;
      shader.vertexShader = `uniform vec3 finished;\n${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\ntransformed.y -= distance((modelMatrix * vec4(position, 1.0)).xz, finished.xy) < finished.z ? ${(30 * Math.max(this.earth.scale, 0.4)).toFixed(1)} : 0.8;`,
      );
    };
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.step = size / n;
    this.at = null;
    scene.add(this.mesh);
  }

  /** Moves the hills along with the eye. `all`: finish now, not over several pictures. */
  follow(x, z, all) {
    const s = this.step;
    const ox = Math.round(x / s) * s;
    const oz = Math.round(z / s) * s;
    if (!this.work && !(this.at && Math.hypot(ox - this.at[0], oz - this.at[1]) < s * 3)) {
      this.at = [ox, oz];
      this.work = this.shape(ox, oz);
    }
    // There are too many hills for one picture. The old ones stay until all the new ones are ready.
    for (const until = performance.now() + 1.5; this.work && (all || performance.now() < until);) {
      if (this.work.next().done) {
        this.work = null;
      }
    }
  }

  *shape(ox, oz) {
    const { geometry } = this.mesh;
    const { position, color } = geometry.attributes;
    const mix = new THREE.Color();
    const far = this.earth.small ? 1200 : 5500;
    const heights = new Float32Array(position.count);
    const colours = new Float32Array(position.count * 3);
    const bush = new THREE.Color(this.earth.climate.hills.bush);
    const open = new THREE.Color(this.earth.climate.hills.open);
    for (let i = 0; i < position.count; i++) {
      const px = position.getX(i);
      const pz = position.getZ(i);
      const wx = px + ox;
      const wz = pz + oz;
      const woods = layered(wx / 420, wz / 420, this.earth.seed + 31, 4);
      heights[i] =
        this.earth.natural(wx, wz) +
        step(far * 0.3, far, Math.hypot(px, pz)) *
          far *
          0.016 *
          (1 + layered(wx / 1500, wz / 1500, this.earth.seed + 3, 3)) +
        (woods < 0 ? 5 * this.earth.scale : 0);
      mix
        .copy(bush)
        .lerp(open, step(-0.1, 0.35, woods))
        .toArray(colours, i * 3);
      if (i % 32 === 31) {
        yield;
      }
    }
    for (let i = 0; i < position.count; i++) {
      position.setY(i, heights[i]);
      color.setXYZ(i, colours[i * 3], colours[i * 3 + 1], colours[i * 3 + 2]);
    }
    position.needsUpdate = color.needsUpdate = true;
    geometry.computeVertexNormals();
    this.mesh.position.set(ox, 0, oz);
  }
}
