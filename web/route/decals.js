// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Pictures that a route lays on the ground, such as a paved yard or bare rock. Each is cut into the same triangles as the ground beneath it, so that it lies flat on
// every bump, and is drawn a hair in front.

import * as THREE from 'three';

const CLAMPED = 3; // how a texture ends, by the number that the route's files use
const FAINTEST = 10 / 255; // anything fainter is not drawn, as in Open Rails

const turned = new THREE.Matrix4();
const spot = new THREE.Vector3();

export class Decals {
  #materials = new Map();

  constructor(scene, content, ground) {
    Object.assign(this, { scene, content, ground });
  }

  /** `thing`: one of the route's transfers. `x` and `z` are the middle of its tile. Null when its picture or the ground is not there. */
  async lay(thing, tileX, tileZ, x, z) {
    const [tile, material] = await Promise.all([
      this.ground.read(tileX, tileZ),
      this.material(thing.texture),
    ]);
    if (!tile || !material) {
      return null;
    }
    const at = new THREE.Vector3(x + thing.place[12], thing.place[13], z + thing.place[14]);
    const mesh = new THREE.Mesh(this.cut(tile, thing, at), material);
    mesh.position.copy(at);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    return mesh;
  }

  take(mesh) {
    this.scene.remove(mesh);
    mesh.geometry.dispose();
  }

  /** The piece of ground under a picture. Corners are given from the middle of the picture. */
  cut(tile, { size: [width, height], place }, at) {
    const { ground } = this;
    const { step } = tile;
    const [west, top] = ground.corner(tile);
    const radius = Math.hypot(width, height) / 2;
    const first = [at.x - west, at.z - top].map(v => Math.floor((v - radius) / step));
    const last = [at.x - west, at.z - top].map(v => Math.ceil((v + radius) / step));
    const wide = last[0] - first[0] + 1;
    turned.fromArray(place).setPosition(0, 0, 0).invert();
    const points = [];
    const pictures = [];
    const corners = [];
    for (let k = first[1]; k <= last[1]; k++) {
      for (let i = first[0]; i <= last[0]; i++) {
        const x = west + i * step - at.x;
        const z = top + k * step - at.z;
        points.push(x, ground.sample(tile, i, k) - at.y, z);
        spot.set(x, 0, z).applyMatrix4(turned);
        pictures.push(spot.x / width + 0.5, spot.z / height + 0.5);
        if (i < last[0] && k < last[1]) {
          const corner = (k - first[1]) * wide + i - first[0];
          corners.push(...ground.triangles(i, k, corner, corner + 1, corner + wide));
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(pictures, 2));
    geometry.setIndex(corners);
    geometry.computeVertexNormals();
    return geometry;
  }

  material(texture) {
    const key = texture.toLowerCase();
    if (!this.#materials.has(key)) {
      this.#materials.set(key, this.#paint(texture));
    }
    return this.#materials.get(key);
  }

  async #paint(texture) {
    const folders = [`ROUTES\\${this.content.route}\\TEXTURES`, 'GLOBAL\\TEXTURES'];
    const map = await this.content.picture(texture, folders, { edges: CLAMPED });
    if (!map) {
      return null;
    }
    const material = new THREE.MeshStandardMaterial({
      map,
      roughness: 0.96,
      metalness: 0,
      transparent: true,
      alphaTest: FAINTEST,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    // The triangles reach beyond the picture. Nothing is drawn there.
    material.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        '#include <map_fragment>\nif (any(greaterThan(abs(vMapUv - 0.5), vec2(0.5)))) discard;',
      );
    };
    material.customProgramCacheKey = () => 'decal';
    return material;
  }
}
