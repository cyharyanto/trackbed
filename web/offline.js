// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The service worker: a program that the browser puts between the page and the network. With a connection every file comes from the site, so nobody gets an
// old engine with a new page, and a copy is kept. Without a connection the copy is used.

import {
  dropChanged,
  isOurs,
  isPastWorker,
  keepAll,
  keepReply,
  keptReply,
  missingForPage,
  openShelf,
} from './kept.js';

/** A device may have no room left. The drive goes on without a copy. */
const unlessFull = keeping => keeping.catch(error => console.warn('Not kept:', error.message));

async function answer(event) {
  const { request } = event;
  const shelf = await openShelf();
  if (request.mode === 'navigate') {
    await dropChanged(shelf).catch(() => {}); // without a connection there is nothing to compare with
  }
  let reply;
  try {
    reply = await fetch(request);
  } catch (error) {
    const kept = await keptReply(shelf, request.url);
    if (!kept) {
      throw error;
    }
    return kept;
  }
  if (reply.status === 200) {
    event.waitUntil(unlessFull(keepReply(shelf, request.url, reply.clone())));
  }
  return reply;
}

async function begin() {
  const shelf = await openShelf();
  await dropChanged(shelf);
  await keepAll(shelf, await missingForPage(shelf));
  await self.skipWaiting(); // it answers as the one before it, so it need not wait until every page is closed
}

self.addEventListener('install', event => event.waitUntil(begin()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const { url, method } = event.request;
  if (!isOurs(url)) {
    event.respondWith(Response.error()); // nothing on this page may talk to another site
  } else if (method === 'GET' && !isPastWorker(event.request)) {
    event.respondWith(answer(event));
  }
});
