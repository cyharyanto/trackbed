// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Switches: rails that begin as thin blades and slide from one side to the other, and the hand lever that throws them.

import * as THREE from 'three';
import { gather } from '../join.js';
import { partOf, pathOf, pointAt } from './path.js';

/** At each switch the two rails that lie between the diverging tracks begin as blades. Works out which, and how long.
 * sets: for each switch, its blades. cuts: for each track, which part of its rails they replace. */
export function findBlades(railway, size) {
  const cuts = new Map();
  const sets = railway.switches.map(s => {
    const branches = s.branches.map(({ part, end }) => {
      const i = railway.trackIndex[part];
      const points = railway.track[i];
      if (!points) {
        return null;
      }
      let path = pathOf(points);
      if (end === 'end') {
        path = pathOf(
          [].concat(
            ...path
              .slice()
              .reverse()
              .map(p => [p.x, p.y, p.z]),
          ),
        );
      }
      return { i, end, path, total: path.at(-1).s };
    });
    if (branches.length < 2 || branches.includes(null)) {
      return null;
    }
    const gap = size.half * 2 * 0.2;
    const apart = d => {
      const a = pointAt(branches[0].path, d);
      const b = pointAt(branches[1].path, d);
      return (b.x - a.x) * a.rx + (b.z - a.z) * a.rz;
    };
    let length = 0.2;
    while (length < 40 && Math.abs(apart(length)) < gap) {
      length += size.small ? 0.1 : 0.5;
    }
    const way = Math.sign(apart(length + 1)) || 1;
    branches.forEach((branch, b) => {
      // Seen from the switch, the first track's blade is on the side the second one leaves by, and the other way about.
      branch.side = (b === 0 ? way : -way) * size.half;
      const flipped = branch.end === 'end' ? -1 : 1;
      if (!cuts.has(branch.i)) {
        cuts.set(branch.i, []);
      }
      cuts.get(branch.i).push({ side: Math.sign(branch.side) * flipped, end: branch.end, length });
    });
    return { branches, length, way };
  });
  return { sets, cuts };
}

/** One switch, made from what findBlades() found for it. */
export class Switch {
  constructor(set, size, rails, materials) {
    const { small, half } = size;
    this.way = set.way;
    /** Where the blades begin. */
    this.toe = pointAt(set.branches[0].path, small ? 0.12 : 0.5);
    /** How far the lever stands from the middle of the track. */
    this.out = -set.way * (half + (small ? 0.46 : 1.75));
    this.group = new THREE.Group();
    this.blades = layBlades(this.group, set, size, rails);
    Object.assign(this, makeLever(this, size, materials));
    this.now = null;
    this.wanted = 0;
  }

  /** Which of its roads is set. The first time it is so at once, and later the blades slide over. */
  throwTo(road) {
    this.wanted = road;
    this.now ??= road;
  }

  move(elapsed) {
    if (this.now === null) {
      return;
    }
    this.now +=
      Math.sign(this.wanted - this.now) * Math.min(Math.abs(this.wanted - this.now), elapsed * 1.6);
    // A blade lies against its rail when the road is set its way, and stands clear when it is not.
    this.blades[0].forEach(mesh => {
      mesh.morphTargetInfluences[0] = this.now;
    });
    this.blades[1].forEach(mesh => {
      mesh.morphTargetInfluences[0] = 1 - this.now;
    });
    const ease = this.now * this.now * (3 - 2 * this.now);
    this.lever.rotation.z = (ease - 0.5) * -1.15 * this.way;
    this.target.rotation.y = (ease * Math.PI) / 2;
  }
}

// Each blade has two shapes, against its rail and away from it, and is drawn between them.
function layBlades(group, set, { small, k }, rails) {
  const throwBy = small ? 0.024 : 0.13;
  const w = 0.035 * k;
  return set.branches.map(({ path, side }) => {
    const run = partOf(path, 0, set.length);
    const centre = side + Math.sign(side) * w;
    const open = -Math.sign(side) * throwBy;
    const shut = rails.lay(group, run, centre, (_, d) => open * 0.02 * (1 - d / set.length));
    const away = rails.lay(new THREE.Group(), run, centre, (_, d) => open * (1 - d / set.length));
    shut.forEach((mesh, n) => {
      mesh.geometry.morphAttributes.position = [away[n].geometry.attributes.position];
      mesh.updateMorphTargets();
    });
    return shut;
  });
}

// Tie bar under the blades, and a hand lever whose target turns with them.
function makeLever({ toe, out }, { small, k, top, half, railHeight }, materials) {
  const base = toe.y + top - railHeight;
  const frame = new THREE.Group();
  frame.name = 'switch lever';
  frame.position.set(toe.x, base, toe.z);
  frame.rotation.y = -Math.atan2(toe.rz, toe.rx);
  const bar = new THREE.Mesh(
    new THREE.BoxGeometry(half * 2 + (small ? 0.34 : 1.9), 0.03 * k, 0.05 * k),
    materials.steel,
  );
  bar.position.set((out / 2) * 0.7, 0.02 * k, 0);
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.5 * k, 0.22 * k, 0.6 * k), materials.steel);
  box.position.set(out, 0.02 * k, 0);
  const lever = new THREE.Group();
  lever.position.set(out, 0.1 * k, 0);
  const rod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022 * k, 0.03 * k, 1.05 * k, 8),
    materials.white,
  );
  rod.position.y = 0.52 * k;
  const grip = new THREE.Mesh(
    new THREE.SphereGeometry(0.055 * k, 12, 8),
    new THREE.MeshStandardMaterial({ color: '#c62a1c', roughness: 0.4 }),
  );
  grip.position.y = 1.06 * k;
  lever.add(rod, grip);
  const target = new THREE.Group();
  target.position.set(out + Math.sign(out) * 0.42 * k, 0, 0);
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025 * k, 0.025 * k, 1.2 * k, 8),
    materials.steel,
  );
  mast.position.y = 0.6 * k;
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.19 * k, 0.19 * k, 0.02 * k, 24).rotateX(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: '#c62a1c', roughness: 0.5 }),
  );
  disc.position.y = 1.25 * k;
  const arrow = new THREE.Mesh(
    new THREE.BoxGeometry(0.02 * k, 0.16 * k, 0.42 * k),
    materials.platformEdge,
  );
  arrow.position.y = 1.25 * k;
  target.add(mast, disc, arrow);
  frame.add(bar, box, lever, target);
  frame.traverse(o => {
    o.castShadow = true;
  });
  gather(frame, [lever, target]);
  return { frame, lever, target };
}
