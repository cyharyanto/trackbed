// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// A person keeps Trackbed on the device, loses the connection, and still drives. Then the site changes, and old files must not be mixed with new ones.
//
//   node tests/offline.mjs

import { openBrowser, startDrive } from './browser.mjs';

const browser = await openBrowser({ offline: true });
let failed = false;
const check = (good, text) => {
  console.log(`${good ? 'ok  ' : 'FAIL'} ${text}`);
  failed ||= !good;
};
const isShown = (page, id) => page.waitForSelector(`#${id}:not([hidden])`, { timeout: 60000 });

try {
  const page = await browser.context.newPage();
  await page.goto(browser.url);
  await isShown(page, 'keepAll');
  check(true, `the first screen offers: ${await page.textContent('#keepAll')}`);
  await page.click('#keepAll');
  await page.waitForFunction(
    () => /is kept on/.test(document.querySelector('#keepNote').textContent),
    null,
    { timeout: 120000 },
  );
  check(await page.isHidden('#keepAll'), 'all is kept, and the button is gone');
  const askAnotherSite = () =>
    fetch('https://example.com/', { mode: 'no-cors' }).then(
      () => 'answered',
      () => 'refused',
    );
  // The rule in index.html holds for the page, but not for its workers. There the service worker refuses.
  await page.evaluate(() => {
    globalThis.other = new Worker('beside.js', { type: 'module' });
  });
  await page.waitForTimeout(1000);
  for (const [who, place] of [
    ['the page', page],
    ['a worker of the page', page.workers()[0]],
  ]) {
    const answer = await place.evaluate(askAnotherSite);
    check(answer === 'refused', `another site, asked by ${who}: ${answer}`);
  }
  await page.setViewportSize({ width: 1280, height: 1500 });
  await page.screenshot({ path: 'test-results/offline-kept.jpg', type: 'jpeg', quality: 85 });
  await page.close();

  await browser.stopServing();
  const { page: drive, errors } = await startDrive(browser, {
    route: 'Gilas',
    consist: 'coal-loaded',
    level: 'medium',
  });
  await drive.waitForTimeout(8000);
  const seen = await drive.evaluate(() => ({
    speed: trackbed.engine.sample().speed,
    faults: document.querySelectorAll('#faults li').length,
    note: document.querySelector('#keepNote').textContent,
  }));
  check(
    Number.isFinite(seen.speed),
    'a railway that was never opened before drives without a server',
  );
  check(!seen.faults, `nothing is missing in it (${seen.faults} faults)`);
  const wrong = errors.filter(text => !/files\.json|Driving offline|ERR_CONNECTION/.test(text));
  check(!wrong.length, `no errors ${wrong.join('; ')}`);
  await drive.screenshot({ path: 'test-results/offline.jpg', type: 'jpeg', quality: 85 });
  await drive.close();

  // The site after a change: the list that was kept says that one file had other bytes.
  await browser.serveAgain();
  const later = await browser.context.newPage();
  await later.goto(browser.url);
  await isShown(later, 'keepNote');
  await later.evaluate(async () => {
    const shelf = await caches.open('trackbed');
    const address = new URL('files.json', location.href).href;
    const list = await (await shelf.match(address)).json();
    await shelf.put(new URL('sounds/horn.wav', location.href).href, new Response('old'));
    list['sounds/horn.wav'][0] = 'other bytes';
    await shelf.put(address, new Response(JSON.stringify(list)));
  });
  await later.reload();
  await isShown(later, 'keepAll');
  const old = await later.evaluate(async () =>
    Boolean(
      await (await caches.open('trackbed')).match(new URL('sounds/horn.wav', location.href).href),
    ),
  );
  check(!old, 'a file that has changed on the site is dropped, and offered again');
} finally {
  await browser.close();
}
process.exitCode = failed ? 1 : 0;
