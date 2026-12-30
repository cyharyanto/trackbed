// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Takes the picture of the first screen: a real drive, drawn at the highest quality, without the controls. It needs a graphics card, so the build cannot make
// it, and template/cover.webp is kept in the repository. Which train it shows, where and when, is content: template/cover.json.
//
//   node tools/make-cover.mjs                 writes template/cover.webp
//   node tools/make-cover.mjs --out try.webp  writes elsewhere
//
// In the file, `eye` and `at` say where the camera stands and looks: metres from the first engine, to the right, up and back. `fov` is the angle of the lens, and
// `seconds` how long the train has run. Each can be tried here first, as in --light evening --eye -8,3,-20. --level takes a quicker picture.

import { readFileSync, writeFileSync } from 'node:fs';
import { advance, openBrowser, startDrive } from '../tests/browser.mjs';
import { webp } from './lib/webp.mjs';

const WIDTH = 1920;
const HEIGHT = 1080;
const QUALITY = 0.86;

const option = (name, usual) => {
  const at = process.argv.indexOf(`--${name}`);
  return at < 0 ? usual : process.argv[at + 1];
};
const numbers = value => String(value).split(',').map(Number);
const cover = JSON.parse(readFileSync('template/cover.json', 'utf8'));
const shot = {
  eye: numbers(option('eye', cover.eye)),
  at: numbers(option('at', cover.at)),
  fov: Number(option('fov', cover.fov)),
};

/** Holds the camera at one place beside the first engine. Runs in the page. */
function holdCamera({ eye, at, fov }) {
  const { world } = globalThis.trackbed;
  world.moveCamera = ({ group }) => {
    const { camera } = world;
    const Vector = camera.position.constructor;
    group.updateMatrixWorld(true);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.position.copy(new Vector(...eye).applyMatrix4(group.matrixWorld));
    camera.lookAt(new Vector(...at).applyMatrix4(group.matrixWorld));
  };
}

const browser = await openBrowser({ width: WIDTH, height: HEIGHT });
try {
  if (!browser.real) {
    throw new Error(`This needs a real graphics card, not ${browser.card}.`);
  }
  const { page, errors } = await startDrive(browser, {
    route: cover.route,
    consist: cover.train,
    light: option('light', cover.light),
    level: option('level', 'ultra'),
  });
  await page.addStyleTag({ content: '#drive { display: none !important; }' });
  await page.evaluate(() => {
    globalThis.trackbed.set('trainBrake', 0);
    globalThis.trackbed.set('throttle', 100);
  });
  await advance(page, Number(option('seconds', cover.seconds)));
  await page.evaluate(holdCamera, shot);
  await page.waitForTimeout(4000); // the smoke rises and the plants around the new place are set out
  const packed = await webp(page, QUALITY);
  const out = option('out', 'template/cover.webp');
  writeFileSync(out, packed);
  console.log(`${out}: ${WIDTH} by ${HEIGHT}, ${Math.round(packed.length / 1024)} KB`);
  if (errors.length) {
    throw new Error(`The page reported: ${errors[0]}`);
  }
} finally {
  await browser.close();
}
