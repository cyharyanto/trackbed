// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// A phone, held either way: the picture is free for the train, no control hides another, a thumb can hit each one, and a level that is too much is explained.
// It shows the layout and not the speed: that needs a real phone.
//
//   node tests/phone.mjs      pictures go to test-results/phone/

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { advance, openBrowser, startDrive } from './browser.mjs';
import { root } from '../tools/lib/engine.mjs';

const out = join(root, 'test-results', 'phone');
mkdirSync(out, { recursive: true });

const SIZES = {
  small: { width: 360, height: 640 },
  large: { width: 412, height: 780 },
  'small on its side': { width: 667, height: 320 },
  'large on its side': { width: 860, height: 360 },
};
const TRAINS = {
  diesel: { route: 'Gilas', consist: 'coal-loaded', light: 'dawn', level: 'low' },
  steam: { route: 'WattleCreek', consist: 'branch-steam', level: 'low' },
};
const THUMB = 38; // points: the least side of something to touch
const FREE = 0.55; // of the height, between the levers: they stand at the edges and can be seen through

let faults = 0;
const check = (what, true_, found = '') => {
  console.log(`${true_ ? 'ok  ' : 'FAIL'} ${what}${found ? `: ${found}` : ''}`);
  faults += true_ ? 0 : 1;
};

/** Runs in the page: every control and reading that can be seen, with its place, and where the engine is in the picture. */
function look() {
  const boxOf = element => {
    const { left, top, right, bottom } = element.getBoundingClientRect();
    return { left, top, right, bottom };
  };
  const seen = [
    ...document.querySelectorAll('#drive button, .lever, .readings, #cutoffBox, #stats'),
  ]
    .filter(element => element.checkVisibility())
    .filter(element => !element.parentElement.closest('#stats'))
    .map(element => ({
      name: element.id || element.className || element.textContent,
      touch: element.matches('button'),
      ...boxOf(element),
    }));
  const { world } = globalThis.trackbed;
  const place = world.camera.position.clone();
  world.watching.vehicles[world.watching.driven].group
    .getWorldPosition(place)
    .project(world.camera);
  return {
    seen,
    engine: { x: ((place.x + 1) / 2) * innerWidth, y: ((1 - place.y) / 2) * innerHeight },
    width: innerWidth,
    height: innerHeight,
  };
}

/** Runs in the page: a place where only the picture is. */
function pictureAt() {
  for (let y = innerHeight / 3; y < innerHeight; y += 10) {
    for (let x = innerWidth / 4; x < innerWidth * 0.75; x += 10) {
      if (document.elementFromPoint(x, y)?.id === 'view') {
        return [x, y];
      }
    }
  }
  throw new Error('no place of the picture is free');
}

const overlap = (a, b) =>
  Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
  Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;

/** The rectangle in the middle that nothing covers: between the levers, below the readings and above the buttons. */
function middleOf({ seen, height }) {
  const named = name => seen.find(one => one.name.includes(name));
  const upper = Math.max(named('readings').bottom, 0);
  const lower = Math.min(
    height,
    ...seen.filter(one => one.top > height / 2 && !one.name.includes('lever')).map(one => one.top),
  );
  return { left: named('power').right, right: named('brake').left, top: upper, bottom: lower };
}

function checkLayout(name, now, { opened = false } = {}) {
  const { seen, width, height, engine } = now;
  const pairs = seen.flatMap((a, i) =>
    seen
      .slice(i + 1)
      .filter(b => overlap(a, b))
      .map(b => `${a.name} and ${b.name}`),
  );
  check(`${name}: nothing hides another control`, !pairs.length, pairs.join(', '));
  const outside = seen.filter(
    ({ left, top, right, bottom }) =>
      left < -1 || top < -1 || right > width + 1 || bottom > height + 1,
  );
  check(
    `${name}: everything is on the screen`,
    !outside.length,
    outside.map(one => one.name).join(', '),
  );
  const small = seen.filter(
    ({ touch, left, right, top, bottom }) => touch && Math.min(right - left, bottom - top) < THUMB,
  );
  check(
    `${name}: a thumb can hit each button`,
    !small.length,
    small.map(one => one.name).join(', '),
  );
  if (opened) {
    return;
  }
  const middle = middleOf(now);
  const share = (middle.bottom - middle.top) / height;
  check(`${name}: the middle is free`, share > FREE, `${Math.round(share * 100)} % of the height`);
  const inside =
    engine.x > middle.left &&
    engine.x < middle.right &&
    engine.y > middle.top &&
    engine.y < middle.bottom;
  check(
    `${name}: the engine is in the free part`,
    inside,
    `${Math.round(engine.x)}, ${Math.round(engine.y)}`,
  );
}

const picture = (page, name) =>
  page.screenshot({ path: join(out, `${name.replaceAll(' ', '-')}.png`) });

async function checkFirstScreen(browser, name) {
  const page = await browser.context.newPage();
  await page.goto(browser.url);
  await page.waitForFunction(() => document.querySelector('#times input:checked'));
  await picture(page, `${name} first screen`);
  const levels = await page.locator('#levels label').allTextContents();
  check(`${name}: Ultra is not offered`, !levels.includes('Ultra'), levels.join(', '));
  const go = await page.locator('.go').boundingBox();
  check(
    `${name}: Drive is on the first screen`,
    go.y >= 0 && go.y + go.height <= page.viewportSize().height + 1,
  );
  await page.close();
}

/** Bumps and gloss are not worth their megabytes on Low. */
function watchPictures(context) {
  const asked = [];
  context.on('request', request => asked.push(request.url()));
  return () => asked.filter(url => /assets\/.*(_nor_|-normal|_rough|-rough|_arm_)/.test(url));
}

async function checkDrive(browser, name, train) {
  const { page, errors } = await startDrive(browser, TRAINS[train]);
  await page.waitForTimeout(800);
  checkLayout(`${name}, ${train}`, await page.evaluate(look));
  await picture(page, `${name} ${train}`);
  await page.tap('#more');
  checkLayout(`${name}, ${train}, More`, await page.evaluate(look), { opened: true });
  await picture(page, `${name} ${train} more`);
  await page.tap('#stats summary');
  await page.waitForTimeout(300);
  await picture(page, `${name} ${train} stats`);
  await page.tap('#stats summary');
  const [x, y] = await page.evaluate(pictureAt);
  await page.touchscreen.tap(x, y);
  check(
    `${name}, ${train}: a touch of the picture puts More away`,
    !(await page.locator('#save').isVisible()),
  );
  await page.evaluate(() => globalThis.trackbed.setView('cab'));
  await advance(page, 1);
  await page.waitForTimeout(500);
  await picture(page, `${name} ${train} cab`);
  check(`${name}, ${train}: no errors`, !errors.length, errors[0]);
  return page;
}

async function checkLoss(page) {
  await page.evaluate(() => {
    globalThis.trackbed.world.level = 'high';
    globalThis.trackbed.world.renderer.forceContextLoss();
  });
  await page.waitForFunction(() => !document.getElementById('again').hidden);
  const text = await page.locator('#loadingText').textContent();
  const next = await page.evaluate(() => localStorage.getItem('trackbed.picture'));
  check(
    'too much for the graphics: it is explained, and the next level is lower',
    /set to medium/.test(text) && next === 'medium',
    text,
  );
}

/** Safari closes a page that takes too much memory and loads it again. Only the mark of the drive is left, and here the test leaves it. */
async function checkThrownAway(browser) {
  const page = await browser.context.newPage();
  await page.goto(browser.url);
  const open = async level => {
    await page.evaluate(level => {
      addEventListener(
        'pagehide',
        () => level && sessionStorage.setItem('trackbed.driving', level),
      );
    }, level);
    await page.reload();
    await page.waitForFunction(() => document.querySelector('#levels input:checked'));
    return {
      told: await page.locator('#lastDrive').isVisible(),
      level: await page.locator('#levels input:checked').getAttribute('value'),
    };
  };
  const thrown = await open('high');
  await picture(page, 'thrown away');
  check(
    'a drive that the browser threw away: it is told, one level lower',
    thrown.told && thrown.level === 'medium',
    thrown.level,
  );
  const usual = await open(null);
  check('after a usual end nothing is told', !usual.told && usual.level === 'medium');
  await page.close();
}

/** Leaving a drive must take the mark away. */
async function checkLeaving(browser) {
  const { page } = await startDrive(browser, TRAINS.diesel);
  const marked = await page.evaluate(() => sessionStorage.getItem('trackbed.driving'));
  await page.tap('#more');
  await page.tap('#leave');
  await page.waitForFunction(() => document.querySelector('#levels input:checked'));
  check(
    'leaving a drive is a usual end',
    marked === 'low' && !(await page.locator('#lastDrive').isVisible()),
    marked,
  );
  await page.close();
}

for (const [name, size] of Object.entries(SIZES)) {
  const browser = await openBrowser({ ...size, scale: 3, touch: true });
  const needless = watchPictures(browser.context);
  try {
    await checkFirstScreen(browser, name);
    if (name === 'small') {
      await checkLeaving(browser);
      await checkThrownAway(browser);
    }
    for (const train of Object.keys(TRAINS)) {
      const page = await checkDrive(browser, name, train);
      if (name === 'small' && train === 'steam') {
        await checkLoss(page);
      }
      await page.close();
    }
    check(`${name}: Low fetches no pictures of bumps and gloss`, !needless().length, needless()[0]);
  } finally {
    await browser.close();
  }
}
console.log(faults ? `${faults} faults` : 'A phone can be driven with.');
process.exitCode = faults ? 1 : 0;
