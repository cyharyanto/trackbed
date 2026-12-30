// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Shapes and materials of a route on the user's device, read once each and shared by everything that uses them.

import * as THREE from 'three';
import { Faults } from '../faults.js';

const FORMATS = {
  dxt1: THREE.RGBA_S3TC_DXT1_Format,
  dxt3: THREE.RGBA_S3TC_DXT3_Format,
  dxt5: THREE.RGBA_S3TC_DXT5_Format,
};
const EDGES = {
  1: THREE.RepeatWrapping,
  2: THREE.MirroredRepeatWrapping,
  3: THREE.ClampToEdgeWrapping,
  4: THREE.ClampToEdgeWrapping,
};
// Folders with pictures for a time of year, best first. A picture that is not there is the same all year.
const SEASONS = { 0: ['spring'], 2: ['autumn'], 3: ['wintersnow', 'snow', 'winter'] };
const folderOf = path => path.slice(0, path.lastIndexOf('\\'));

export class Content {
  #worker = new Worker(new URL('./content-worker.js', import.meta.url), { type: 'module' });
  #waiting = new Map();
  #next = 1;
  #shapes = new Map();
  #pictures = new Map();
  #materials = new Map();
  missing = new Faults(); // what could not be read. The drive puts its own list here

  constructor() {
    this.#worker.onmessage = ({ data: { id, value, error } }) => {
      const wait = this.#waiting.get(id);
      if (!wait) {
        return;
      }
      this.#waiting.delete(id);
      error === undefined ? wait.resolve(value) : wait.reject(new Error(error));
    };
    this.#worker.onerror = event => {
      for (const { reject } of this.#waiting.values()) {
        reject(new Error(event.message || 'The route could not be read.'));
      }
      this.#waiting.clear();
    };
  }
  ask(job, extra) {
    return new Promise((resolve, reject) => {
      const id = this.#next++;
      this.#waiting.set(id, { resolve, reject });
      this.#worker.postMessage({ id, job, ...extra });
    });
  }
  /** What the folder offers: { routes, trains }. */
  open(runtime, opened) {
    return this.ask('open', { runtime, opened });
  }
  runs(name) {
    return this.ask('runs', { name });
  }
  /** A drive is about to start. Its own list takes what cannot be read. */
  begin(session, missing) {
    Object.assign(this, { wanted: session, missing });
  }
  async choose(route, season, night, renderer) {
    Object.assign(this, {
      route,
      night,
      anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()),
    });
    this.snowy = season === 3;
    const about = await this.ask('choose', {
      name: route,
      season: SEASONS[season] ?? [],
      s3tc:
        renderer.extensions.has('WEBGL_compressed_texture_s3tc') &&
        renderer.extensions.has('WEBGL_compressed_texture_s3tc_srgb'),
    });
    return about;
  }
  close() {
    this.#worker.terminate();
  }

  /** plain: the numbers as they are in the file, for sums done in a shader. */
  picture(name, folders, { edges = 1, plain = false, quiet = false } = {}) {
    const key = `${name}|${folders.join()}|${edges}|${plain}`.toLowerCase();
    if (!this.#pictures.has(key)) {
      this.#pictures.set(
        key,
        (async () => {
          let found;
          try {
            found = await this.ask('picture', { name, folders });
          } catch (error) {
            this.missing.add(`${name}: ${error.message}`);
            return null;
          }
          if (!found) {
            if (!quiet) {
              this.missing.add(name);
            }
            return null;
          }
          const { width, height, kind, levels, alpha } = found;
          const map =
            kind === 'rgba'
              ? new THREE.DataTexture(levels[0].data, width, height)
              : new THREE.CompressedTexture(levels, width, height, FORMATS[kind]);
          const whole =
            levels.length > 1 && levels.at(-1).width === 1 && levels.at(-1).height === 1;
          map.generateMipmaps = kind === 'rgba';
          map.minFilter =
            kind === 'rgba' || whole ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
          map.magFilter = THREE.LinearFilter;
          map.wrapS = map.wrapT = EDGES[edges] ?? THREE.RepeatWrapping;
          map.anisotropy = this.anisotropy;
          if (!plain) {
            map.colorSpace = THREE.SRGBColorSpace;
          }
          map.needsUpdate = true;
          map.userData = { alpha };
          return map;
        })(),
      );
    }
    return this.#pictures.get(key);
  }

  // The files say how a surface takes the light by name and number. These are the nearest things a modern picture has.
  async material(part, folders) {
    const key = [part.texture, folders[0], part.shader, part.cutout, part.light, part.edges]
      .join('|')
      .toLowerCase();
    if (!this.#materials.has(key)) {
      this.#materials.set(
        key,
        (async () => {
          const day = part.texture
            ? await this.picture(part.texture, folders, { edges: part.edges })
            : null;
          const lit =
            this.night && part.texture
              ? await this.picture(
                  part.texture,
                  folders.map(folder => `${folder}\\NIGHT`),
                  { edges: part.edges, quiet: true },
                )
              : null;
          const map = lit ?? day;
          const see = part.shader.startsWith('Blend') || part.shader.startsWith('Add');
          const alpha = map?.userData.alpha ?? 0;
          const plant = part.light === -9 || part.light === -10;
          const bright = part.light === -8 || !/Diff$/.test(part.shader);
          const rough = { '-7': 0.32, '-6': 0.5 }[part.light] ?? 0.86;
          const material = new THREE.MeshStandardMaterial({
            map,
            color: map ? '#ffffff' : '#9a9a94',
            roughness: rough,
            metalness: 0,
          });
          // Without its picture, a tree or a pane of glass would be a solid slab.
          material.visible = Boolean(map) || !part.texture || !(part.cutout || see || plant);
          if (part.cutout && alpha) {
            material.alphaTest = 0.45;
            material.alphaToCoverage = true;
          } else if (see && alpha) {
            material.transparent = true;
            material.depthWrite = false;
            material.alphaTest = 0.02;
          }
          if (part.shader.startsWith('Add')) {
            material.blending = THREE.AdditiveBlending;
          }
          // These pictures were painted to be seen in even light. A little of it keeps rail sides and running gear from going black.
          if (map) {
            material.emissiveMap = map;
            material.emissive.set('#ffffff');
            material.emissiveIntensity = lit ? 0.9 : this.night ? 0.004 : bright ? 0.35 : 0.07;
          }
          // A tree drawn on a card has no shape of its own to light. It takes the light of the sky and the open ground.
          if (plant) {
            material.userData.plant = true;
            material.side = THREE.DoubleSide;
            material.onBeforeCompile = shader => {
              shader.fragmentShader = shader.fragmentShader
                .replace(
                  '#include <lights_physical_fragment>',
                  '#include <lights_physical_fragment>\n material.specularColor = vec3(0.0); material.specularF90 = 0.0;',
                )
                .replace(
                  '#include <normal_fragment_begin>',
                  '#include <normal_fragment_begin>\n normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); nonPerturbedNormal = normal;',
                );
            };
            material.customProgramCacheKey = () => 'plant';
          }
          if (part.bias) {
            material.polygonOffset = true;
            material.polygonOffsetFactor = material.polygonOffsetUnits = part.bias > 0 ? -1 : 1;
          }
          return material;
        })(),
      );
    }
    return this.#materials.get(key);
  }

  /**
   * { matrices, levels: [{ distance, parents, parts: [{ geometry, material, matrix }] }], radius }, or null.
   * still joins the moving parts where they rest.
   */
  shape(path, still) {
    const key = `${path}|${still}`.toLowerCase();
    if (!this.#shapes.has(key)) {
      this.#shapes.set(
        key,
        this.missing.without(path, async () => {
          const found = await this.ask('shape', { path, still });
          if (!found) {
            this.missing.add(path);
            return null;
          }
          const own = folderOf(path);
          const common = [`ROUTES\\${this.route}\\TEXTURES`, 'GLOBAL\\TEXTURES'];
          const folders = /^trains\\/i.test(path) ? [own] : common;
          let radius = 1;
          const levels = await Promise.all(
            found.levels.map(async level => ({
              ...level,
              parts: await Promise.all(
                level.parts.map(async part => {
                  const geometry = new THREE.BufferGeometry();
                  const inside = new THREE.InterleavedBuffer(
                    found.vertices.subarray(part.vertex * 8, (part.vertex + part.vertices) * 8),
                    8,
                  );
                  geometry.setAttribute(
                    'position',
                    new THREE.InterleavedBufferAttribute(inside, 3, 0),
                  );
                  geometry.setAttribute(
                    'normal',
                    new THREE.InterleavedBufferAttribute(inside, 3, 3),
                  );
                  geometry.setAttribute('uv', new THREE.InterleavedBufferAttribute(inside, 2, 6));
                  geometry.setIndex(
                    new THREE.BufferAttribute(
                      found.corners.subarray(part.corner, part.corner + part.corners),
                      1,
                    ),
                  );
                  geometry.computeBoundingSphere();
                  radius = Math.max(
                    radius,
                    geometry.boundingSphere.center.length() + geometry.boundingSphere.radius,
                  );
                  return {
                    geometry,
                    matrix: part.matrix,
                    material: await this.material(part, folders),
                  };
                }),
              ),
            })),
          );
          levels.sort((a, b) => a.distance - b.distance);
          return { ...found, vertices: null, corners: null, levels, radius };
        }),
      );
    }
    return this.#shapes.get(key);
  }
}
