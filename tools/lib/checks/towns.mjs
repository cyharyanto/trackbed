// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Checks of the towns: that no building stands on a street or in another one, and that every part of a building touches the rest.

import { crowded } from '../../../web/view/land/towns.js';
import { looseParts } from '../vehicles.mjs';

/** Buildings of a town that are in the way. */
export const checkTownPlan = towns =>
  towns.flatMap(town =>
    crowded(town).map(({ x, z }) => ({
      check: 'a town',
      text: 'a building stands on a street or in another building',
      x,
      z,
    })),
  );

/** Parts in the air. things: the buildings of a town, each made on its own. */
export const checkTownBuildings = things =>
  things.flatMap(thing => looseParts(thing, thing.name, 8));
