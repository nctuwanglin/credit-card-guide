// Only cache this deployment's public app shell. Other sites can share the origin.
const scope = self.registration.scope;
const prefix = 'ccg:' + encodeURIComponent(scope) + ':';
const cacheName = prefix + 'v1-shell';
const shell = ['./', './index.html', './favicon.ico', './manifest.webmanifest',
  './icon.svg', './icon-192.png', './icon-512.png'].map(path => new URL(path, scope).href);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName)
    .then(cache => cache.addAll(shell.map(url => new Request(url, {cache:'reload'}))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith(prefix) && k !== cacheName)
      .map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function networkFirst(request, key) {
  let response;
  try {
    response = await fetch(request, {cache:'no-cache'});
  } catch {
    return (await caches.match(key, {cacheName})) || Response.error();
  }
  if (response.ok && response.type === 'basic' && !response.redirected) {
    try {
      const cache = await caches.open(cacheName);
      await cache.put(key, response.clone());
    } catch {
      // Storage quota failures must not prevent online use.
    }
  } else if (response.status >= 500) {
    return (await caches.match(key, {cacheName})) || response;
  }
  return response;
}

self.addEventListener('fetch', event => {
  const {request} = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  url.search = '';
  const index = shell.indexOf(url.href);
  if (index < 0) return;
  event.respondWith(networkFirst(request, index <= 1 ? shell[0] : shell[index]));
});
