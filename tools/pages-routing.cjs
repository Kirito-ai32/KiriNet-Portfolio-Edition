function basePath(value = '') {
  if (value && !/^\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(value)) throw new Error('Invalid portfolio deployment base path');
  return value + '/';
}
function restoreRoute(base) {
  const here = new URL(location.href), route = here.searchParams.get('__kirinet_route');
  if (route === null || ![base, base + 'index.html'].includes(here.pathname) || route.length > 8192 || route.startsWith('/') || route.includes('\\')) return;
  const target = new URL(base + route, here.origin);
  if (target.origin === here.origin && target.pathname.startsWith(base)) history.replaceState(null, '', target.pathname + target.search + target.hash);
}
function redirectRoute(base) {
  const here = new URL(location.href);
  if (!here.pathname.startsWith(base)) return;
  const route = here.pathname.slice(base.length) + here.search + here.hash;
  if (!route || route === 'index.html' || route.startsWith('404.html')) return;
  const target = new URL(base, here.origin); target.searchParams.set('__kirinet_route', route); location.replace(target.href);
}
const inline = (fn, base) => `(${fn.toString()})(${JSON.stringify(base)});`;
exports.basePath = basePath;
exports.restoreScript = base => inline(restoreRoute, base);
exports.fallbackHtml = base => `<!doctype html><html><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>KiriNet Portfolio</title><script>${inline(redirectRoute, base)}</script></head><body>Opening KiriNet Portfolio Edition...</body></html>\n`;
