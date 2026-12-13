import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import { publicPath } from '../portfolio/deployment';
import { resolveLocalMedia } from '../portfolio/media';
const require = createRequire(import.meta.url);
const { basePath, restoreScript, fallbackHtml } = require('../../tools/pages-routing.cjs');
const base = '/KiriNet-Portfolio-Edition/';

test('an empty avatar/media reference never becomes the current browser document URL', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'location');
  Object.defineProperty(globalThis, 'location', { configurable: true, value: new URL('https://demo.invalid/settings') });
  try { assert.equal(resolveLocalMedia(''), ''); }
  finally { if (previous) Object.defineProperty(globalThis, 'location', previous); else delete (globalThis as any).location; }
});

test('local resource paths are unchanged and Pages resources receive exactly one prefix', () => {
  assert.equal(publicPath('/demo/image.svg'), '/demo/image.svg');
  assert.throws(() => publicPath('//foreign.invalid/a'));
  const output = execFileSync(process.execPath, ['--import', 'tsx', '-e', "import('./portfolio/deployment.ts').then(m=>console.log(JSON.stringify([m.publicPath('/demo/a.svg'),m.publicPath('/KiriNet-Portfolio-Edition/demo/a.svg'),m.applicationScope])))"], { cwd: process.cwd(), env: { ...process.env, EXPO_BASE_URL: base.slice(0, -1) }, encoding: 'utf8' });
  assert.deepEqual(JSON.parse(output.trim()), [base + 'demo/a.svg', base + 'demo/a.svg', base]);
  assert.throws(() => basePath('/../outside')); assert.equal(basePath(''), '/');
});

test('the real Pages fallback and index bootstrap preserve route, query and fragment', () => {
  const original = 'https://demo.invalid' + base + 'chat/one?caption=a%26b&lang=ru#part';
  let redirected = '', restored = '';
  const script = fallbackHtml(base).match(/<script>([\s\S]*?)<\/script>/)[1];
  vm.runInNewContext(script, { URL, location: { href: original, replace: (value: string) => { redirected = value; } } });
  assert.equal(new URL(redirected).pathname, base);
  vm.runInNewContext(restoreScript(base), { URL, location: { href: redirected }, history: { replaceState: (_state: unknown, _title: string, value: string) => { restored = value; } } });
  assert.equal('https://demo.invalid' + restored, original);
});

test('route restoration never escapes the application scope or creates an external redirect', () => {
  for (const route of ['../outside', '//foreign.invalid/', '\\outside']) {
    let changed = false;
    vm.runInNewContext(restoreScript(base), { URL, location: { href: 'https://demo.invalid' + base + '?__kirinet_route=' + encodeURIComponent(route) }, history: { replaceState: () => { changed = true; } } });
    assert.equal(changed, false);
  }
});

test('the deployed worker cleans only its own cache namespace and ignores other apps', async () => {
  const listeners = new Map<string, any>(), deleted: string[] = [];
  const prefix = `kirinet-portfolio:${base}:`, cache = prefix + 'current';
  const template = readFileSync(new URL('../../tools/service-worker.template.js', import.meta.url), 'utf8')
    .replace('__KIRINET_CACHE__', JSON.stringify(cache)).replace('__KIRINET_FILES__', '[]')
    .replace('__KIRINET_BASE__', JSON.stringify(base)).replace('__KIRINET_PREFIX__', JSON.stringify(prefix));
  vm.runInNewContext(template, { URL, Headers, Response, Number, self: { location: { origin: 'https://demo.invalid' }, clients: { claim: async () => {} }, addEventListener: (name: string, fn: any) => listeners.set(name, fn) }, caches: {
    keys: async () => [prefix + 'old', 'kirinet-portfolio:/another/:old', 'unrelated', cache], delete: async (name: string) => { deleted.push(name); },
  } });
  let pending: Promise<void>; listeners.get('activate')({ waitUntil: (value: Promise<void>) => { pending = value; } }); await pending!;
  assert.deepEqual(deleted, [prefix + 'old']);
  let intercepted = false;
  listeners.get('fetch')({ request: new Request('https://demo.invalid/another/'), respondWith: () => { intercepted = true; } });
  assert.equal(intercepted, false);
});
