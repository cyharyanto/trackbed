// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Checks of what grows: that every branch of a tree is joined to it.

import { THREE } from '../scene.mjs';
import { looseParts } from '../vehicles.mjs';

/** Branches that touch nothing. trees: from treeShapes, by name. The wood is the first part of each. */
export const checkTrees = trees =>
  Object.entries(trees).flatMap(([name, [{ shape }]]) =>
    looseParts(
      new THREE.Group().add(new THREE.Mesh(shape, new THREE.MeshStandardMaterial())),
      `the tree ${name}`,
      4,
    ),
  );
