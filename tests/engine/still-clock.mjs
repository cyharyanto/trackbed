// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Stops the clock that the engine sees. Open Rails looks at it in a few places: it updates the signals only for as long as a small share of time lasts, and
// takes some of its chances from the milliseconds. So the same drive can differ on a busy computer. For a comparison the time must not count.
// Load it before anything else, in every thread: node --import ./tests/engine/still-clock.mjs

const MOMENT = Date.UTC(2026, 0, 1);
Date.now = () => MOMENT;
performance.now = () => 1000;
