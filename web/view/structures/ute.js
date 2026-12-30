// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The ute in the yard of a farm.

import * as THREE from 'three';

/** place: [x, z]. turn: which way it stands. */
export function ute(site, [x, z], turn, paint) {
  const { m, land } = site;
  site.making = 'a ute';
  const kit = site.kit(x, land.height(x, z), z, turn);
  const { box, add } = kit;
  box(paint, 1.76, 0.42, 4.9, 0, 0.72, 0);
  for (const s of [-1, 1]) {
    // Dark lines around the door, its handle, and the pillar between the windows.
    for (const pz of [-1.12, 0.42]) {
      box(m.steel, 0.012, 0.44, 0.018, s * 0.882, 0.75, pz);
    }
    box(m.steel, 0.02, 0.03, 0.14, s * 0.885, 0.86, 0.28);
    box(paint, 0.06, 0.46, 0.07, s * 0.77, 1.18, -0.3, { turnZ: s * 0.14 });
    for (const end of [-1.5, 1.45]) {
      add(
        m.steel,
        new THREE.CylinderGeometry(0.42, 0.42, 0.03, 24).rotateZ(Math.PI / 2),
        s * 0.872,
        0.44,
        end,
      );
    }
  }
  box(paint, 1.7, 0.14, 1.25, 0, 0.98, -1.72);
  add(paint, cabin(1.6, 0.62, 1.72, 0.34), 0, 0.92, -0.32);
  add(m.glass, cabin(1.63, 0.44, 1.62, 0.26), 0, 1.0, -0.32);
  for (const s of [-1, 1]) {
    box(m.bright, 0.05, 0.34, 1.95, s * 0.88, 1.06, 1.45);
    for (const end of [-1.5, 1.45]) {
      add(
        m.steel,
        new THREE.CylinderGeometry(0.34, 0.34, 0.2, 20).rotateZ(Math.PI / 2),
        s * 0.79,
        0.34,
        end,
      );
      add(
        m.bright,
        new THREE.CylinderGeometry(0.2, 0.2, 0.21, 14).rotateZ(Math.PI / 2),
        s * 0.795,
        0.34,
        end,
      );
    }
    box(m.white, 0.3, 0.16, 0.06, s * 0.62, 0.8, -2.45);
  }
  box(m.bright, 1.8, 0.34, 0.05, 0, 1.06, 2.42);
  box(m.bright, 1.8, 0.05, 1.95, 0, 0.94, 1.45);
  box(m.steel, 1.7, 0.18, 0.14, 0, 0.52, -2.46);
  kit.done();
  land.keepClear.push([x, z, 2.6]);
}

/** A cabin that narrows towards its roof: width, height, length, and how far each end leans in. */
function cabin(wide, high, long, lean) {
  const shape = new THREE.BoxGeometry(wide, high, long).translate(0, high / 2, 0);
  const p = shape.attributes.position;
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) > high / 2) {
      p.setXYZ(i, p.getX(i) * 0.88, p.getY(i), p.getZ(i) - Math.sign(p.getZ(i)) * lean);
    }
  }
  shape.computeVertexNormals();
  return shape;
}
