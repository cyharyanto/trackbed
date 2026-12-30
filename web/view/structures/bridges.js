// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Where the line leaves the ground: tunnels, bridges and viaducts, and the streams under them.

import * as THREE from 'three';
import { seeded } from '../random.js';
import { sweep, wayAlong } from './sweep.js';

// eslint-disable-next-line max-lines-per-function -- TODO: It lists the parts of one thing. Make the lining and each mouth a function.
export function tunnel(site, f) {
  const top = site.size.top;
  const w = site.land.wall - 0.04;
  const wallHigh = site.small ? 1.3 : 3.3;
  const m = site.m;
  const run = wayAlong(f.points, site.small ? 0.5 : 3);
  const floor = top - 0.75 * site.size.k;
  const arch = [[-w, floor]];
  for (let a = 0; a <= 12; a++) {
    const t = Math.PI - (a / 12) * Math.PI;
    arch.push([Math.cos(t) * w, top + wallHigh + Math.sin(t) * w * 0.95]);
  }
  arch.push([w, floor]);
  const inside = new THREE.Mesh(sweep(run, arch, site.small ? 1 : 2.6, true), m.brick.clone());
  inside.material.side = THREE.DoubleSide;
  inside.material.color.set('#8a7a70');
  inside.material.envMapIntensity = 0.3;
  inside.receiveShadow = inside.castShadow = true;
  site.scene.add(inside);
  // A floor of cinders from wall to wall, with a drain on each side.
  const bed = new THREE.Mesh(
    sweep(
      run,
      [
        [-w, floor + 0.3 * site.size.k],
        [-w * 0.9, floor + 0.2 * site.size.k],
        [w * 0.9, floor + 0.2 * site.size.k],
        [w, floor + 0.3 * site.size.k],
      ],
      site.small ? 0.6 : 2,
      true,
    ),
    m.ballast.clone(),
  );
  bed.material.side = THREE.DoubleSide;
  bed.material.color.set('#6d655d');
  bed.material.envMapIntensity = 0.3;
  bed.receiveShadow = true;
  site.scene.add(bed);

  // Stone portals, with wing walls that hold the hillside back.
  for (const [end, out] of [
    [run[0], 1],
    [run.at(-1), -1],
  ]) {
    const kit = site.kit(
      end.x,
      end.y,
      end.z,
      Math.atan2(-end.rz, end.rx) + (out === 1 ? 0 : Math.PI),
    );
    const { add, box } = kit;
    const half = w + (site.small ? 1.6 : 4.4);
    const high = top + wallHigh + w + (site.small ? 0.42 : 1.5);
    const thick = site.small ? 0.2 : 0.9;
    const face = new THREE.Shape();
    face.moveTo(-half, floor);
    face.lineTo(-w, floor);
    face.lineTo(-w, top + wallHigh);
    face.absellipse(0, top + wallHigh, w, w * 0.95, Math.PI, 0, true);
    face.lineTo(w, floor);
    face.lineTo(half, floor);
    face.lineTo(half, high);
    face.lineTo(-half, high);
    face.closePath();
    const wall = new THREE.ExtrudeGeometry(face, {
      depth: thick,
      bevelEnabled: false,
      curveSegments: 16,
    });
    const uv = wall.attributes.uv;
    const p = wall.attributes.position;
    const tile = site.small ? 1 : 2.6;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (p.getX(i) + p.getZ(i) * 0.7) / tile, p.getY(i) / tile);
    }
    add(m.stone, wall, 0, 0, 0);
    box(
      m.stone,
      half * 2 + 0.2 * site.k,
      0.16 * site.k * 1.6,
      thick + 0.16,
      0,
      high + 0.1 * site.k,
      thick / 2,
    );
    for (let i = 0; i <= 12; i++) {
      const a = (Math.PI * i) / 12;
      const r = w + 0.13 * site.k * 1.6;
      box(
        m.brick,
        0.2 * site.k * 1.5,
        0.3 * site.k * 1.5,
        thick + 0.07,
        Math.cos(a) * r,
        top + wallHigh + Math.sin(a) * r * 0.97,
        thick / 2,
        { turnZ: a - Math.PI / 2 },
      );
    }
    for (const s of [-1, 1]) {
      for (let n = 0; n < 5; n++) {
        const long = site.small ? 0.42 : 2;
        const drop = (high - floor) * (1 - (n + 1) * 0.17);
        box(
          m.stone,
          thick,
          drop,
          long,
          s * (half - 0.1 + n * long * 0.34),
          floor + drop / 2,
          thick + long * (n + 0.4),
        );
      }
    }
    kit.done();
  }
}

export function bridge(site, f) {
  deck(site, f, false);
}

export function viaduct(site, f) {
  deck(site, f, true);
}

// eslint-disable-next-line max-lines-per-function -- TODO: It lists the parts of one thing. Make the deck, the girders and the piers a function each.
function deck(site, f, timber) {
  const m = site.m;
  const k = site.size.k;
  const top = site.size.top;
  const run = wayAlong(f.points, site.small ? 0.5 : 2.5);
  const length = run.at(-1).s;
  const half = site.small ? 0.62 : 2.6;
  const under = top - 0.62 * k;
  const kit = site.kit(0, 0, 0);
  const { add } = kit;
  const deep = (timber ? 0.3 : 0.55) * (site.small ? 0.7 : 2);
  add(
    timber ? m.sleeper : m.concrete,
    sweep(
      run,
      [
        [-half, under - 0.1 * k],
        [-half, under + 0.12 * k],
        [half, under + 0.12 * k],
        [half, under - 0.1 * k],
        [-half, under - 0.1 * k],
      ],
      site.small ? 0.6 : 2,
    ),
  );
  for (const s of [-1, 1]) {
    const x = s * half * 0.82;
    const t = 0.03 * k * 2;
    add(
      timber ? m.sleeper : m.rail,
      sweep(
        run,
        [
          [x - t, under - 0.1 * k],
          [x - t, under - deep],
          [x + t, under - deep],
          [x + t, under - 0.1 * k],
        ].reverse(),
        0.8,
      ),
    );
    if (!timber) {
      add(
        m.rail,
        sweep(
          run,
          [
            [x - t * 3, under - deep - t],
            [x - t * 3, under - deep],
            [x + t * 3, under - deep],
            [x + t * 3, under - deep - t],
            [x - t * 3, under - deep - t],
          ],
          0.8,
        ),
      );
    }
  }
  const place = (material, shape, p, across, up) => {
    shape.rotateY(Math.atan2(-p.rz, p.rx));
    add(material, shape, p.x + p.rx * across, p.y + up, p.z + p.rz * across);
  };
  // Railings.
  const posts = Math.round(length / (site.small ? 1 : 2.4));
  const rail = site.small ? 0.62 : 1.15;
  for (let i = 0; i <= posts; i++) {
    const p = run[Math.round((i / posts) * (run.length - 1))];
    for (const s of [-1, 1]) {
      place(
        m.steel,
        new THREE.BoxGeometry(0.05 * k * 1.6, rail, 0.05 * k * 1.6),
        p,
        s * half * 0.97,
        under + rail / 2,
      );
    }
  }
  for (const s of [-1, 1]) {
    for (const h of [0.5, 1]) {
      const x = s * half * 0.97;
      const t = 0.022 * k * 1.6;
      add(
        m.steel,
        sweep(
          run,
          [
            [x - t, under + rail * h - t],
            [x - t, under + rail * h + t],
            [x + t, under + rail * h + t],
            [x + t, under + rail * h - t],
            [x - t, under + rail * h - t],
          ],
          1,
        ),
      );
    }
  }
  // Supports: timber trestles for a viaduct, stone piers for a bridge.
  const bents = timber ? Math.max(3, Math.round(length / (site.small ? 2.1 : 7))) : 2;
  for (let i = 1; i < bents; i++) {
    const p = run[Math.round((i / bents) * (run.length - 1))];
    const foot = site.land.natural(p.x, p.z) - 0.3;
    const high = p.y + under - deep - foot;
    if (high < 0.15) {
      continue;
    }
    if (timber) {
      for (const [x, lean] of [
        [-0.72, 0.14],
        [-0.26, 0.03],
        [0.26, -0.03],
        [0.72, -0.14],
      ]) {
        const post = new THREE.CylinderGeometry(0.055 * k * 1.7, 0.065 * k * 1.7, high * 1.01, 10);
        post.rotateZ(-lean);
        place(m.sleeper, post, p, x * half - lean * high * 0.5, under - deep - high / 2);
      }
      place(
        m.sleeper,
        new THREE.BoxGeometry(half * 1.95, 0.14 * k * 1.6, 0.14 * k * 1.6),
        p,
        0,
        under - deep - 0.04 * k,
      );
      for (const t of [1, -1]) {
        if (high > 0.7) {
          const brace = new THREE.BoxGeometry(
            Math.hypot(half * 1.7, high * 0.8),
            0.09 * k * 1.6,
            0.04 * k * 1.6,
          );
          brace.rotateZ(t * Math.atan2(high * 0.8, half * 1.7));
          place(m.sleeper, brace, p, 0, under - deep - high * 0.48);
        }
      }
    } else {
      const pier = new THREE.BoxGeometry(half * 1.7, high, 0.42 * (site.small ? 1 : 3.4));
      const uv = pier.attributes.uv;
      for (let n = 0; n < uv.count; n++) {
        uv.setXY(n, uv.getX(n) * half * 1.4, uv.getY(n) * high);
      }
      place(m.stone, pier, p, 0, under - deep - high / 2);
    }
  }
  for (const p of [run[0], run.at(-1)]) {
    const foot = Math.min(site.land.natural(p.x, p.z), p.y) - 0.6;
    const high = p.y + under - foot;
    const wall = new THREE.BoxGeometry(half * 2.7, high, 0.5 * (site.small ? 0.7 : 2.6));
    const uv = wall.attributes.uv;
    for (let n = 0; n < uv.count; n++) {
      uv.setXY(n, uv.getX(n) * half * 2, uv.getY(n) * high);
    }
    place(m.stone, wall, p, 0, under - high / 2 + 0.02);
  }
  kit.done();
}

export function stream(site, v) {
  const run = wayAlong(
    v.points.map(([x, z]) => [x, v.bed, z]),
    site.small ? 1 : 5,
  ).filter(p => Math.hypot(p.x - v.points[35][0], p.z - v.points[35][1]) < v.reach * 0.97);
  const rise = site.small ? 0.16 : 0.55;
  const mesh = new THREE.Mesh(
    sweep(
      run,
      [
        [-v.half * 1.9, rise],
        [0, rise],
        [v.half * 1.9, rise],
      ],
      3,
    ),
    site.m.water,
  );
  mesh.receiveShadow = true;
  site.scene.add(mesh);
  const random = seeded(Math.round(v.bed * 100));
  const { rocks, fern } = site.plants;
  for (const [plant, count, low, high] of [
    [rocks, 90, 0.07, 0.3],
    [fern, 40, 0.4, 1],
  ]) {
    plant.shapes.forEach(shape => {
      const n = Math.ceil(count / plant.shapes.length);
      const stones = new THREE.InstancedMesh(shape, plant.material, n);
      const k = site.small ? 1 : 4;
      for (let i = 0; i < n; i++) {
        const p = run[Math.floor(random() * run.length)];
        const across = (random() < 0.5 ? -1 : 1) * v.half * (0.7 + random() * 1.5);
        const x = p.x + p.rx * across;
        const z = p.z + p.rz * across;
        const near = site.land.nearest(x, z);
        const s = (low + random() * (high - low)) * k;
        stones.setMatrixAt(
          i,
          site.land.standing(
            x,
            z,
            { ...near, kind: near.distance < 1 ? 2 : near.kind },
            near.distance < 0.8 * k && near.kind !== 2 ? 0.0001 : s,
            random,
          ).matrix,
        );
      }
      stones.castShadow = stones.receiveShadow = true;
      stones.computeBoundingSphere();
      site.scene.add(stones);
    });
  }
}
