// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Trains drawn from the shape files that came with them. Wheels turn and bogies follow the track.

import * as THREE from 'three';

const turn = new THREE.Matrix4();
const spot = new THREE.Vector3();
const ahead = new THREE.Vector3();

let glowing = null;
function glow() {
  if (glowing) {
    return glowing;
  }
  const canvas = document.createElement('canvas');
  const pen = canvas.getContext('2d');
  const size = (canvas.width = canvas.height = 128);
  const fade = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, strength] of [
    [0, 1],
    [0.12, 0.9],
    [0.3, 0.32],
    [0.6, 0.07],
    [1, 0],
  ]) {
    fade.addColorStop(at, `rgba(255,255,255,${strength})`);
  }
  pen.fillStyle = fade;
  pen.fillRect(0, 0, size, size);
  return (glowing = new THREE.CanvasTexture(canvas));
}

/** A grey box on two dark bogies, for a vehicle whose own shape cannot be used. A train must never have a hole that still has weight. */
function plainVehicle({ length = 15, height = 3.6 }) {
  const paint = new THREE.MeshStandardMaterial({ color: '#7d8280', roughness: 0.8 });
  const iron = new THREE.MeshStandardMaterial({ color: '#2b2a28', roughness: 0.9 });
  const group = new THREE.Group();
  const part = (material, size, y, z) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
    mesh.position.set(0, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  };
  const floor = 1.1;
  part(paint, [2.7, height - floor, length - 1], (height + floor) / 2, 0);
  for (const end of [-1, 1]) {
    part(iron, [2, floor, 2.4], floor / 2, end * length * 0.33);
  }
  return group;
}

export class RouteTrains {
  vehicles = [];
  constructor(scene, content, ground, night) {
    Object.assign(this, { scene, content, ground, night });
  }

  setRoster(roster) {
    for (const vehicle of this.vehicles) {
      this.scene.remove(vehicle.group);
    }
    this.vehicles = roster.map(v => {
      const group = new THREE.Group();
      const body = new THREE.Group();
      group.add(body);
      this.scene.add(group);
      return {
        ...v,
        group,
        body,
        wheels: [],
        bogies: [],
        levels: [],
        parts: {},
        turning: [],
        eye: v.cab && new THREE.Vector3(...v.cab.at),
        chimney: v.power === 'none' ? null : new THREE.Vector3(0, v.height, 0),
      };
    });
    this.vehicles.forEach((vehicle, i) =>
      this.shine(
        vehicle,
        this.vehicles[i - 1]?.train !== vehicle.train,
        this.vehicles[i + 1]?.train !== vehicle.train,
      ),
    );
    return (this.ready = Promise.all(this.vehicles.map(vehicle => this.dress(vehicle))));
  }

  async dress(vehicle) {
    for (const { shape: path, at, turned } of vehicle.shapes ?? []) {
      const shape = await this.content.shape(path, false);
      if (!shape) {
        continue;
      }
      const frame = new THREE.Group();
      frame.position.set(...at);
      if (turned) {
        frame.rotation.y = Math.PI;
      }
      vehicle.body.add(frame);
      const nodes = shape.matrices.map(({ name, rest }) => {
        const node = new THREE.Group();
        node.matrixAutoUpdate = false;
        node.matrix.fromArray(rest);
        node.name = name;
        return node;
      });
      const parents = shape.levels[0].parents;
      nodes.forEach((node, i) => {
        const up = parents[i] ?? -1;
        (up >= 0 && up !== i ? nodes[up] : frame).add(node);
      });
      nodes.forEach(node => {
        const rest = node.matrix.clone();
        if (/^WHEELS\d/i.test(node.name)) {
          vehicle.wheels.push({ node, rest });
        } else if (/^BOGIE\d?$/i.test(node.name)) {
          vehicle.bogies.push({ node, rest });
        }
      });
      const levels = shape.levels.map(level => ({
        distance: level.distance,
        meshes: level.parts.map(({ geometry, material, matrix }) => {
          const mesh = new THREE.Mesh(geometry, material);
          mesh.castShadow = !material.transparent;
          mesh.receiveShadow = true;
          mesh.visible = false;
          if (material.transparent) {
            mesh.renderOrder = 1;
          }
          (nodes[matrix] ?? frame).add(mesh);
          return mesh;
        }),
      }));
      vehicle.levels.push({ levels, now: null });
    }
    if (!vehicle.levels.length) {
      vehicle.body.add(plainVehicle(vehicle));
    }
  }

  /** The lamps that are lit, by the conditions the vehicle's file gives. By night the headlight is bright, by day it is off. */
  shine(vehicle, first, last) {
    vehicle.lamps = [];
    const reversed = Boolean(vehicle.flipped);
    const ahead = reversed ? !last : !first;
    const behind = reversed ? !first : !last;
    const holds = ([headlight, unit, control, time, coupling]) => {
      const lit = this.night ? [0, 3, 4, 5] : [0, 1, 5, 6];
      const units = [true, !first && !last, first, last, last && reversed, first && reversed];
      return (
        lit.includes(headlight) &&
        units[unit] &&
        (!control ||
          control ===
            (vehicle.driven || vehicle.train === this.vehicles.find(v => v.driven)?.train
              ? 2
              : 1)) &&
        (!time || time === (this.night ? 2 : 1)) &&
        [true, ahead && !behind, behind && !ahead, ahead && behind][coupling]
      );
    };
    for (const light of vehicle.lights ?? []) {
      const on = !light.when.length || light.when.some(holds);
      const side = (light.way * Math.PI) / 180;
      const rise = (light.rise * Math.PI) / 180;
      const way = new THREE.Vector3(
        Math.sin(side) * Math.cos(rise),
        Math.sin(rise),
        -Math.cos(side) * Math.cos(rise),
      );
      const [r, g, b, a] = light.colour;
      const colour = new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
      if (light.cone) {
        // One beam is enough: it costs as much as the sun for everything it might reach.
        if (!vehicle.driven || vehicle.light || way.z > 0) {
          continue;
        }
        const beam = new THREE.SpotLight(colour, 0, 600, 0.2, 0.6, 1.6);
        beam.position.set(...light.at);
        beam.target.position
          .copy(beam.position)
          .addScaledVector(way, 130)
          .add(new THREE.Vector3(0, -2.5, 0));
        vehicle.group.add(beam, beam.target);
        vehicle.light = beam;
        beam.userData.full = 5200;
      } else if (on) {
        const lamp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glow(),
            color: colour,
            opacity: (a / 255) * (this.night ? 1 : 0.6),
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            transparent: true,
            fog: false,
          }),
        );
        lamp.position.set(...light.at).addScaledVector(way, 0.08);
        lamp.scale.setScalar(light.radius * 2);
        vehicle.group.add(lamp);
        vehicle.lamps.push({ lamp, way });
      }
    }
  }

  place(vehicles, size) {
    this.vehicles.forEach((vehicle, i) => {
      const n = i * size;
      if (n + size > vehicles.length) {
        return;
      }
      const { group } = vehicle;
      group.position.set(vehicles[n], vehicles[n + 1], vehicles[n + 2]);
      group.quaternion
        .set(vehicles[n + 3], vehicles[n + 4], vehicles[n + 5], vehicles[n + 6])
        .normalize();
      group.updateMatrix();
      const angle = (-vehicles[n + 7] * (vehicle.flipped ? -1 : 1)) / (vehicle.wheelRadius || 0.46);
      turn.makeRotationX(angle % (Math.PI * 2));
      for (const { node, rest } of vehicle.wheels) {
        node.matrix.multiplyMatrices(rest, turn);
      }
      if (this.eye && group.position.distanceTo(this.eye) < 250) {
        for (const { node, rest } of vehicle.bogies) {
          spot.setFromMatrixPosition(rest).applyMatrix4(group.matrix);
          const track = this.ground.nearest(spot.x, spot.z);
          if (track.distance > 1) {
            continue;
          }
          ahead.set(0, 0, -1).applyQuaternion(group.quaternion);
          let way = Math.atan2(-track.dx, -track.dz) - Math.atan2(-ahead.x, -ahead.z);
          way = Math.atan2(Math.sin(way), Math.cos(way));
          if (Math.abs(way) > Math.PI / 2) {
            way -= Math.sign(way) * Math.PI;
          }
          if (Math.abs(way) < 0.3) {
            node.matrix.multiplyMatrices(rest, turn.makeRotationY(way));
          }
        }
      }
    });
  }

  /** How fine each vehicle must be from here. */
  follow(eye) {
    this.eye = eye;
    // A lamp is seen from the side it shines to.
    for (const { group, lamps } of this.vehicles) {
      for (const { lamp, way } of lamps) {
        ahead.copy(way).applyQuaternion(group.quaternion);
        spot.copy(lamp.position).applyMatrix4(group.matrix).subVectors(eye, spot).normalize();
        lamp.visible = ahead.dot(spot) > 0.05;
      }
    }
    for (const vehicle of this.vehicles) {
      const away = vehicle.group.position.distanceTo(eye);
      for (const shape of vehicle.levels) {
        const level =
          shape.levels.find(l => away < l.distance * 2) ??
          (away < 3000 ? shape.levels.at(-1) : null);
        if (level !== shape.now) {
          shape.now?.meshes.forEach(m => {
            m.visible = false;
          });
          level?.meshes.forEach(m => {
            m.visible = true;
          });
          shape.now = level;
        }
      }
    }
  }
  look(vehicle, inside) {
    vehicle.body.visible = !inside;
  }
}
