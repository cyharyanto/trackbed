// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// How numbers are shown. The engine always counts in metres, kilograms, newtons and pascals.

const round = (value, digits = 0) => value.toFixed(digits);
/** Rounds to tens, and never shows less than nothing. */
const tens = value => Math.max(0, Math.round(value / 10) * 10);

const METRIC = {
  speed: v => v * 3.6,
  speedUnit: 'km/h',
  distance: m => (m >= 1000 ? `${round(m / 1000, 1)} km` : `${tens(m)} m`),
  length: m => `${round(m)} m`,
  pressure: pa => `${round(pa / 1000)} kPa`,
  pressures: list => `${list.map(pa => round(pa / 1000)).join(' / ')} kPa`,
  force: n => `${round(n / 1000, Math.abs(n) < 10000 ? 2 : 0)} kN`,
  mass: kg => (kg < 10000 ? `${round(kg)} kg` : `${round(kg / 1000, 1)} t`),
  power: (w, small) => `${round(w / 1000, small ? 1 : 0)} kW`,
  volume: litres => `${round(litres)} L`,
  flow: v => `${round(v * 60, 1)} m³/min`,
};

const MILE = 1609.344;
const FOOT = 0.3048;
const PSI = 6894.757;
const POUND_FORCE = 4.448222;
const POUND = 0.45359237;
const HORSEPOWER = 745.7;
const GALLON = 3.785412;

const MILES = {
  speed: v => (v * 3600) / MILE,
  speedUnit: 'mph',
  distance: m => (m >= MILE / 4 ? `${round(m / MILE, 1)} mi` : `${tens(m / FOOT)} ft`),
  length: m => `${round(m / FOOT)} ft`,
  pressure: pa => `${round(pa / PSI)} psi`,
  pressures: list => `${list.map(pa => round(pa / PSI)).join(' / ')} psi`,
  force: n => {
    const pounds = n / POUND_FORCE;
    return Math.abs(pounds) < 2000 ? `${round(pounds)} lbf` : `${round(pounds / 1000, 1)} klbf`;
  },
  mass: kg => {
    const pounds = kg / POUND;
    return pounds < 20000 ? `${round(pounds)} lb` : `${round(pounds / 2000, 1)} short tons`;
  },
  power: w => `${round(w / HORSEPOWER)} hp`,
  volume: litres => `${round(litres / GALLON)} US gal`,
  flow: v => `${round((v * 60) / FOOT ** 3)} cu ft/min`,
};

export const UNITS = { metric: METRIC, miles: MILES };
