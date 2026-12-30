// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Takes the picture of the first screen that README.md shows, as a new player meets it.
//
//   node tools/make-menu-picture.mjs    writes docs/pictures/first-screen.webp

import { writeFileSync } from 'node:fs';
import { openBrowser } from '../tests/browser.mjs';
import { webp } from './lib/webp.mjs';

const WIDTH = 1920;
const HEIGHT = 1080;
const QUALITY = 0.82;
const OUT = 'docs/pictures/first-screen.webp';

const browser = await openBrowser({ width: WIDTH, height: HEIGHT });
try {
  const page = await browser.context.newPage();
  await page.goto(browser.url);
  await page.waitForFunction(() => document.querySelector('#times input:checked'));
  // As tall as the menu, so that nothing of it is out of sight.
  const tall = await page.evaluate(() =>
    Math.max(...[...document.querySelectorAll('#welcome, #welcome *')].map(e => e.scrollHeight)),
  );
  await page.setViewportSize({ width: WIDTH, height: tall });
  await page.waitForTimeout(1500);
  const packed = await webp(page, QUALITY);
  writeFileSync(OUT, packed);
  console.log(`${OUT}: ${WIDTH} by ${tall}, ${Math.round(packed.length / 1024)} KB`);
} finally {
  await browser.close();
}
