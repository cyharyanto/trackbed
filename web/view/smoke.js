// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Smoke and steam. Amounts come from the engine. A steam engine gives four beats for each turn of its driving
// wheels. Each beat is a rush of small puffs that overlap in one plume, so it keeps time with the rods and never shows as
// single balls. The plume rises, spreads, slows, drifts with the wind and tears.

import * as THREE from 'three';
import { mistForShader } from './mist.js';
import { layered } from './random.js';

const vertex = `
attribute vec4 place; attribute vec4 look; varying vec2 at; varying vec4 paint; varying float deep; varying mat3 turn; varying vec3 mistWay;
void main() {
  vec4 centre = viewMatrix * vec4(place.xyz, 1.0);
  float s = sin(look.w), c = cos(look.w);
  vec2 corner = mat2(c, s, -s, c) * position.xy * place.w;
  at = uv; paint = look; turn = mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0);
  centre.xy += corner; deep = -centre.z; mistWay = centre.xyz * mat3(viewMatrix);
  gl_Position = projectionMatrix * centre;
}`;
const fragment = `${mistForShader.code}
uniform sampler2D cloud; uniform vec3 sunView, sunColour, skyColour, fogColour; uniform float fogNear, fogFar;
varying vec2 at; varying vec4 paint; varying float deep; varying mat3 turn; varying vec3 mistWay;
void main() {
  vec2 p = at * 2.0 - 1.0; vec4 shape = texture2D(cloud, at);
  float round = 1.0 - dot(p, p); if (round <= 0.0) discard;
  // Old smoke tears into wisps before it is gone.
  float worn = paint.z * 0.62, alpha = smoothstep(worn, worn + 0.45, shape.a) * paint.y * smoothstep(0.0, 0.55, round) * smoothstep(0.05, 0.6, deep);
  if (alpha < 0.004) discard;
  // Light it as a ball of cloud, a little see-through towards the sun.
  vec3 normal = normalize(turn * normalize(vec3((shape.rg * 2.0 - 1.0) * 0.8 + p * 0.75, sqrt(max(round, 0.02)))));
  float lit = clamp(dot(normal, sunView) * 0.5 + 0.5, 0.0, 1.0), through = pow(clamp(-sunView.z, 0.0, 1.0), 4.0) * 0.5;
  vec3 colour = vec3(paint.x) * (skyColour * 0.9 + sunColour * (lit * lit * 0.32 + through * (1.0 - alpha)));
  colour = mix(colour, fogColour, smoothstep(fogNear, fogFar, deep));
  if (mistLayer.y > 0.0) { vec4 mist = veil(cameraPosition, mistWay); colour = mix(colour, mist.rgb, mist.a); }
  gl_FragColor = vec4(colour, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Smoke {
  constructor(scene, sky, capacity, small) {
    Object.assign(this, { capacity, small, sky, puffs: [], owed: new Map() });
    const shape = new THREE.InstancedBufferGeometry();
    const plane = new THREE.PlaneGeometry(2, 2);
    shape.index = plane.index;
    shape.setAttribute('position', plane.attributes.position);
    shape.setAttribute('uv', plane.attributes.uv);
    this.place = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(
      THREE.DynamicDrawUsage,
    );
    this.look = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(
      THREE.DynamicDrawUsage,
    );
    shape.setAttribute('place', this.place);
    shape.setAttribute('look', this.look);
    // Smoke scatters light many times over, which washes out most of its colour.
    const sun = new THREE.Color(sky.mood.sun)
      .lerp(new THREE.Color('#ffffff'), 0.55)
      .multiplyScalar(sky.mood.strength);
    const air = scene.fog.color.clone().multiplyScalar(0.8 * sky.mood.light);
    this.material = new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      uniforms: {
        ...mistForShader.settings,
        cloud: { value: this.paintCloud() },
        sunView: { value: new THREE.Vector3() },
        sunColour: { value: sun },
        skyColour: { value: air },
        fogColour: { value: scene.fog.color },
        fogNear: { value: scene.fog.near },
        fogFar: { value: scene.fog.far },
      },
    });
    this.mesh = new THREE.Mesh(shape, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    scene.add(this.mesh);
  }

  // Two numbers for the way each part faces, one for thickness.
  paintCloud() {
    const size = 128;
    const data = new Uint8Array(size * size * 4);
    const height = (x, y) => layered(x / 26, y / 26, 9, 5) * 0.5 + 0.5;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        const h = height(x, y);
        data[i] = Math.min(255, Math.max(0, (0.5 + (h - height(x + 1.5, y)) * 5) * 255));
        data[i + 1] = Math.min(255, Math.max(0, (0.5 + (h - height(x, y + 1.5)) * 5) * 255));
        data[i + 3] = Math.min(255, Math.max(0, (h * 1.9 - 0.42) * 255));
      }
    }
    const texture = new THREE.DataTexture(data, size, size);
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
    return texture;
  }

  puff(at, way, { size, grow, life, tone, thick, rise = 1 }) {
    if (this.puffs.length >= this.capacity) {
      this.puffs.shift();
    }
    this.puffs.push({
      at: at.clone(),
      way: way.clone(),
      size,
      grow,
      life,
      age: 0,
      tone: this.roof ? tone * 0.1 : tone,
      thick,
      rise,
      roof: this.roof ?? null,
      turn: Math.random() * 6.3,
      spin: (Math.random() - 0.5) * 0.8,
    });
  }

  /** vehicles: built vehicles with chimney, dome and cylinder places. values: the engine's numbers for each. */
  // eslint-disable-next-line max-lines-per-function -- TODO: It covers the chimney, the valves and the cocks of every engine. Make each source a small class with the same method.
  emit(vehicles, values, elapsed, covered = () => false) {
    const k = this.small ? 0.2 : 1;
    const some = spread => (Math.random() - 0.5) * spread;
    // eslint-disable-next-line max-lines-per-function -- TODO: See emit() above: the same fix takes this apart.
    vehicles.forEach((vehicle, i) => {
      const { exhaust, darkness, safetyValve, cylinderCocks, speed, travelled } = values(i);
      if (
        !vehicle.chimney ||
        (!exhaust && !safetyValve && !cylinderCocks && vehicle.power !== 'steam')
      ) {
        return;
      }
      const q = vehicle.group.quaternion;
      const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
      const side = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
      const world = local => local.clone().applyQuaternion(q).add(vehicle.group.position);
      const carry = forward.clone().multiplyScalar(speed);
      const steadily = (key, rate, make) => {
        let owed = (this.owed.get(key) ?? 0) + rate * elapsed;
        while (owed >= 1) {
          make();
          owed--;
        }
        this.owed.set(key, owed);
      };
      const top = world(vehicle.chimney);
      // Under a roof there is no sun on the smoke and no wind, and it spreads along the crown.
      this.roof = covered(top) ? vehicle.group.position.y + (this.small ? 1.55 : 5.4) : null;
      if (vehicle.power === 'steam') {
        const turns = (Math.abs(travelled) / (2 * Math.PI * vehicle.wheelRadius)) * 4;
        const past = turns % 1;
        const each = (Math.abs(speed) / (2 * Math.PI * vehicle.wheelRadius)) * 4;
        // At walking pace every beat stands alone. From about eight a second they run together.
        const apart = Math.max(0, 1 - each / 8);
        const rush = 1 - apart + apart * 2.6 * Math.max(0, 1 - past * 1.6) ** 2;
        const tone = 0.95 - darkness * 0.6;
        if (exhaust > 0.03 && Math.abs(speed) > 0.02) {
          steadily(vehicle.group.uuid + 'beat', 64 * rush, () =>
            this.puff(
              top.clone().addScaledVector(carry, -elapsed * Math.random()),
              new THREE.Vector3(
                some(0.9) * k,
                (3 + exhaust * 5.5 + Math.random() * 1.6) *
                  (0.7 + rush * 0.3) *
                  (this.small ? 0.42 : 1),
                some(0.9) * k,
              ).addScaledVector(carry, 0.5 + some(0.1)),
              {
                size: (0.15 + exhaust * 0.1) * k,
                grow: (1.1 + exhaust * 0.9 + Math.random() * 0.8) * k,
                life: 2.2 + exhaust * 1.8 + Math.random() * 1.6,
                tone: tone + some(0.08),
                thick: 0.05 + exhaust * 0.3,
                rise: k,
              },
            ),
          );
        }
        steadily(vehicle.group.uuid + 'idle', 18, () =>
          this.puff(
            top.clone().addScaledVector(carry, -Math.random() * elapsed),
            new THREE.Vector3(
              some(0.2) * k,
              1.1 * (this.small ? 0.45 : 1),
              some(0.2) * k,
            ).addScaledVector(carry, 0.6),
            {
              size: 0.13 * k,
              grow: 0.55 * k,
              life: 1.6 + Math.random(),
              tone: 0.75 - darkness * 0.45,
              thick: 0.035,
              rise: k,
            },
          ),
        );
        if (safetyValve > 0 && vehicle.dome) {
          steadily(vehicle.group.uuid + 'valve', 34, () =>
            this.puff(
              world(vehicle.dome),
              new THREE.Vector3(
                some(0.5) * k,
                7.5 * (this.small ? 0.4 : 1),
                some(0.5) * k,
              ).addScaledVector(carry, 0.8),
              { size: 0.09 * k, grow: 1.1 * k, life: 1.3, tone: 1, thick: 0.34, rise: k },
            ),
          );
        }
        if (cylinderCocks > 0 && vehicle.cylinders) {
          steadily(vehicle.group.uuid + 'cocks', 46 * cylinderCocks, () => {
            const at = vehicle.cylinders[Math.random() < 0.5 ? 0 : 1];
            const out = Math.sign(at.x);
            this.puff(
              world(at),
              side
                .clone()
                .multiplyScalar(out * (3.2 + some(1)) * (this.small ? 0.5 : 1))
                .addScaledVector(carry, 0.8)
                .add(new THREE.Vector3(0, some(0.6) * k, 0)),
              { size: 0.1 * k, grow: 1.25 * k, life: 1.1, tone: 1, thick: 0.3, rise: k * 0.5 },
            );
          });
        }
      } else if (exhaust > 0) {
        steadily(vehicle.group.uuid, 24 + exhaust * 40, () =>
          this.puff(
            top.clone().addScaledVector(carry, -Math.random() * elapsed),
            new THREE.Vector3(
              some(0.4) * k,
              (1.7 + exhaust * 3.6) * (this.small ? 0.35 : 1),
              some(0.4) * k,
            ).addScaledVector(carry, 0.5),
            {
              size: 0.13 * k,
              grow: (0.7 + exhaust * 0.7) * k,
              life: 0.9 + exhaust * 1.4,
              tone: 0.42 - darkness * 0.34,
              thick: 0.035 + exhaust * darkness * 0.4,
              rise: k,
            },
          ),
        );
      }
    });
  }

  update(elapsed, camera) {
    const k = this.small ? 0.35 : 1;
    const wind = new THREE.Vector3(0.9 * k, 0, 0.5 * k);
    const drag = Math.exp(-elapsed * 1.7);
    this.puffs = this.puffs.filter(p => (p.age += elapsed) < p.life);
    for (const p of this.puffs) {
      if (p.roof === null) {
        p.way.sub(wind).multiplyScalar(drag).add(wind);
      } else {
        p.way.multiplyScalar(drag);
      }
      p.way.y += elapsed * 0.55 * p.rise;
      p.at.addScaledVector(p.way, elapsed);
      if (p.roof !== null && p.at.y > p.roof) {
        p.at.y = p.roof;
        p.way.y = 0;
      }
      p.turn += p.spin * elapsed;
      p.far = p.at.distanceToSquared(camera.position);
    }
    this.puffs.sort((a, b) => b.far - a.far);
    this.puffs.forEach((p, i) => {
      const t = p.age / p.life;
      this.place.setXYZW(
        i,
        p.at.x,
        p.at.y,
        p.at.z,
        p.size + p.grow * Math.sqrt(t) * Math.min(1, p.age * 2.5),
      );
      this.look.setXYZW(i, p.tone, p.thick * Math.min(1, p.age * 14) * (1 - t) ** 1.5, t, p.turn);
    });
    this.place.needsUpdate = this.look.needsUpdate = true;
    this.mesh.geometry.instanceCount = this.puffs.length;
    this.material.uniforms.sunView.value
      .copy(this.sky.sun)
      .transformDirection(camera.matrixWorldInverse);
  }
}
