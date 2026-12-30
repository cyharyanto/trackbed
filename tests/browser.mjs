// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Opens the built page in Chrome on the real graphics card, for tests that look at the picture.

import { spawn } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { root } from '../tools/lib/engine.mjs';

const chrome =
  process.env.CHROME ??
  [
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  ].find(existsSync);
const freePort = () =>
  new Promise(resolve => {
    const probe = createServer().listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });

// Pictures of an old page prove nothing.
function checkFresh() {
  const stale = readdirSync(join(root, 'web'), { recursive: true })
    .filter(name => /\.(js|css|html)$/.test(name) && !name.startsWith('vendor'))
    .filter(name => {
      const built = join(root, 'dist', name);
      return (
        !existsSync(built) || !readFileSync(built).equals(readFileSync(join(root, 'web', name)))
      );
    });
  if (stale.length) {
    throw new Error(`dist/ is older than web/ (${stale.join(', ')}). Run: make`);
  }
}

/** offline: whether the page may keep files for driving without a connection. Other tests must see the files as they are served. */
export async function openBrowser({
  width = 1280,
  height = 720,
  scale = 1,
  touch = false,
  offline = false,
} = {}) {
  checkFresh();
  const port = await freePort();
  let server;
  const serveAgain = async () => {
    server = spawn(process.execPath, ['serve.mjs', '--port', String(port)], { cwd: root });
    await new Promise(ready => server.stdout.once('data', ready));
  };
  const stopServing = async () => {
    const stopped = new Promise(done => server.once('exit', done));
    server.kill();
    await stopped;
  };
  await serveAgain();
  const browser = await chromium.launch({
    executablePath: chrome,
    args: [
      '--no-sandbox',
      '--use-angle=d3d11',
      '--ignore-gpu-blocklist',
      '--enable-gpu',
      '--force_high_performance_gpu',
      '--disable-background-timer-throttling',
      '--autoplay-policy=no-user-gesture-required',
    ],
  });
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: scale,
    hasTouch: touch,
    isMobile: touch,
    serviceWorkers: offline ? 'allow' : 'block',
  });
  const close = async () => {
    await browser.close();
    server.kill();
  };
  try {
    const probe = await context.newPage();
    const card = await probe.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      const info = gl?.getExtension('WEBGL_debug_renderer_info');
      return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'none';
    });
    await probe.close();
    return {
      context,
      card,
      real:
        /NVIDIA|AMD|Radeon|Intel|Apple/i.test(card) &&
        !/SwiftShader|llvmpipe|Basic Render/i.test(card),
      url: `http://localhost:${port}/`,
      close,
      stopServing,
      serveAgain,
    };
  } catch (error) {
    await close();
    throw error;
  }
}

/** Starts a drive through the first screen's own function and waits until it is on the page. */
export async function startDrive(
  browser,
  {
    route,
    path = 'outbound',
    consist = '',
    activity,
    light = 'day',
    level = 'high',
    weather = 'clear',
  },
) {
  const page = await browser.context.newPage();
  const errors = [];
  // The tests keep the offline worker out, so that they always see the newest files. Chrome reports that as a warning.
  const expected = 'Service Worker registration blocked';
  page.on('console', message => {
    const { type, text } = { type: message.type(), text: message.text() };
    if (['error', 'warning'].includes(type) && !text.startsWith(expected)) {
      errors.push(text.slice(0, 400));
    }
  });
  page.on('pageerror', error => errors.push(String(error)));
  await page.goto(browser.url);
  await page.waitForFunction(() => document.querySelector('#railways input'));
  const choices = await page.evaluate(
    async ([light, weather]) => {
      const { TIMES } = await import('./view/sky.js');
      const { WEATHERS } = await import('./view/weather.js');
      return { time: TIMES[light].clock, weather: WEATHERS[weather].number };
    },
    [light, weather],
  );
  const began = Date.now();
  await page.evaluate(session => trackbed.drive(session), {
    route,
    path,
    consist,
    activity,
    light,
    level,
    ...choices,
  });
  await page.waitForFunction(
    () => trackbed.open || !document.getElementById('again').hidden,
    null,
    { timeout: 90000 },
  );
  if (!(await page.evaluate(() => trackbed.open))) {
    throw new Error(
      `${route}: ${await page.locator('#loadingText').textContent()} ${errors.join('\n')}`,
    );
  }
  return { page, errors, opened: (Date.now() - began) / 1000 };
}

/** Moves simulated time on without waiting for it. The page keeps its own controls. */
export const advance = (page, seconds) =>
  page.evaluate(seconds => trackbed.engine.ask('advance', { seconds }), seconds);

/** After a jump the ground is not made yet, and a picture would show a hole that no player meets. Waits for the squares within this many of the camera. */
export const landAround = (page, squares = 3) =>
  page.waitForFunction(
    squares => {
      const { land, camera } = trackbed.world;
      if (!land) {
        return true;
      }
      // The list of what is missing may still be that of the place before the jump.
      const here = [camera.position.x, camera.position.z].map(v => Math.floor(v / land.square));
      const { queue } = land;
      return land.squares.has(here.join(',')) && (!queue.length || queue[0][1][2] > squares ** 2);
    },
    squares,
    { timeout: 60000 },
  );
