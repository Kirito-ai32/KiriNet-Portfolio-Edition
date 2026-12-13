const CACHE = __KIRINET_CACHE__;
const FILES = __KIRINET_FILES__;
const BASE = __KIRINET_BASE__;
const PREFIX = __KIRINET_PREFIX__;
self.addEventListener('install', event => event.waitUntil(
  caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting())
));
self.addEventListener('activate', event => event.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE && (key.startsWith(PREFIX) || BASE === '/' && /^kirinet-portfolio-[a-f\d]{16}$/.test(key))).map(key => caches.delete(key)))).then(() => self.clients.claim())
));
async function cachedResponse(request) {
  const cache = await caches.open(CACHE), saved = await cache.match(request, { ignoreSearch: true });
  if (!saved) return request.mode === 'navigate' ? cache.match(BASE + 'index.html') : fetch(request);
  const range = request.headers.get('Range');
  if (!range) return saved;
  const bytes = await saved.arrayBuffer(), size = bytes.byteLength, match = /^bytes=(\d*)-(\d*)$/.exec(range);
  let start = match?.[1] ? Number(match[1]) : Math.max(0, size - Number(match?.[2]));
  let end = match?.[1] && match[2] ? Number(match[2]) : size - 1;
  if (!match || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  end = Math.min(end, size - 1);
  const headers = new Headers(saved.headers);
  headers.delete('Content-Encoding');
  headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  headers.set('Content-Length', String(end - start + 1));
  headers.set('Accept-Ranges', 'bytes');
  return new Response(bytes.slice(start, end + 1), { status: 206, headers });
}
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (url.origin === self.location.origin && url.pathname.startsWith(BASE) && event.request.method === 'GET') event.respondWith(cachedResponse(event.request));
});
