// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The part of three.js that only calculates: places, turns and colours. Code that also runs in a worker takes it from here, because a worker does not
// know the short names of index.html, and has no use for the part that draws. In the page it is the same three.js that everybody uses.

export { Color, Euler, Matrix4, Quaternion, Vector3 } from '../vendor/three/three.core.min.js';
