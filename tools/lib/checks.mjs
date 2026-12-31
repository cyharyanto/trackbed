// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// What makes a railway valid. Each check takes what the engine or the page's own scenery code made, and returns faults:
// { check, text, x, z }. tests/validator.mjs proves each one with a broken example.

export { bedSpace, belongsOnBed, checkBed } from './checks/bed.mjs';
export { checkCredit, creditRailway } from './checks/credits.mjs';
export { checkCrossings } from './checks/crossings.mjs';
export {
  checkHouses,
  checkPlotsBesideTrack,
  checkTerraces,
  checkVillages,
} from './checks/villages.mjs';
export { checkTownBuildings, checkTownPlan } from './checks/towns.mjs';
export { checkBuildings, checkDams, checkHerds, checkHides } from './checks/farms.mjs';
export { checkFooting, checkGround, checkStanding, checkWatching } from './checks/ground.mjs';
export { checkTrees } from './checks/plants.mjs';
export { SpaceCheck } from './checks/space.mjs';
export { checkSlopes, checkTrack, measureTrack } from './checks/track.mjs';
export { trainSpace } from '../../web/view/space.js';
