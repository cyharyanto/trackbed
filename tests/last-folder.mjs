// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// A person drives a route from a folder of their own, leaves, and finds the folder and the choices again. The default railways serve as that folder. The
// browser's private file store stands in for the disk, because no program may press the buttons of the browser's own folder window.
//
//   node tests/last-folder.mjs

import { openBrowser } from './browser.mjs';
import { ownFiles } from './chosen-files.mjs';

const files = ownFiles();

/** Copies files to the browser's private store, and answers the page's question for a folder with it. Runs in the page. */
async function fillStore(files) {
  const store = await navigator.storage.getDirectory();
  const folder = await store.getDirectoryHandle('My trains', { create: true });
  for (const [path, base64] of files) {
    const parts = path.split('/');
    const name = parts.pop();
    let place = folder;
    for (const part of parts) {
      place = await place.getDirectoryHandle(part, { create: true });
    }
    const file = await (await place.getFileHandle(name, { create: true })).createWritable();
    await file.write(Uint8Array.from(atob(base64), letter => letter.charCodeAt(0)));
    await file.close();
  }
  globalThis.showDirectoryPicker = async () => folder;
}

const browser = await openBrowser();
let failed = false;
const check = (good, text) => {
  console.log(`${good ? 'ok  ' : 'FAIL'} ${text}`);
  failed ||= !good;
};
try {
  const page = await browser.context.newPage();
  page.on('pageerror', error => check(false, `the page reported: ${error}`));
  const chosen = () =>
    page.evaluate(() =>
      Object.fromEntries(
        ['route', 'train', 'start', 'path', 'time', 'season'].map(id => [
          id,
          document.getElementById(id).value,
        ]),
      ),
    );
  const ready = () => page.waitForSelector('#choose[data-from=folder]', { timeout: 60000 });
  await page.goto(browser.url);
  await page.waitForSelector('#pickFolder:not([hidden])');
  await page.evaluate(fillStore, files);
  await page.click('#pickFolder');
  await ready();
  const routes = await page.locator('#route option').evaluateAll(all => all.map(one => one.value));
  check(routes.length > 1, `the folder offers ${routes.length} routes`);
  await page.selectOption('#route', routes.at(-1));
  await page.waitForTimeout(1500);
  await page.fill('#time', '14:25');
  await page.selectOption('#season', '2');
  const before = await chosen();
  await page.click('#choose .go');
  await page.waitForSelector('#loading:not([hidden])');

  // Leaving a drive loads the page anew.
  await page.reload();
  await ready();
  const after = await chosen();
  check(
    JSON.stringify(after) === JSON.stringify(before),
    `after leaving, the choices are the same: ${JSON.stringify(after)}`,
  );
} finally {
  await browser.close();
}
process.exitCode = failed ? 1 : 0;
