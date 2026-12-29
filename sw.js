/* Voorrang service worker. Works from any sub-path: every URL is resolved against the scope.
   The next two lines are rewritten by tools/build-sw.mjs; do not edit them by hand. */
const BUILD = 'a6cbb2f436d0064a';
importScripts(`sw-manifest.js?v=${BUILD}`);

const { version: VERSION, files: FILES } = self.__PRECACHE;
const PREFIX = 'voorrang-';
const PRECACHE = `${PREFIX}precache-${VERSION}`;
const RUNTIME = `${PREFIX}runtime-${VERSION}`;
const AUDIO = `${PREFIX}audio-v1`;          // filled by the Audio screen; survives updates
const SCOPE = new URL(self.registration.scope);

const abs = path => new URL(path, SCOPE).href;
const revKey = path => `${abs(path)}?__rev=${FILES[path]}`;

async function digest(buffer) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', buffer));
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
}

/** The body of `url`, or null when it is not the file this build was made from. */
async function download(url, path, cache) {
  const res = await fetch(url, { cache });
  if (res.status !== 200) throw new Error(`precache ${path}: HTTP ${res.status}`);
  const body = await res.arrayBuffer();
  return await digest(body) === FILES[path] ? { res, body } : null;
}

/** Copy an unchanged file from an older precache, otherwise download it and check its hash. */
async function precacheOne(cache, path) {
  const key = revKey(path);
  if (await cache.match(key)) return;
  const old = await caches.match(key);
  if (old) return cache.put(key, old);
  // revalidating reuses what the page has just downloaded; a stale CDN copy gets a second, uncached try
  const got = await download(abs(path), path, 'no-cache') || await download(key, path, 'no-store');
  if (!got) throw new Error(`precache ${path}: content does not match the build (deploy still propagating, or build-sw not run)`);
  const headers = new Headers();
  headers.set('content-type', got.res.headers.get('content-type') || 'application/octet-stream');
  return cache.put(key, new Response(got.body, { status: 200, headers }));
}

// A failed install changes nothing: the running version stays, and the next load tries again.
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    if (VERSION !== BUILD) throw new Error('precache: sw.js and sw-manifest.js come from different builds');
    const cache = await caches.open(PRECACHE);
    const queue = Object.keys(FILES);
    const worker = async () => { while (queue.length) await precacheOne(cache, queue.shift()); };
    await Promise.all(Array.from({ length: 6 }, worker));
    // no skipWaiting here: an update waits until the learner taps "Reload"
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'skipWaiting' || event.data?.type === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keep = new Set([PRECACHE, RUNTIME, AUDIO]);
    // only our own caches: other projects can live on the same github.io origin
    const names = await caches.keys();
    await Promise.all(names.filter(n => n.startsWith(PREFIX) && !keep.has(n)).map(n => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== SCOPE.origin || !url.pathname.startsWith(SCOPE.pathname)) return;
  const path = url.pathname.slice(SCOPE.pathname.length);

  if (/^(tools\/fixtures\/)?assets\/audio\/.+\.mp3$/.test(path)) { event.respondWith(audio(request, url)); return; }
  const file = path === '' ? 'index.html' : path;
  if (Object.hasOwn(FILES, file)) { event.respondWith(precached(file, request)); return; }
  event.respondWith(networkFirst(request, path));
});

async function precached(file, request) {
  const cache = await caches.open(PRECACHE);
  return (await cache.match(revKey(file))) || fetch(request);
}

async function networkFirst(request, path) {
  const cache = await caches.open(RUNTIME);
  const navigation = request.mode === 'navigate';
  try {
    const res = await fetch(request);
    if (res.status === 200) cache.put(request, res.clone()).catch(() => {});
    if (navigation && res.status === 404) return fallbackPage(path);
    return res;
  } catch (e) {
    const hit = await cache.match(request);
    if (hit) return hit;
    if (navigation) return fallbackPage(path);
    throw e;
  }
}

/** index.html uses relative URLs, so a deeper address is redirected to the app root instead. */
async function fallbackPage(path) {
  if (path.includes('/')) return Response.redirect(SCOPE.href, 302);
  return precached('index.html', abs('index.html'));
}

// ---- audio: downloaded episodes, including byte ranges so that seeking works offline ------------

async function audio(request, url) {
  const cache = await caches.open(AUDIO);
  const hit = await cache.match(url.origin + url.pathname);
  if (!hit) return fetch(request);
  // the episode was regenerated since it was downloaded: prefer the new file while online
  const wanted = url.searchParams.get('h');
  if (wanted && hit.headers.get('x-voorrang-hash') !== wanted) {
    try {
      const res = await fetch(request);
      if (res.status === 200 || res.status === 206) return res;
    } catch { /* offline: the old download is better than silence */ }
  }
  const range = request.headers.get('range');
  return range ? partial(hit, range) : hit;
}

async function partial(full, range) {
  const blob = await full.blob();
  const size = blob.size;
  const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  let start = NaN, end = size - 1;
  if (m && m[1]) { start = Number(m[1]); if (m[2]) end = Math.min(Number(m[2]), size - 1); }
  else if (m && m[2]) start = Math.max(0, size - Number(m[2]));
  if (!(start >= 0 && start <= end && start < size)) {
    return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
  }
  return new Response(blob.slice(start, end + 1), {
    status: 206,
    headers: {
      'content-type': full.headers.get('content-type') || 'audio/mpeg',
      'content-range': `bytes ${start}-${end}/${size}`,
      'content-length': String(end - start + 1),
      'accept-ranges': 'bytes',
    },
  });
}
