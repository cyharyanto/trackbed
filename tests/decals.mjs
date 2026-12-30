// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// A picture that a route lays on the ground must lie on it: on every bump, the right way round, and not beyond its own edge. A hazard must lead to the shape that its
// file names. The land here is made up: waves of earth, and a picture that is red, with one green corner.
//
//   node tests/decals.mjs [picture.jpg]     also writes what is seen

import { writeFileSync } from 'node:fs';
import { openBrowser } from './browser.mjs';
import { openOwn, ownFiles } from './chosen-files.mjs';
import { EngineSession } from '../tools/lib/engine.mjs';

const TILE = [-5400, 9199];
const SAMPLES = 256;
const PATCHES = 16;
const FLOOR = 60;
const SCALE = 0.01;
const PLACE = [300, 75, 400]; // east, up and north from the middle of the tile
const SIZE = [60, 40];

const base64 = data => Buffer.from(data).toString('base64');

/** Waves about 5 m high and 100 m long, as heights in steps of SCALE. */
function heights() {
  const out = new Uint16Array(SAMPLES * SAMPLES);
  for (let k = 0; k < SAMPLES; k++) {
    for (let i = 0; i < SAMPLES; i++) {
      out[k * SAMPLES + i] = 1500 + 250 * (Math.sin(i / 2) + Math.cos(k / 1.7));
    }
  }
  return new Uint8Array(out.buffer);
}

// Such files are binary, as a rule. In the text form Open Rails does not read the closing bracket of a patch and of a uvcalc, so they are left out here.
function groundFile(name) {
  const patch = 'terrain_patchset_patch ( 0 0 0 0 0 0 0 0 0 0 0.0625 0 0 0.0625 0';
  return `SIMISA@@@@@@@@@@JINX0t6t______

terrain (
  terrain_errthreshold_scale ( 1 )
  terrain_alwaysselect_maxdist ( 0 )
  terrain_samples (
    terrain_nsamples ( ${SAMPLES} )
    terrain_sample_rotation ( 0 )
    terrain_sample_floor ( ${FLOOR} )
    terrain_sample_scale ( ${SCALE} )
    terrain_sample_size ( 8 )
    terrain_sample_ybuffer ( "${name}_y.raw" )
  )
  terrain_shaders ( 1
    terrain_shader ( "DetailTerrain"
      terrain_texslots ( 1 terrain_texslot ( "earth.ace" 1 0 ) )
      terrain_uvcalcs ( 1 terrain_uvcalc ( 1 0 0 0 )
    )
  )
  terrain_patches (
    terrain_patchsets ( 1
      terrain_patchset (
        terrain_patchset_distance ( 0 )
        terrain_patchset_npatches ( ${PATCHES} )
        terrain_patchset_patches ( ${`${patch}\n`.repeat(PATCHES * PATCHES)} )
      )
    )
  )
)
`;
}

/** A plain DDS file of 64 by 64 points, red with a green corner at the top left. */
function pictureFile() {
  const size = 64;
  const head = Buffer.alloc(128);
  head.write('DDS ');
  for (const [at, value] of [
    [4, 124],
    [8, 0x100f],
    [12, size],
    [16, size],
    [20, size * 4],
    [76, 32],
    [80, 0x41],
    [88, 32],
    [92, 0xff0000],
    [96, 0xff00],
    [100, 0xff],
    [104, 0xff000000],
    [108, 0x1000],
  ]) {
    head.writeUInt32LE(value, at);
  }
  const points = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      points.set(x < 24 && y < 24 ? [0, 200, 0, 255] : [0, 0, 220, 255], (y * size + x) * 4);
    }
  }
  return Buffer.concat([head, points]);
}

const things = `
	Transfer (
		UiD ( 900 )
		Width ( ${SIZE[0]} )
		Height ( ${SIZE[1]} )
		FileName ( yard.dds )
		Position ( ${PLACE.join(' ')} )
		QDirection ( 0 0.258819 0 0.965926 )
	)
	Hazard (
		UiD ( 901 )
		TrItemId ( 0 0 )
		FileName ( animal.haz )
		Position ( 100 70 100 )
		QDirection ( 0 0 0 1 )
	)
)`;

const session = new EngineSession('dist/content');
await session.call('PrepareScenery');
const [, , found] = (await session.call('GroundName', ...TILE, 1)).split(',');
await session.close();
const name = found.trim();
const files = [
  ...ownFiles().map(([path, data]) => {
    if (!/wattlecreek\/world\/w-005400\+009199\.w$/i.test(path)) {
      return [path, data];
    }
    const text = Buffer.from(data, 'base64').toString('utf16le');
    return [path, base64(Buffer.from(text.replace(/\)\s*$/, things), 'utf16le'))];
  }),
  [
    `ROUTES/WattleCreek/TILES/${name}.t`,
    base64(Buffer.from('\ufeff' + groundFile(name), 'utf16le')),
  ],
  [`ROUTES/WattleCreek/TILES/${name}_y.raw`, base64(heights())],
  ['ROUTES/WattleCreek/TEXTURES/yard.dds', base64(pictureFile())],
  [
    'ROUTES/WattleCreek/animal.haz',
    base64(
      'SIMISA@@@@@@@@@@JINX0h0t______\n\nTr_Worldfile (\n FileName ( made-up.s )\n Distance ( 10 )\n Speed ( 3 )\n)\n',
    ),
  ],
];

/** Compares every corner of the picture with the ground, and looks at it from above. Runs in the page. */
async function inspect([x, z, [east, , north]]) {
  const { world } = trackbed;
  const { land, things: scenery, scene, renderer, camera } = world;
  const [mx, mz] = land.middle(x, z);
  await land.around(mx, mz);
  await scenery.around(mx, mz);
  const { decals } = scenery.tiles.get(`${x},${z}`);
  if (!decals.length) {
    return {
      laid: 0,
      tile: Boolean(land.tiles.get(`${x},${z}`)),
      things: (await world.content.ask('world', { x, z })).map(({ kind }) => kind),
      faults: [...trackbed.faults],
    };
  }
  const { position, geometry } = decals[0];
  const points = geometry.attributes.position;
  let worst = 0;
  for (let i = 0; i < points.count; i++) {
    const height = land.height(position.x + points.getX(i), position.z + points.getZ(i));
    worst = Math.max(worst, Math.abs(position.y + points.getY(i) - height));
  }
  const at = [mx + east, mz - north];
  const { render } = world;
  world.render = () => {}; // the page must not draw between the two lines below
  world.trains.vehicles.forEach(vehicle => {
    vehicle.group.visible = false;
  });
  const look = (dx, dy, dz) => {
    camera.clearViewOffset();
    camera.position.set(at[0] + dx, position.y + dy, at[1] + dz);
    camera.up.set(0, dy > 100 ? 0 : 1, dy > 100 ? -1 : 0);
    camera.lookAt(at[0], position.y, at[1]);
    camera.updateMatrixWorld();
    scenery.dirty = true;
    scenery.follow(camera.position);
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 360;
    canvas.getContext('2d').drawImage(renderer.domElement, 0, 0, 640, 360);
    return canvas;
  };
  const above = look(0, 120, 0.01);
  const pixels = above.getContext('2d').getImageData(0, 0, 640, 360).data;
  const seen = { red: 0, green: 0, greenAt: [0, 0] };
  for (let i = 0; i < pixels.length; i += 4) {
    const [r, g, b] = pixels.subarray(i, i + 3);
    if (r > 60 && r > 2.5 * g && r > 2.5 * b) {
      seen.red++;
    } else if (g > 40 && g > 1.5 * r && g > 1.5 * b) {
      seen.green++;
      seen.greenAt[0] += (i / 4) % 640;
      seen.greenAt[1] += Math.floor(i / 4 / 640);
    }
  }
  seen.greenAt = seen.greenAt.map(sum => sum / Math.max(1, seen.green));
  const metres = (2 * 120 * Math.tan((camera.fov * Math.PI) / 360)) / 360;
  const picture = look(45, 28, 55).toDataURL('image/jpeg', 0.9);
  world.render = render;
  return {
    laid: decals.length,
    worst,
    ...seen,
    area: (seen.red + seen.green) * metres ** 2,
    metres,
    picture,
    faults: [...trackbed.faults],
  };
}

const browser = await openBrowser({ width: 640, height: 360 });
let failed = false;
const check = (good, text) => {
  console.log(`${good ? 'ok  ' : 'FAIL'} ${text}`);
  failed ||= !good;
};
try {
  const page = await browser.context.newPage();
  page.on('pageerror', error => check(false, `the page reported: ${error}`));
  await page.goto(browser.url);
  await page.waitForFunction(() => document.querySelector('#railways input'));
  await page.evaluate(openOwn, files);
  await page.waitForSelector('#choose[data-from=folder]', { timeout: 30000 });
  await page.evaluate(session => void trackbed.drive(session), {
    route: 'WattleCreek',
    path: 'outbound',
    consist: 'branch-train',
    time: '10:00',
    level: 'low',
  });
  await page.waitForFunction(() => trackbed.open, null, { timeout: 60000 });
  await page.waitForTimeout(500);
  const seen = await page.evaluate(inspect, [...TILE, PLACE]);
  if (!seen.laid) {
    throw new Error(`Nothing was laid: ${JSON.stringify(seen)}`);
  }
  check(seen.laid === 1, `${seen.laid} picture on the ground`);
  check(seen.worst < 0.01, `it lies on the ground, at worst ${seen.worst?.toFixed(4)} m off`);
  const area = SIZE[0] * SIZE[1];
  check(
    Math.abs(seen.area / area - 1) < 0.12,
    `from above it covers ${Math.round(seen.area)} of ${area} square metres`,
  );
  const share = seen.green / (seen.red + seen.green);
  check(Math.abs(share - 0.14) < 0.03, `its green corner is ${share.toFixed(2)} of it`);
  // Its middle is 18.75 m to the left and 12.5 m up in the picture, which is turned by 30 degrees. Open Rails gives the
  // turn to its matrix as it is (WorldPositionFromMSTSLocation in Viewer3D/Scenery.cs), and there a positive one is counter-clockwise, seen from above.
  const [left, up] = [18.75, 12.5];
  const turn = Math.PI / 6;
  const right = [
    320 + (-up * Math.sin(turn) - left * Math.cos(turn)) / seen.metres,
    180 - (up * Math.cos(turn) - left * Math.sin(turn)) / seen.metres,
  ];
  const off = Math.hypot(seen.greenAt[0] - right[0], seen.greenAt[1] - right[1]) * seen.metres;
  check(off < 3, `the corner is ${off.toFixed(1)} m from where it belongs`);
  check(
    seen.faults.some(text => /GLOBAL\\SHAPES\\made-up\.s/i.test(text)),
    `the hazard leads to its shape: ${seen.faults.filter(text => /made-up|haz/.test(text))}`,
  );
  if (process.argv[2]) {
    writeFileSync(process.argv[2], Buffer.from(seen.picture.split(',')[1], 'base64'));
  }
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);
