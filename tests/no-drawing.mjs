// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// A browser without WebGL 2 says so on the first screen, and fetches neither the engine nor the pictures.
//
//   node tests/no-drawing.mjs

import { openBrowser } from './browser.mjs';

let faults = 0;
const check = (what, holds, found = '') => {
  console.log(`${holds ? 'ok  ' : 'FAIL'} ${what}${found === '' ? '' : `: ${found}`}`);
  faults += holds ? 0 : 1;
};

/** Takes WebGL 2 away, as a browser does when it is turned off. */
function withoutWebGl() {
  const usual = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
    return kind.startsWith('webgl') ? null : usual.call(this, kind, ...rest);
  };
}

const browser = await openBrowser({ width: 960, height: 540 });
try {
  const page = await browser.context.newPage();
  const large = [];
  page.on('request', request => {
    if (/\.wasm|\/assets\/.*\.(webp|jpg|png|ktx2|glb)/.test(request.url())) {
      large.push(request.url());
    }
  });
  await page.addInitScript(withoutWebGl);
  await page.goto(browser.url);
  await page.waitForSelector('#railways input', { state: 'attached' });
  const note = await page.locator('#lastDrive').textContent();
  check('the first screen says so', /WebGL/.test(note), note);
  await page.click('.start .go');
  await page.waitForFunction(() => !document.getElementById('again').hidden);
  const failure = await page.locator('#loadingText').textContent();
  check('so does an attempt to drive', /WebGL/.test(failure), failure);
  check('nothing large was fetched', large.length === 0, large.length);
  await page.close();

  const usual = await browser.context.newPage();
  await usual.goto(browser.url);
  await usual.waitForSelector('#railways input', { state: 'attached' });
  check(
    'a browser that can draw reads nothing of it',
    !(await usual.locator('#lastDrive').isVisible()),
  );
} finally {
  await browser.close();
}
process.exitCode = faults ? 1 : 0;
