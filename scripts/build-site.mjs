#!/usr/bin/env node
// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Puts dist/ together from the page, the engine and the railways that are already built. `make` runs it last.
//
//   node scripts/build-site.mjs
//   node scripts/build-site.mjs --pack   put the default railways in one JSON file, for hosts that refuse unknown file types

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const engine = join(root, 'artifacts', 'browser', 'wwwroot', '_framework');
const content = join(root, 'content');
const packed = process.argv.includes('--pack');

// What Cloudflare Workers serves free of charge: so many files, none larger than this.
// https://developers.cloudflare.com/workers/platform/limits/#static-assets
const MOST_FILES = 20000;
const LARGEST = 25 * 1024 * 1024;

const slashes = path => path.replaceAll('\\', '/');
const filesIn = folder =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => join(entry.parentPath, entry.name));

/** Everything the site consists of: the address of each file, and the file that it comes from or its text. */
function plan() {
  const site = new Map();
  const add = (folder, at = '') => {
    for (const file of filesIn(folder)) {
      site.set(at + slashes(relative(folder, file)), { file });
    }
  };
  add(join(root, 'web'));
  add(engine, 'engine/_framework/');
  if (packed) {
    addPack(site);
  } else {
    add(content, 'content/');
    site.set('content/index.json', { text: JSON.stringify(readIndex()) });
  }
  // As plain text, which every browser shows. Some hosts offer a .md file as a download.
  const credits = [join(root, 'CREDITS.md'), join(content, 'CREDITS.md')];
  site.set('CREDITS.txt', { text: credits.map(file => readFileSync(file, 'utf8')).join('\n') });
  site.set('cover.webp', { file: join(root, 'template', 'cover.webp') });
  site.set('LICENSE.txt', { file: join(root, 'LICENSE') });
  site.set('LICENSE-GPL.txt', { file: join(root, 'src', 'LICENSE') });
  const sets = ['assets', 'assets-high'].filter(name => existsSync(join(root, 'web', name)));
  site.set('asset-sets.json', { text: JSON.stringify(sets) });
  site.set('files.json', { text: JSON.stringify(listOf(site)) });
  return site;
}

/** Every file with a print of its bytes and its size, so that a browser knows what it still has to keep: see web/kept.js. */
function listOf(site) {
  return Object.fromEntries(
    [...site].map(([name, { file, text }]) => {
      const bytes = file ? readFileSync(file) : Buffer.from(text);
      const print = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
      return [name, [print, bytes.length]];
    }),
  );
}

/** A short print of files. It changes with any of their bytes. */
function printOf(folder, names) {
  const hash = createHash('sha256');
  for (const name of [...names].sort()) {
    hash.update(`${name}\n`).update(readFileSync(join(folder, name)));
  }
  return hash.digest('hex').slice(0, 16);
}

/**
 * The index of the content, with a print of the engine and of what the engine reads of each railway. A saved drive bears both, and is refused by any other:
 * see web/shell/saved-drives.js.
 */
function readIndex() {
  const index = JSON.parse(readFileSync(join(content, 'index.json'), 'utf8'));
  const simulated = index.files.filter(name => !/trackbed-[^/]*\.json$/.test(name));
  const usedBy = route =>
    simulated.filter(name => !name.startsWith('ROUTES/') || name.startsWith(`ROUTES/${route}/`));
  return {
    ...index,
    engine: printOf(
      engine,
      filesIn(engine).map(file => slashes(relative(engine, file))),
    ),
    railways: index.railways.map(railway => ({
      ...railway,
      print: printOf(content, usedBy(railway.route)),
    })),
  };
}

function addPack(site) {
  const index = readIndex();
  const files = index.files.map(name => [
    name,
    readFileSync(join(content, name)).toString('base64'),
  ]);
  site.set('content/pack.json', { text: JSON.stringify(Object.fromEntries(files)) });
  site.set('content/index.json', {
    text: JSON.stringify({ ...index, files: [], pack: 'pack.json' }),
  });
}

function isCurrent(target, { file, text }) {
  if (!existsSync(target)) {
    return false;
  }
  if (text !== undefined) {
    return readFileSync(target, 'utf8') === text;
  }
  const [made, from] = [statSync(target), statSync(file)];
  return made.size === from.size && Math.abs(made.mtimeMs - from.mtimeMs) < 2000;
}

/** Copies what has changed and removes what no longer belongs, so that a second build takes a moment. */
function write(site) {
  for (const [name, source] of site) {
    const target = join(dist, name);
    if (isCurrent(target, source)) {
      continue;
    }
    mkdirSync(dirname(target), { recursive: true });
    if (source.text !== undefined) {
      writeFileSync(target, source.text);
    } else {
      copyFileSync(source.file, target);
      const { atime, mtime } = statSync(source.file);
      utimesSync(target, atime, mtime);
    }
  }
  for (const file of filesIn(dist)) {
    if (!site.has(slashes(relative(dist, file)))) {
      rmSync(file);
    }
  }
}

function checkLimits(site) {
  const large = [...site.keys()].filter(name => statSync(join(dist, name)).size > LARGEST);
  if (site.size > MOST_FILES || large.length) {
    console.error(
      `dist/ does not fit the free static hosting it is meant for: ${site.size} files of at most ${MOST_FILES}, and these are over 25 MiB: ${large.join(', ') || 'none'}`,
    );
    process.exit(1);
  }
}

for (const [needed, how] of [
  [engine, 'make engine'],
  [content, 'make content'],
]) {
  if (!existsSync(needed)) {
    console.error(`${slashes(relative(root, needed))} is missing. Build it with: ${how}`);
    process.exit(1);
  }
}
const site = plan();
write(site);
checkLimits(site);
console.log(`Built dist/: ${site.size} files. Try it with: node serve.mjs`);
