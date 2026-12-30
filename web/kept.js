// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The files of the site that are kept on this device, so that it works without a connection. The service worker (offline.js) and the page
// (shell/keeping.js) both use them.
//
// files.json, which the build writes, names every file of the site with a print of its bytes and its size: { name: [print, bytes] }.

const SHELF = 'trackbed';
const LIST = 'files.json';
/** A request that the service worker leaves alone, because the one who asks keeps the file, or must know that there is no connection. */
const MARK = 'x-trackbed-keeps';
const PAST_WORKER = { cache: 'no-cache', headers: { [MARK]: 'yes' } };
export const isPastWorker = request => request.headers.has(MARK);

const home = new URL('./', import.meta.url);

/** The page has the address of its folder. Hosts send a browser on from index.html, and a reply that was sent on cannot open a page. */
const addressOf = name =>
  new URL(name === 'index.html' ? '' : name.split('/').map(encodeURIComponent).join('/'), home)
    .href;
/** One address for each file, however the browser wrote it. */
const properAddress = address => {
  const { pathname } = new URL(address);
  return addressOf(decodeURIComponent(pathname.slice(home.pathname.length)) || 'index.html');
};

export const isOurs = address => address.startsWith(home.href);
export const openShelf = () => caches.open(SHELF);
export const keptReply = (shelf, address) => shelf.match(properAddress(address));
export const keepReply = (shelf, address, reply) => shelf.put(properAddress(address), reply);

/** The list of the site as it is now. It fails without a connection. */
async function fetchList() {
  const reply = await fetch(addressOf(LIST), PAST_WORKER);
  if (!reply.ok) {
    throw new Error(`the list of files could not be fetched (${reply.status})`);
  }
  return reply;
}

/** Drops what has changed on the site since it was kept, so that old and new files are never mixed. */
export async function dropChanged(shelf) {
  const reply = await fetchList();
  const now = await reply.clone().json();
  const before = (await (await keptReply(shelf, addressOf(LIST)))?.json()) ?? {};
  const changed = Object.keys(before).filter(name => before[name][0] !== now[name]?.[0]);
  await Promise.all(changed.map(name => shelf.delete(addressOf(name))));
  await keepReply(shelf, addressOf(LIST), reply);
}

/** The larger pictures for strong graphics cards take ten times the space of all the rest. They are kept only as they are used. */
const isForAll = name => !name.startsWith('assets-high/');
/** The page itself, without what a drive needs. */
const isPage = name => !/^(assets|assets-high|content|engine)\//.test(name);

/** What is not kept yet, as [{ address, bytes }]. */
async function missing(shelf, belongs) {
  const list = await (await fetchList()).json();
  const have = new Set((await shelf.keys()).map(({ url }) => url));
  return Object.entries(list)
    .filter(([name]) => belongs(name) && !have.has(addressOf(name)))
    .map(([name, [, bytes]]) => ({ address: addressOf(name), bytes }));
}
export const missingForDriving = shelf => missing(shelf, isForAll);
export const missingForPage = shelf => missing(shelf, isPage);

const AT_ONCE = 6;

/** Fetches and keeps files. `told` is called with the bytes of each one that is done. */
export async function keepAll(shelf, files, told = () => {}) {
  const waiting = [...files];
  const work = async () => {
    for (let file = waiting.shift(); file; file = waiting.shift()) {
      const reply = await fetch(file.address, PAST_WORKER);
      if (!reply.ok) {
        throw new Error(`${file.address} could not be fetched (${reply.status})`);
      }
      await keepReply(shelf, file.address, reply);
      told(file.bytes);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
}
