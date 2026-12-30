// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Works the levers as a driver does at the page, looks at vehicles from outside, and reads the first screen's usual light.
//
//   node tests/controls.mjs [folder for pictures]

import { join } from 'node:path';
import { openBrowser, startDrive } from './browser.mjs';

const pictures = process.argv[2];
const browser = await openBrowser();
let faults = 0;
const check = (good, text) => {
  console.log(`${good ? 'ok   ' : 'FAULT'} ${text}`);
  faults += good ? 0 : 1;
};
const keep = async (page, name) => {
  if (pictures) {
    await page.waitForTimeout(700);
    await page.screenshot({ path: join(pictures, `${name}.png`) });
  }
};

/** What the lever says, and what the engine has made of it. */
const lever = async page => {
  await page.waitForTimeout(500);
  return page.evaluate(() => ({
    text: document.getElementById('trainBrakeText').textContent,
    engine: Math.round(trackbed.engine.sample().trainBrake),
  }));
};
const press = async (page, key, times = 1) => {
  for (let i = 0; i < times; i++) {
    await page.keyboard.press(key);
  }
};

async function workTheBrake(page) {
  const expect = async (what, text, engine) => {
    const now = await lever(page);
    check(
      now.text === text && now.engine === engine,
      `${what}: the lever says "${now.text}", the engine has ${now.engine}`,
    );
  };
  await page.evaluate(() => trackbed.set('trainBrake', 0));
  await expect('released', 'Off', 0);
  await press(page, "'");
  await expect('one press', '5%', 5);
  // A held key repeats: more downs without an up.
  for (let i = 0; i < 40; i++) {
    await page.keyboard.down("'");
  }
  await page.keyboard.up("'");
  await expect('a held key', 'Service', 100);
  await keep(page, 'lever-service');
  await press(page, "'");
  await expect('one more press', 'Emergency', 110);
  await keep(page, 'lever-emergency');
  // Pressed from full service and then held: the repeats must not weaken what the press has asked for.
  await press(page, ';');
  for (let i = 0; i < 10; i++) {
    await page.keyboard.down("'");
  }
  await page.keyboard.up("'");
  await expect('pressed into an emergency and held', 'Emergency', 110);
  await press(page, ';');
  await expect('one press back', 'Service', 100);
  await press(page, ';');
  await expect('another press back', '95%', 95);
  await press(page, 'Backspace');
  await expect('the emergency key', 'Emergency', 110);
}

/** The power lever of a diesel with notches stays only in those. */
async function workThePower(page) {
  const expect = async (what, text, percent) => {
    await page.waitForTimeout(500);
    const now = await page.evaluate(() => ({
      text: document.getElementById('throttleText').textContent,
      engine: trackbed.engine.sample().throttle,
    }));
    check(
      now.text === text && Math.abs(now.engine - percent) < 0.1,
      `${what}: the lever says "${now.text}", the engine has ${now.engine}`,
    );
  };
  await expect('the start', 'Idle', 0);
  await press(page, 'ArrowUp');
  await expect('one press', 'Notch 1', 12.5);
  await press(page, 'ArrowUp', 3);
  await expect('three more', 'Notch 4', 50);
  await keep(page, 'lever-notch');
  await press(page, 'ArrowDown');
  await expect('one back', 'Notch 3', 37.5);
  await page.evaluate(() => trackbed.set('throttle', 80));
  await expect('dragged between two', 'Notch 6', 75);
  await press(page, 'ArrowUp', 5);
  await expect('to the end', 'Notch 8', 100);
  await page.evaluate(() => trackbed.set('throttle', 0));
  await expect('closed', 'Idle', 0);
}

/** How far from the middle of the picture a vehicle's centre is, as a share of the picture's width. */
async function lookAtVehicles(page) {
  for (const [name, away] of [
    ['usual', 1],
    ['far', 4],
  ]) {
    for (const key of ['Home', 'PageDown', 'End']) {
      await press(page, key);
      await page.waitForTimeout(700);
      const off = await page.evaluate(away => {
        const { world } = trackbed;
        world.cameras.orbit.away = away;
        world.render(trackbed.engine.sample(), 0.01);
        const centre = world.watching.vehicle('chase').group.position.clone();
        return Math.abs(centre.project(world.camera).x) / 2;
      }, away);
      check(
        off < 0.01,
        `${name} distance, ${key}: the vehicle is ${(off * 100).toFixed(1)} % off the middle`,
      );
      await keep(page, `look-${name}-${key}`);
    }
  }
}

try {
  const first = await browser.context.newPage();
  await first.goto(browser.url);
  await first.waitForFunction(() => document.querySelector('#times input:checked'));
  const light = await first.evaluate(() => document.querySelector('#times input:checked').value);
  check(light === 'dawn', `a new player starts in the light of ${light}`);
  await keep(first, 'first-screen');
  await first.close();

  const { page, errors } = await startDrive(browser, {
    route: 'Gilas',
    consist: 'coal-loaded',
    path: 'outbound',
    light: 'dawn',
    level: 'medium',
  });
  await workThePower(page);
  await workTheBrake(page);
  await lookAtVehicles(page);
  check(errors.length === 0, `no errors in the page ${errors.join(' | ')}`);
} finally {
  await browser.close();
}
process.exitCode = faults ? 1 : 0;
