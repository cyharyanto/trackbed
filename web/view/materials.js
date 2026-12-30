// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The materials of land, track and buildings.

import * as THREE from 'three';
import { groundMaterial } from './materials/ground-material.js';
import { sprays as leafSprays } from './materials/leaf-pictures.js';

export async function loadMaterials(assets) {
  const plain = options => new THREE.MeshStandardMaterial(options);
  const [ballast, sleeper, rust, bark, brick, stone, roof, boards, asphalt, sprays] =
    await Promise.all([
      assets.surface('ballast', { color: '#c9c6c2' }),
      assets.surface('sleeper', { color: '#b9a99a' }),
      assets.surface('rust', { color: '#9c7a68', metalness: 0.35 }),
      assets.surface('bark', { color: '#d9cfc2' }),
      assets.surface('brick'),
      assets.surface('stone'),
      assets.surface('roof', { color: '#f4f1ea', metalness: 0.1, side: THREE.DoubleSide }),
      assets.surface('boards'),
      assets.surface('asphalt', { color: '#cfcdc8' }),
      leafSprays(assets),
    ]);
  // The photograph of the roof is almost black. Only its ridges are used, over the colours of galvanised and painted iron.
  const siding = roof.clone();
  siding.map = roof.map = null;
  roof.color.set('#a3a9a8');
  siding.color.set('#6f8a7c');
  stone.color.setRGB(1.7, 1.62, 1.48); // the photograph is of dark, wet stone
  bark.map.repeat.set(1, 1);
  const barks = ['near', 'far'].map(part => {
    const copy = bark.clone();
    assets.animate(copy, { part, soft: 0 });
    return copy;
  });
  const ground = {};
  await Promise.all(
    ['grass', 'dry', 'dirt'].map(async name => {
      ground[name] = await assets.picture(`surfaces/${name}.jpg`);
      ground[name + 'Normal'] = await assets.picture(`surfaces/${name}-normal.jpg`, false);
    }),
  );
  return {
    ground: groundMaterial(ground),
    ballast,
    sleeper,
    rail: rust,
    bark,
    brick,
    stone,
    roof,
    siding,
    boards,
    asphalt,
    barkNear: barks[0],
    barkFar: barks[1],
    leavesNear: sprays.gum[0],
    leavesFar: sprays.gum[1],
    frondsNear: sprays.jacaranda[0],
    frondsFar: sprays.jacaranda[1],
    palmNear: sprays.palm[0],
    palmFar: sprays.palm[1],
    bananaNear: sprays.banana[0],
    bananaFar: sprays.banana[1],
    railTop: plain({ color: '#d3d6da', roughness: 0.22, metalness: 1 }),
    platformEdge: plain({ color: '#eeeade', roughness: 0.75 }),
    steel: plain({ color: '#25272a', roughness: 0.55, metalness: 0.55 }),
    wheel: plain({ color: '#8a8580', roughness: 0.34, metalness: 0.9 }),
    bright: plain({ color: '#c4c6c8', roughness: 0.2, metalness: 1 }),
    brass: plain({ color: '#c99a45', roughness: 0.25, metalness: 1 }),
    glass: plain({ color: '#0d1417', roughness: 0.05, metalness: 0.4, envMapIntensity: 1.4 }),
    white: plain({ color: '#ece7da', roughness: 0.6 }),
    wire: plain({ color: '#8f9396', roughness: 0.5, metalness: 0.8 }),
    water: plain({
      color: '#2c3a33',
      roughness: 0.06,
      metalness: 0.15,
      transparent: true,
      opacity: 0.9,
    }),
    concrete: asphalt,
  };
}
