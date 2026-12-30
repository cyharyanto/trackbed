// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The ground of a route on the user's device, a tile of 2048 metres at a time. Near tiles keep every height the route
// gives. Far ones keep one in four, and all have a hem that hides the gap where two kinds meet.

import * as THREE from 'three';

const TILE = 2048;

export class Ground {
  tiles = new Map();
  #asked = new Map();
  #covers = new Map();
  #shown = new Map();

  constructor(scene, content, railway, reach) {
    Object.assign(this, { content, origin: railway.origin, reach, group: new THREE.Group() });
    scene.add(this.group);
    this.water = new THREE.MeshStandardMaterial({
      color: '#1d3338',
      roughness: 0.16,
      metalness: 0,
      envMapIntensity: 0.55,
      transparent: true,
      opacity: 0.93,
    });
    // Small waves. Without them still water at a low angle is one flat sheet of sky. Far waves blend together, so they fade into a rougher surface.
    this.wind = { value: 0 };
    this.water.onBeforeCompile = shader => {
      shader.uniforms.wind = this.wind;
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
        uniform float wind;
        vec2 wave(vec2 p, vec2 way, float length, float speed) { float k = 6.2832 / length; return way * cos(dot(p, way) * k + wind * speed * k); }`,
        )
        .replace(
          '#include <normal_fragment_begin>',
          `#include <normal_fragment_begin>
        vec2 wp = (inverse(viewMatrix) * vec4(-vViewPosition, 1.0)).xz; float away = length(vViewPosition);
        wp += 1.7 * vec2(sin(wp.y * 0.051 + wp.x * 0.017), sin(wp.x * 0.043 - wp.y * 0.023));
        vec2 slope = 0.035 * wave(wp, vec2(0.92, 0.39), 9.7, 2.1) * exp(-away / 1500.0) + 0.04 * wave(wp, vec2(0.45, -0.89), 5.3, 1.6) * exp(-away / 800.0)
          + 0.05 * wave(wp, vec2(-0.78, 0.62), 2.3, 1.1) * exp(-away / 300.0) + 0.05 * wave(wp, vec2(0.2, 0.98), 1.1, 0.8) * exp(-away / 120.0);
        normal = normalize((viewMatrix * vec4(-slope.x, 1.0, -slope.y, 0.0)).xyz);`,
        )
        .replace(
          '#include <lights_physical_fragment>',
          `#include <lights_physical_fragment>
        material.roughness = clamp(0.12 + 0.25 * (1.0 - exp(-away / 700.0)), 0.0, 1.0); material.specularF90 = 0.55;`,
        );
    };
    this.index(railway.track);
  }

  /** The tile under a place, and where its middle is. */
  tileAt(x, z) {
    const { tileX, tileZ, x: ox, z: oz } = this.origin;
    return [
      tileX + Math.floor((x + ox + 1024) / TILE),
      tileZ + Math.floor((-z + oz + 1024) / TILE),
    ];
  }
  middle(tileX, tileZ) {
    return [
      (tileX - this.origin.tileX) * TILE - this.origin.x,
      -((tileZ - this.origin.tileZ) * TILE - this.origin.z),
    ];
  }

  read(x, z) {
    const key = `${x},${z}`;
    if (!this.#asked.has(key)) {
      this.#asked.set(
        key,
        this.content
          .ask('ground', { x, z })
          .catch(error => {
            this.content.missing.add(`ground ${key}: ${error.message}`);
            return null;
          })
          .then(tile => {
            if (tile) {
              this.tiles.set(key, tile);
            }
            return tile;
          }),
      );
    }
    return this.#asked.get(key);
  }

  // One height, by its place in a tile's own grid. Beyond the edge it comes from the neighbour.
  sample(tile, i, k) {
    const n = tile.samples;
    if (i >= 0 && k >= 0 && i < n && k < n) {
      return tile.floor + tile.heights[k * n + i] * tile.scale;
    }
    const east = i * tile.step;
    const north = TILE * tile.size - k * tile.step;
    const other = this.tiles.get(
      `${tile.tileX + Math.floor(east / TILE)},${tile.tileZ + Math.floor((north - 0.01) / TILE)}`,
    );
    if (other) {
      const a = Math.round((east + TILE * (tile.tileX - other.tileX)) / other.step);
      const b = Math.round(
        (TILE * other.size - (north + TILE * (tile.tileZ - other.tileZ))) / other.step,
      );
      return (
        other.floor +
        other.heights[
          Math.min(other.samples - 1, Math.max(0, b)) * other.samples +
            Math.min(other.samples - 1, Math.max(0, a))
        ] *
          other.scale
      );
    }
    return (
      tile.floor +
      tile.heights[Math.min(n - 1, Math.max(0, k)) * n + Math.min(n - 1, Math.max(0, i))] *
        tile.scale
    );
  }

  /** The two triangles of one square of ground, by the numbers of its corners. Neighbouring squares are cut the other way. */
  triangles(x, z, nw, ne, sw) {
    const se = sw + 1;
    return (x & 1) === (z & 1) ? [nw, sw, se, nw, se, ne] : [ne, sw, se, nw, sw, ne];
  }

  /** The north-west corner of a tile. */
  corner(tile) {
    const [x, z] = this.middle(tile.tileX, tile.tileZ);
    return [x - 1024, z + 1024 - TILE * tile.size];
  }

  height(x, z) {
    const [tx, tz] = this.tileAt(x, z);
    const tile = this.tiles.get(`${tx},${tz}`);
    if (!tile) {
      return this.last ?? 0;
    }
    const [mx, mz] = this.middle(tile.tileX, tile.tileZ);
    const u = (x - mx + 1024) / tile.step;
    const v = (z - mz - 1024 + TILE * tile.size) / tile.step;
    const i = Math.floor(u);
    const k = Math.floor(v);
    const a = u - i;
    const b = v - k;
    const h = (p, q) => this.sample(tile, i + p, k + q);
    return (this.last =
      (h(0, 0) * (1 - a) + h(1, 0) * a) * (1 - b) + (h(0, 1) * (1 - a) + h(1, 1) * a) * b);
  }

  async cover({ texture, detail, repeat }, far = false) {
    const key = `${texture}|${detail}|${repeat}|${far}`.toLowerCase();
    if (!this.#covers.has(key)) {
      this.#covers.set(
        key,
        (async () => {
          const folders = [`ROUTES\\${this.content.route}\\TERRTEX`];
          const snow =
            this.content.snowy &&
            ((await this.content.picture(texture, [`${folders[0]}\\SNOW`], {
              plain: true,
              quiet: true,
            })) ??
              (await this.content.picture(
                far ? 'ORTSDefaultDMSnow.ace' : 'ORTSDefaultSnow.ace',
                [`${folders[0]}\\SNOW`],
                { plain: true, quiet: true },
              )));
          // Few routes paint every tile for winter. Open Rails lays one snow surface over the rest.
          const base = snow || (await this.content.picture(texture, folders, { plain: true }));
          const grain = await this.content.picture(detail || 'microtex.ace', folders, {
            plain: true,
          });
          const material = new THREE.MeshStandardMaterial({
            color: base ? '#ffffff' : '#6d7355',
            map: base,
            roughness: 0.96,
            metalness: 0,
          });
          // The route's own rule: the picture times the grain, twice over, as the numbers stand in the files.
          if (base) {
            material.onBeforeCompile = shader => {
              shader.uniforms.grain = { value: grain };
              shader.uniforms.grainRepeat = { value: grain ? repeat : 0 };
              shader.fragmentShader = shader.fragmentShader
                .replace(
                  'void main() {',
                  'uniform sampler2D grain; uniform float grainRepeat;\nvoid main() {',
                )
                .replace(
                  '#include <map_fragment>',
                  `vec3 ground = texture2D(map, vMapUv).rgb;
          if (grainRepeat > 0.0) ground = clamp(ground * texture2D(grain, vMapUv * grainRepeat).rgb * 2.0, 0.0, 1.0);
          diffuseColor.rgb *= sRGBTransferEOTF(vec4(ground, 1.0)).rgb;`,
                );
            };
          }
          material.customProgramCacheKey = () => (base ? 'ground' : 'plain');
          return material;
        })(),
      );
    }
    return this.#covers.get(key);
  }

  // eslint-disable-next-line max-lines-per-function -- TODO: It reads heights, water and pictures of a tile in one go, because they share the same corners. Give the corners a class, and each of the three a function.
  async build(tile, stride, skip = null) {
    const { samples: n, step, across, patches, hidden } = tile;
    const side = n / across;
    const groups = new Map();
    const wet = [];
    const see = (i, k) => !(hidden && i < n && k < n && hidden[k * n + i] & 4);
    const fall = stride > 1 ? 60 : 6;
    // Where the near ground takes over, the far ground dips under it instead of stopping short, so that no gap shows between two heights that differ.
    const under = (i, k) =>
      skip && skip(i, k) && skip(i - 1, k) && skip(i, k - 1) && skip(i - 1, k - 1);
    const west = -1024;
    const top = 1024 - TILE * tile.size;
    for (let pz = 0; pz < across; pz++) {
      for (let px = 0; px < across; px++) {
        const [flags, cover, X, Y, W, B, C, H] = patches[pz * across + px];
        if (flags & 0xc0) {
          wet.push([px, pz]);
        }
        if (flags & 1) {
          continue;
        }
        if (!groups.has(cover)) {
          groups.set(cover, { p: [], n: [], t: [], i: [] });
        }
        const g = groups.get(cover);
        const first = g.p.length / 3;
        const wide = side / stride + 1;
        const put = (x, z, down = 0) => {
          const i = px * side + x;
          const k = pz * side + z;
          const dip = down + (under(i, k) ? 80 : 0);
          const sx = this.sample(tile, i - 1, k) - this.sample(tile, i + 1, k);
          const sz = this.sample(tile, i, k - 1) - this.sample(tile, i, k + 1);
          const l = Math.hypot(sx, sz, 2 * step);
          g.p.push(west + i * step, this.sample(tile, i, k) - dip, top + k * step);
          g.n.push(sx / l, (2 * step) / l, sz / l);
          g.t.push(x * W + z * B + X, x * C + z * H + Y);
        };
        for (let z = 0; z <= side; z += stride) {
          for (let x = 0; x <= side; x += stride) {
            put(x, z);
          }
        }
        for (let z = 0; z < wide - 1; z++) {
          for (let x = 0; x < wide - 1; x++) {
            const nw = first + z * wide + x;
            const ne = nw + 1;
            const sw = nw + wide;
            const se = sw + 1;
            const at = (dx, dz) =>
              see(px * side + (x + dx) * stride, pz * side + (z + dz) * stride);
            const a = at(0, 0);
            const b = at(1, 0);
            const c = at(0, 1);
            const d = at(1, 1);
            const i = px * side + x;
            const k = pz * side + z;
            if (skip && under(i, k) && under(i + 1, k) && under(i, k + 1) && under(i + 1, k + 1)) {
              continue;
            }
            const there = new Map([
              [nw, a],
              [ne, b],
              [sw, c],
              [se, d],
            ]);
            const both = this.triangles(x, z, nw, ne, sw);
            for (const triangle of [both.slice(0, 3), both.slice(3)]) {
              if (triangle.every(corner => there.get(corner))) {
                g.i.push(...triangle);
              }
            }
          }
        }
        // The hem, only along the outside of the tile.
        const hem = list => {
          const start = g.p.length / 3;
          for (const [x, z] of list) {
            put(x, z);
            put(x, z, fall);
          }
          for (let q = 0; q < list.length - 1; q++) {
            const a = start + q * 2;
            g.i.push(a, a + 1, a + 2, a + 2, a + 1, a + 3, a, a + 2, a + 1, a + 2, a + 3, a + 1);
          }
        };
        const line = Array.from({ length: wide }, (_, q) => q * stride);
        if (pz === 0) {
          hem(line.map(x => [x, 0]));
        }
        if (pz === across - 1) {
          hem(line.map(x => [x, side]));
        }
        if (px === 0) {
          hem(line.map(z => [0, z]));
        }
        if (px === across - 1) {
          hem(line.map(z => [side, z]));
        }
      }
    }
    const all = new THREE.Group();
    for (const [cover, g] of groups) {
      if (!g.i.length) {
        continue;
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(g.t, 2));
      geometry.setIndex(g.i);
      const mesh = new THREE.Mesh(geometry, await this.cover(tile.covers[cover], tile.size > 2));
      mesh.receiveShadow = true;
      mesh.castShadow = stride === 1;
      all.add(mesh);
    }
    if (wet.length && tile.water) {
      const [nw, ne, sw, se] = tile.water;
      const p = [];
      const index = [];
      const h = (u, v) => (nw * (1 - u) + ne * u) * (1 - v) + (sw * (1 - u) + se * u) * v;
      for (const [px, pz] of wet) {
        const a = p.length / 3;
        for (const [x, z] of [
          [0, 0],
          [1, 0],
          [0, 1],
          [1, 1],
        ]) {
          p.push(
            west + (px + x) * side * step,
            h((px + x) / across, (pz + z) / across),
            top + (pz + z) * side * step,
          );
        }
        index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      geometry.setIndex(index);
      geometry.computeVertexNormals();
      const mesh = new THREE.Mesh(geometry, this.water);
      mesh.onBeforeRender = () => {
        this.wind.value = (performance.now() / 1000) % 3600;
      };
      mesh.receiveShadow = true;
      all.add(mesh);
    }
    const [x, z] = this.middle(tile.tileX, tile.tileZ);
    all.position.set(x, 0, z);
    return all;
  }

  /** Brings in the ground around a place and takes away what is far behind. */
  async around(x, z, progress) {
    const [cx, cz] = this.tileAt(x, z);
    const { reach } = this;
    const wanted = [];
    for (let dz = -reach; dz <= reach; dz++) {
      for (let dx = -reach; dx <= reach; dx++) {
        wanted.push([cx + dx, cz + dz, Math.max(Math.abs(dx), Math.abs(dz))]);
      }
    }
    wanted.sort((a, b) => a[2] - b[2]);
    const edge = [];
    for (let d = -reach - 1; d <= reach + 1; d++) {
      edge.push(
        [cx + d, cz - reach - 1],
        [cx + d, cz + reach + 1],
        [cx - reach - 1, cz + d],
        [cx + reach + 1, cz + d],
      );
    }
    await Promise.all([...wanted, ...edge].map(([a, b]) => this.read(a, b)));
    const keep = new Set();
    let done = 0;
    for (const [a, b, far] of wanted) {
      const tile = this.tiles.get(`${a},${b}`);
      progress?.(++done, wanted.length);
      if (!tile) {
        continue;
      }
      const key = `${tile.tileX},${tile.tileZ},${tile.size}`;
      const stride = far <= 1 ? 1 : 4;
      const now = this.#shown.get(key);
      if (keep.has(key)) {
        continue;
      }
      keep.add(key);
      if (now && (now.stride === stride || (now.stride < stride && far <= 2))) {
        continue;
      }
      const mesh = await this.build(tile, stride);
      if (now) {
        this.drop(now);
      }
      this.#shown.set(key, { mesh, stride });
      this.group.add(mesh);
      if (!progress) {
        await new Promise(next => setTimeout(next));
      } // let a picture through
    }
    for (const [key, shown] of this.#shown) {
      if (!keep.has(key)) {
        this.drop(shown);
        this.#shown.delete(key);
      }
    }
  }
  /** The mountains behind: coarse tiles many kilometres across, left out where the near ground lies. */
  async afar(x, z) {
    const [cx, cz] = this.tileAt(x, z);
    const reach = this.reach;
    const found = new Map();
    const far = 20;
    const asks = [];
    for (let dz = -far; dz <= far; dz += 8) {
      for (let dx = -far; dx <= far; dx += 8) {
        asks.push(
          this.content
            .ask('ground', { x: cx + dx, z: cz + dz, sizes: [8, 16], folder: 'lo_tiles' })
            .catch(() => null),
        );
      }
    }
    for (const tile of await Promise.all(asks)) {
      if (tile) {
        found.set(`${tile.tileX},${tile.tileZ}`, tile);
      }
    }
    const all = new THREE.Group();
    for (const tile of found.values()) {
      const covered = (i, k) => {
        const e = tile.tileX + Math.floor((i * tile.step) / TILE);
        const n = tile.tileZ + Math.ceil((TILE * tile.size - k * tile.step) / TILE) - 1;
        return (
          Math.abs(e - cx) <= reach && Math.abs(n - cz) <= reach && this.tiles.has(`${e},${n}`)
        );
      };
      // Its neighbours are of its own kind, not the near tiles.
      const near = this.tiles;
      this.tiles = {
        get: key => {
          const [a, b] = key.split(',').map(Number);
          for (const t of found.values()) {
            if (a >= t.tileX && a < t.tileX + t.size && b >= t.tileZ && b < t.tileZ + t.size) {
              return t;
            }
          }
        },
        has: key => near.has(key),
      };
      const making = this.build(tile, 1, covered);
      this.tiles = near;
      const mesh = await making;
      mesh.traverse(o => {
        o.castShadow = o.receiveShadow = false;
      });
      all.add(mesh);
    }
    if (this.back) {
      this.drop({ mesh: this.back });
    }
    this.back = all;
    this.group.add(all);
  }

  drop({ mesh }) {
    this.group.remove(mesh);
    mesh.traverse(o => o.geometry?.dispose());
  }

  // --- where the track is ---
  index(track) {
    this.cells = new Map();
    this.cell = 64;
    for (const points of track) {
      for (let i = 3; i < points.length; i += 3) {
        const s = [
          points[i - 3],
          points[i - 2],
          points[i - 1],
          points[i],
          points[i + 1],
          points[i + 2],
        ];
        const long = Math.hypot(s[3] - s[0], s[5] - s[2]);
        const steps = Math.max(1, Math.ceil(long / 32));
        const seen = new Set();
        for (let q = 0; q <= steps; q++) {
          const key = `${Math.floor((s[0] + ((s[3] - s[0]) * q) / steps) / 64)},${Math.floor((s[2] + ((s[5] - s[2]) * q) / steps) / 64)}`;
          if (!seen.has(key)) {
            seen.add(key);
            if (!this.cells.has(key)) {
              this.cells.set(key, []);
            }
            this.cells.get(key).push(s);
          }
        }
      }
    }
  }
  /** The nearest track: how far, how high, and which way it runs. */
  nearest(x, z) {
    let best = { distance: Infinity, height: this.height(x, z), kind: 0, dx: 0, dz: -1 };
    const cx = Math.floor(x / 64);
    const cz = Math.floor(z / 64);
    for (let a = -1; a <= 1; a++) {
      for (let b = -1; b <= 1; b++) {
        for (const s of this.cells.get(`${cx + a},${cz + b}`) ?? []) {
          const ux = s[3] - s[0];
          const uz = s[5] - s[2];
          const l = ux * ux + uz * uz || 1;
          const t = Math.min(1, Math.max(0, ((x - s[0]) * ux + (z - s[2]) * uz) / l));
          const d = Math.hypot(x - s[0] - ux * t, z - s[2] - uz * t);
          if (d < best.distance) {
            const long = Math.sqrt(l);
            best = {
              distance: d,
              height: s[1] + (s[4] - s[1]) * t,
              kind: 0,
              dx: ux / long,
              dz: uz / long,
            };
          }
        }
      }
    }
    return best;
  }
  clearView(from, to) {
    for (let i = 1; i < 12; i++) {
      const t = i / 12;
      const x = from.x + (to.x - from.x) * t;
      const z = from.z + (to.z - from.z) * t;
      if (this.height(x, z) > from.y + (to.y - from.y) * t + 0.1) {
        return false;
      }
    }
    return this.height(from.x, from.z) < from.y - 0.5 && !this.things?.between(from, to);
  }
  portalAt() {
    return null;
  }
  setQuality() {}
}
