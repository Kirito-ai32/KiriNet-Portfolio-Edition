import { test, expect, Page, chromium } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import { testSite, testBase, testOrigin, testUrl } from '../support/urls';
const live = !new URL(testSite).hostname.match(/^(127\.0\.0\.1|localhost)$/);
const screenshot = (name: string) => path.resolve(__dirname, '../../../qa/screenshots', `pages-${live ? 'live' : 'local'}-${name}.png`);
const chat = 'chat/20000000-0000-4000-8000-000000000001';
const composer = (page: Page) => page.getByRole('textbox', { name: 'Сообщение', exact: true });
const requests = new WeakMap<Page, string[]>();
async function login(page: Page) {
  await page.goto(testSite); await page.getByRole('button', { name: 'Войти как Mira' }).click();
  await expect(page.getByTestId('offline-ready')).toBeVisible();
}
async function openChat(page: Page) { await page.getByText('Ren', { exact: true }).filter({ visible: true }).first().click(); await expect(composer(page)).toBeVisible(); }
async function send(page: Page, text: string) {
  await composer(page).fill(text); await page.getByLabel('Отправить сообщение', { exact: true }).filter({ visible: true }).last().click();
  await expect(page.locator('[data-testid^="message-"]').filter({ has: page.getByText(text, { exact: true }) }).filter({ visible: true }).last().getByRole('button', { name: 'доставлено', exact: true })).toBeVisible();
}
test.beforeEach(async ({ context, page }) => {
  const errors: string[] = []; requests.set(page, errors);
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => { const url = new URL(request.url()); if (/^https?:$/.test(url.protocol) && (url.origin !== testOrigin || !url.pathname.startsWith(testBase) || url.pathname.startsWith(testBase + 'api/'))) errors.push(url.origin + url.pathname); });
  page.on('websocket', socket => errors.push(socket.url()));
  await context.route('**/*', route => new URL(route.request().url()).origin === testOrigin ? route.continue() : route.abort());
});
test.afterEach(async ({ page }) => { expect(requests.get(page)).toEqual([]); });

test('public entry, avatars, scoped worker and all resources load beneath the repository prefix', async ({ page }) => {
  const bad: string[] = []; page.on('response', response => { if (response.status() >= 400) bad.push(response.url()); });
  const response = await page.goto(testSite); expect(response?.status()).toBe(200);
  const metadata = await page.request.get(testUrl('deployment.json')); expect(metadata.status()).toBe(200);
  const deployed = await metadata.json(); expect(deployed.base_path).toBe(testBase);
  const expectedCommit = process.env.EXPECTED_DEPLOY_SHA || process.env.GITHUB_SHA;
  if (expectedCommit) expect(deployed.source_commit).toBe(expectedCommit);
  await expect(page.getByRole('button', { name: 'Войти как Mira' })).toBeVisible();
  await expect.poll(() => page.locator('img').evaluateAll(images => images.length >= 3 && images.every(image => (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
  await page.getByRole('button', { name: 'Войти как Mira' }).click(); await expect(page.getByTestId('offline-ready')).toBeVisible();
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration(location.href))?.scope)).toBe(testSite);
  expect(bad).toEqual([]); await page.screenshot({ path: screenshot('desktop') });
});

test('cold direct links restore the clean route and query; reload works without a server rewrite', async ({ page, browser }) => {
  await login(page);
  // Transfer only actual persisted browser data, never its service-worker registration.
  const cold = await browser.newContext({ storageState: await page.context().storageState({ indexedDB: true }), locale: 'ru-RU', viewport: { width: 1440, height: 960 } });
  await cold.route('**/*', route => new URL(route.request().url()).origin === testOrigin ? route.continue() : route.abort());
  const direct = await cold.newPage();
  const destination = testUrl('settings/language?source=deep%20link&value=a%26b#sample');
  await direct.goto(destination); await expect(direct.getByRole('radio', { name: /Английский/ })).toBeVisible();
  await expect(direct).toHaveURL(destination);
  await expect(direct.getByTestId('offline-ready')).toBeVisible().catch(async error => {
    console.log('Worker diagnostic:', await direct.evaluate(async () => ({ controller: navigator.serviceWorker.controller?.scriptURL, registrations: (await navigator.serviceWorker.getRegistrations()).map(r => ({ scope: r.scope, active: r.active?.state, installing: r.installing?.state })), caches: await caches.keys() })));
    throw error;
  });
  await direct.goto(testUrl(chat)); await expect(composer(direct)).toBeVisible(); await direct.reload(); await expect(composer(direct)).toBeVisible();
  expect(new URL(direct.url()).pathname).toBe(testBase + chat); await cold.close();
});

test('IndexedDB, uploaded images, music/video and Range remain functional after reload and complete network loss', async ({ page, context }) => {
  await login(page); await openChat(page); await send(page, 'Pages persistence verification');
  await page.getByLabel('Вложения', { exact: true }).click(); await page.getByText('Фото', { exact: true }).click();
  const choose = page.waitForEvent('filechooser'); await page.getByText('Выбрать вложение', { exact: true }).click();
  await (await choose).setFiles(path.resolve(__dirname, '../../assets/images/kirinet-icon.png'));
  await page.getByRole('textbox', { name: 'Подпись', exact: true }).fill('Pages image stored in IndexedDB'); await page.getByLabel('Отправить', { exact: true }).click();
  const imageRow = () => page.locator('[data-testid^="message-"]').filter({ has: page.getByText('Pages image stored in IndexedDB', { exact: true }) }).filter({ visible: true }).last();
  await expect(imageRow().getByRole('button', { name: 'доставлено', exact: true })).toBeVisible();
  await expect.poll(() => imageRow().locator('img[src^="blob:"]').evaluateAll(images => images.some(image => (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
  await page.reload(); await expect(composer(page)).toBeVisible();
  await expect(page.getByText('Pages persistence verification', { exact: true }).filter({ visible: true }).last()).toBeVisible();
  const audio = page.getByTestId('audio-30000000-0000-4000-8000-000000000023'); await audio.scrollIntoViewIfNeeded();
  await audio.getByRole('button', { name: 'Воспроизвести', exact: true }).click(); await expect(audio.getByText(/^0:0[1-9] \/ 0:12$/)).toBeVisible();
  const video = page.getByTestId('message-30000000-0000-4000-8000-000000000026'); await video.scrollIntoViewIfNeeded();
  await video.getByRole('button', { name: 'Воспроизвести', exact: true }).click();
  await expect.poll(() => page.locator('video').evaluateAll(rows => rows.some(row => (row as HTMLVideoElement).currentTime > 0))).toBe(true);
  await context.setOffline(true); await page.reload(); await expect(composer(page)).toBeVisible();
  await expect(page.getByTestId('offline-ready')).toBeVisible();
  await expect.poll(() => imageRow().locator('img[src^="blob:"]').evaluateAll(images => images.some(image => (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
  await send(page, 'Pages message written fully offline'); await page.reload();
  await expect(page.getByText('Pages message written fully offline', { exact: true }).filter({ visible: true }).last()).toBeVisible();
  const range = await page.evaluate(async (base) => { const response = await fetch(base + 'demo/motion-sketch.mp4', { headers: { Range: 'bytes=0-15' } }); return { status: response.status, bytes: (await response.arrayBuffer()).byteLength }; }, testBase);
  expect(range).toEqual({ status: 206, bytes: 16 });
  await page.setViewportSize({ width: 390, height: 844 }); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: screenshot('mobile-offline') });
});

test('the deployed origin survives a complete browser restart while offline', async () => {
  const parent = path.resolve(__dirname, '../../../qa/.pages-profiles'); fs.mkdirSync(parent, { recursive: true });
  const profile = fs.mkdtempSync(path.join(parent, 'restart-'));
  const options = { headless: true, channel: process.platform === 'win32' ? 'chrome' : undefined, locale: 'ru-RU' };
  let context = await chromium.launchPersistentContext(profile, options);
  try {
    let page = await context.newPage(); await login(page); await openChat(page); await send(page, 'Pages survives an offline browser restart');
    await context.close(); context = await chromium.launchPersistentContext(profile, options); await context.setOffline(true);
    page = await context.newPage(); await page.goto(testUrl(chat)); await expect(composer(page)).toBeVisible();
    await expect(page.getByText('Pages survives an offline browser restart', { exact: true }).filter({ visible: true }).last()).toBeVisible();
    await expect(page.getByTestId('offline-ready')).toBeVisible();
  } finally { await context.close(); }
});
