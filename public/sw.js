/*
 * The app's service worker, kept as small as it can be on purpose (docs/adr/0035-phone-access.md).
 *
 * It does one thing: when a page cannot be reached because the phone has no connection, it shows
 * /offline.html, which draws the member's card from what the device saved the last time it was
 * online. It never stores a page, an API answer or anything personal itself — the card snapshot
 * lives in the page's localStorage and is wiped at sign-out.
 */
const CACHE = 'dm-offline-v1';
const OFFLINE_URL = '/offline.html';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add(OFFLINE_URL)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  // Only page loads; scripts, images and the API always go to the network untouched.
  if (request.mode !== 'navigate') return;
  event.respondWith(
    fetch(request).catch(() => caches.open(CACHE).then((cache) => cache.match(OFFLINE_URL))),
  );
});
