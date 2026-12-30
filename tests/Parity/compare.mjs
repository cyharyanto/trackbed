// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Runs the same scripted drives natively and in Chrome, and fails if any reported number differs.
//
//   node tests/Parity/compare.mjs [--record <file>] [--against <file>]
//
// --record keeps the hashes in a file. --against also fails when a hash differs from one kept earlier.

import { execFile, execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { chromium } from 'playwright-core';
import { dotnet } from '../../scripts/dotnet.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const port = 8137;
const seconds = 240;
const together = 5;
const option = name =>
  process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null;
const against = option('--against') && JSON.parse(readFileSync(option('--against'), 'utf8'));
const kept = {};
const chrome =
  process.env.CHROME ??
  [
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  ].find(existsSync);
const cases = JSON.parse(
  readFileSync(join(root, 'content', 'index.json'), 'utf8'),
).railways.flatMap(({ route, trains }) =>
  trains.flatMap(([train]) =>
    ['outbound', 'outbound-loops', 'return'].map(path => ({ route, path, train })),
  ),
);

// Built once, then run directly, so that several drives can run at the same time.
const { command, env } = dotnet(root);
execFileSync(command, ['build', '-c', 'Release', '-v', 'q', '-nologo', 'src/Hosts/CommandLine'], {
  cwd: root,
  env,
  stdio: 'inherit',
});
const native = promisify(execFile);
const program = join(root, 'src/Hosts/CommandLine/bin/Release/net10.0/trackbed.dll');
const server = spawn(process.execPath, ['serve.mjs', '--port', String(port)], { cwd: root });
await new Promise(ready => server.stdout.once('data', ready));
const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });
let failed = 0;

async function compare({ route, path, train }) {
  const { stdout } = await native(
    command,
    [program, 'drive', 'content', route, path, train, String(seconds)],
    { cwd: root, env, maxBuffer: 1e8 },
  );
  const own = stdout.match(/hash (\w+)/)[1];
  const page = await browser.newPage();
  await page.goto(`http://localhost:${port}/CREDITS.txt`); // any page of the site, without the 3D view
  const web = await page.evaluate(
    async ({ route, path, train, seconds }) => {
      const { Engine } = await import('/engine.js');
      const engine = new Engine();
      const content = await (await fetch('/content/index.json')).json();
      const ready = new Promise((resolve, reject) => {
        engine.addEventListener('ready', resolve);
        engine.addEventListener('failed', e => reject(new Error(e.value)));
      });
      engine.start({
        runtime: location.origin + '/engine/_framework/dotnet.js',
        content: { ...content, base: location.origin + '/content/' },
        session: { route, path, consist: train, time: '09:30' },
      });
      await ready;
      return engine.ask('scriptedDrive', { seconds });
    },
    { route, path, train, seconds },
  );
  await page.close();
  const browserHash = web.match(/hash (\w+)/)[1];
  const name = `${route} ${path} ${train}`;
  const before = against?.[name];
  const same = own === browserHash && (!against || before === own);
  kept[name] = own;
  if (!same) {
    failed++;
  }
  console.log(
    `${same ? 'same     ' : 'DIFFERENT'} ${name}: native ${own}, browser ${browserHash}${against ? `, before ${before}` : ''}`,
  );
}

try {
  await Promise.all(
    Array.from({ length: together }, async () => {
      while (cases.length) {
        await compare(cases.shift());
      }
    }),
  );
  if (option('--record')) {
    writeFileSync(
      option('--record'),
      JSON.stringify(Object.fromEntries(Object.entries(kept).sort()), null, 2) + '\n',
    );
  }
} finally {
  await browser.close();
  server.kill();
}
process.exit(failed ? 1 : 0);
