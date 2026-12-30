// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Loads what tools/fetch-assets.mjs brought from Poly Haven.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { plantShader } from './materials/plant-shader.js';
import { plainModel, plainPicture, plainSky } from './materials/stand-ins.js';

const here = new URL('../', import.meta.url).href;

/** Leaves the pictures of bumps and gloss out of a model before they are fetched. */
const coloursOnly = parser => ({
  name: 'colours-only',
  beforeRoot() {
    for (const material of parser.json.materials ?? []) {
      delete material.normalTexture;
      delete material.occlusionTexture;
      delete material.pbrMetallicRoughness?.metallicRoughnessTexture;
      Object.assign((material.pbrMetallicRoughness ??= {}), {
        metallicFactor: 0,
        roughnessFactor: 0.9,
      });
    }
  },
});

export class Assets {
  /** `faults` takes note of what did not arrive. Something plain stands in for it. */
  constructor(quality, progress, faults) {
    this.quality = quality;
    this.faults = faults;
    this.manager = new THREE.LoadingManager();
    this.manager.onProgress = (_, done, total) => progress(done, total);
    this.textures = new THREE.TextureLoader(this.manager);
    this.models = new GLTFLoader(this.manager);
    if (quality.colours) {
      this.models.register(coloursOnly);
    }
    this.skies = new HDRLoader(this.manager);
    this.wind = { value: 0 };
    this.eye = { value: new THREE.Vector3() };
    this.treeRange = { value: 150 };
    this.ranges = Object.fromEntries(
      ['grass', 'dense', 'meadow', 'low', 'bush'].map(name => [name, { value: 1 }]),
    ); // from here on trees are drawn simply
  }

  async open() {
    this.base = here + 'assets/';
    if (this.quality.large) {
      const sets = await fetch(here + 'asset-sets.json')
        .then(reply => (reply.ok ? reply.json() : []))
        .catch(() => []);
      if (sets.includes('assets-high')) {
        this.base = here + 'assets-high/';
        this.leafSize =
          (await (await fetch(this.base + 'assets.json')).json()).quality === 'ultra' ? '4k' : '2k';
      }
    }
    return this;
  }

  async picture(path, colour = true, repeat = true) {
    const texture = await this.faults.without(
      path,
      () => this.textures.loadAsync(this.base + path),
      colour ? plainPicture(128, 128, 120) : plainPicture(128, 128, 255),
    );
    if (colour) {
      texture.colorSpace = THREE.SRGBColorSpace;
    }
    if (repeat) {
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    }
    texture.anisotropy = this.quality.anisotropy;
    return texture;
  }

  /** The bumps of a surface. On a level that draws only colours it is smooth, and nothing is fetched. */
  bumps(name) {
    return this.quality.colours
      ? plainPicture(128, 128, 255)
      : this.picture(`surfaces/${name}-normal.jpg`, false);
  }

  async surface(name, options = {}, size = 1) {
    const shine = this.quality.colours
      ? {}
      : {
          normalMap: this.bumps(name),
          roughnessMap: this.picture(`surfaces/${name}-rough.jpg`, false),
        };
    const pictures = { map: this.picture(`surfaces/${name}.jpg`), ...shine };
    const arrived = await Promise.all(Object.values(pictures));
    arrived.forEach(texture => texture.repeat.setScalar(1 / size));
    const maps = Object.fromEntries(Object.keys(pictures).map((kind, i) => [kind, arrived[i]]));
    return new THREE.MeshStandardMaterial({ roughness: 0.95, ...maps, ...options });
  }

  async sky(name) {
    const texture = await this.faults.without(
      `sky ${name}`,
      () => this.skies.loadAsync(`${this.base}skies/${name}.hdr`),
      plainSky(),
    );
    texture.mapping = THREE.EquirectangularReflectionMapping;
    return texture;
  }

  /** The separate shapes in a model, each standing on its own origin, with a shared material. */
  async model(name, file, options) {
    return this.faults.without(
      `model ${name}`,
      () => this.#read(name, file, options),
      plainModel(),
    );
  }

  async #read(name, file, { cutout = false, fade = null, sway = 0, tint = null, up = 0 } = {}) {
    const { scene } = await this.models.loadAsync(`${this.base}models/${name}/${file}.gltf`);
    const alphaMap = cutout ? await this.picture(`models/${name}/alpha.jpg`, false, false) : null;
    const shapes = [];
    let material;
    scene.updateMatrixWorld(true);
    scene.traverse(mesh => {
      if (!mesh.isMesh) {
        return;
      }
      material ??= mesh.material;
      const shape = mesh.geometry;
      const box = new THREE.Box3().setFromBufferAttribute(shape.attributes.position);
      const centre = box.getCenter(new THREE.Vector3());
      if (Math.hypot(centre.x, centre.z) > box.getSize(new THREE.Vector3()).length()) {
        shape.translate(-centre.x, -box.min.y, -centre.z);
      }
      shape.computeBoundingSphere();
      shapes.push(shape);
    });
    material.map.anisotropy = this.quality.anisotropy;
    if (cutout) {
      Object.assign(material, {
        alphaMap,
        alphaTest: 0.45,
        transparent: false,
        depthWrite: true,
        side: THREE.DoubleSide,
        metalness: 0,
      });
    }
    if (alphaMap) {
      alphaMap.flipY = false;
      alphaMap.channel = material.map.channel;
    }
    if (tint) {
      material.color.set(tint);
    }
    if (cutout || fade) {
      this.animate(material, { fade, sway, up, soft: cutout ? 0.55 : 0 });
    }
    return { shapes, material };
  }

  /** Draws a material as a plant's: see plantShader(). */
  animate(material, options) {
    plantShader(material, this, options);
  }
}
