#!/usr/bin/env node
// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Serves dist/, the folder that `make` builds and Cloudflare Workers serves. It needs only Node.js. It answers as Cloudflare does
// where that could matter: names must match in capital letters too, and a browser asks each time whether a file has changed.
// https://developers.cloudflare.com/workers/static-assets/
//
//   node serve.mjs              serve dist/ at http://localhost:8080
//   node serve.mjs --port 9000
//   node serve.mjs --lan        also reachable from other devices on your network, such as a phone

import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const folder = resolve(dirname(fileURLToPath(import.meta.url)), 'dist');
const port =
  Number(args[args.indexOf('--port') + 1 || args.length]) || Number(process.env.PORT) || 8080;
const root = await realpath(folder).catch(() => folder); // so that names can be compared letter by letter
const lan = args.includes('--lan');

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wav': 'audio/wav',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gltf': 'model/gltf+json',
};

/** The one address of a file. Cloudflare sends a browser there from any other way to write it, such as + in place of %2B. */
const properAddress = path =>
  path
    .split('/')
    .map(part => encodeURIComponent(decodeURIComponent(part)))
    .join('/')
    .replace(/\/index\.html$/, '/');

/** The file that an address names, or null if there is none with exactly this name. */
async function find(address) {
  let file = resolve(join(root, normalize(decodeURIComponent(address))));
  if (file !== root && !file.startsWith(root + sep)) {
    return null;
  }
  let info = await stat(file);
  if (info.isDirectory()) {
    file = join(file, 'index.html');
    info = await stat(file);
  }
  return (await realpath(file)) === file ? { file, info } : null;
}

function send(request, response, { file, info }) {
  const tag = `"${info.size.toString(36)}-${Math.floor(info.mtimeMs).toString(36)}"`;
  const headers = { 'Cache-Control': 'public, max-age=0, must-revalidate', ETag: tag };
  if (request.headers['if-none-match'] === tag) {
    response.writeHead(304, headers).end();
    return;
  }
  response.writeHead(200, {
    ...headers,
    'Content-Type': types[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'Content-Length': info.size,
  });
  if (request.method === 'HEAD') {
    response.end();
    return;
  }
  createReadStream(file)
    .on('error', () => response.destroy())
    .pipe(response);
}

const server = createServer(async (request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405).end();
    return;
  }
  try {
    const { pathname } = new URL(request.url, 'http://localhost');
    const found = await find(pathname);
    if (!found) {
      response.writeHead(404).end();
    } else if (properAddress(pathname) !== pathname) {
      response.writeHead(307, { Location: properAddress(pathname) }).end();
    } else {
      send(request, response, found);
    }
  } catch {
    response.writeHead(404).end(); // no such file, or no address at all
  }
});

server.on('error', error => {
  console.error(
    error.code === 'EADDRINUSE'
      ? `Port ${port} is in use. Try: node serve.mjs --port ${port + 1}`
      : error.message,
  );
  process.exit(1);
});
try {
  await stat(join(folder, 'index.html'));
} catch {
  console.error('dist/ is missing. Build it with: make');
  process.exit(1);
}
server.listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(`Trackbed is at http://localhost:${port}`);
  if (lan) {
    for (const address of Object.values(networkInterfaces()).flat()) {
      if (address.family === 'IPv4' && !address.internal) {
        console.log(`On your network: http://${address.address}:${port}`);
      }
    }
  }
  console.log('Press Ctrl+C to stop.');
});
