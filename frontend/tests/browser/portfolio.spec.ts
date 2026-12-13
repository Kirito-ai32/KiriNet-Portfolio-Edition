import { test, expect, Page, chromium } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import { testSite, testOrigin, testBase, testUrl } from '../support/urls';
const chat = '/chat/20000000-0000-4000-8000-000000000001';
const screenshot = (name: string) => path.resolve(__dirname, '../../../qa/screenshots', name);
const composer = (page: Page) => page.getByRole('textbox', { name: 'Сообщение', exact: true });
const unexpectedRequests = new WeakMap<Page, string[]>();
async function login(page: Page, user = 'Mira') {
  await page.goto('./'); await page.getByRole('button', { name: `Войти как ${user}` }).click(); await page.waitForURL('**/chats');
  await expect(page.getByTestId('offline-ready')).toBeVisible();
}
async function openChat(page: Page) { await page.getByText('Ren', { exact: true }).filter({ visible: true }).first().click(); await expect(composer(page)).toBeVisible(); }
async function send(page: Page, text: string) {
  await composer(page).fill(text); await page.getByLabel('Отправить сообщение', { exact: true }).filter({ visible: true }).last().click();
  const row = page.locator('[data-testid^="message-"]').filter({ has: page.getByText(text, { exact: true }) }).filter({ visible: true }).last();
  // Wait for the actual Local Data Provider ACK, not the optimistic composer row.
  await expect(row.getByRole('button', { name: 'доставлено', exact: true })).toBeVisible();
}
async function menu(page: Page, text: string) {
  await expect(page.getByText('Ответить', { exact: true })).toHaveCount(0);
  const bubble = page.getByText(text, { exact: true }).filter({ visible: true }).last();
  await bubble.click({ delay: 750 });
  await expect(page.getByText('Ответить', { exact: true })).toBeVisible();
}
test.beforeEach(async ({ context, page }) => {
  const unexpected: string[] = []; unexpectedRequests.set(page, unexpected);
  page.on('request', request => { const url = new URL(request.url()); if (/^https?:$/.test(url.protocol) && (url.origin !== testOrigin || !url.pathname.startsWith(testBase) || url.pathname.startsWith(testBase + 'api/'))) unexpected.push(url.origin + url.pathname); });
  page.on('websocket', socket => unexpected.push(socket.url()));
  await context.route('**/*', route => new URL(route.request().url()).origin === testOrigin ? route.continue() : route.abort());
});
test.afterEach(async ({ page }) => { expect(unexpectedRequests.get(page)).toEqual([]); });
test('real chat: send, edit, reply, reaction, pin, delete and persisted tombstone', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await login(page); await openChat(page); await send(page, 'Portfolio message A');
  await menu(page, 'Portfolio message A'); await page.getByText('Изменить', { exact: true }).click();
  await expect(composer(page)).toHaveValue('Portfolio message A');
  await composer(page).fill('Portfolio message edited'); await page.getByLabel('Сохранить правку', { exact: true }).click();
  await expect(page.getByText('Portfolio message edited', { exact: true }).filter({ visible: true }).last()).toBeVisible();
  await menu(page, 'Portfolio message edited'); await page.getByText('Ответить', { exact: true }).click(); await send(page, 'Portfolio reply');
  await menu(page, 'Portfolio message edited'); await page.getByRole('button', { name: /🔥/ }).click();
  await expect(page.getByRole('button', { name: '🔥: 1, ваша реакция, нажмите для удаления', exact: true })).toBeVisible();
  await menu(page, 'Portfolio message edited'); await page.getByText('Закрепить', { exact: true }).click();
  await page.reload(); await expect(composer(page)).toBeVisible(); await expect(page.getByText('Portfolio reply', { exact: true }).last()).toBeVisible();
  await menu(page, 'Portfolio reply'); await page.getByText('Удалить', { exact: true }).click();
  // The original deletion dialog keeps explicit ownership/scope confirmation.
  await page.getByRole('button', { name: 'Удалить у всех', exact: true }).click();
  await expect(page.getByText('Portfolio reply', { exact: true })).toHaveCount(0);
  await page.screenshot({ path: screenshot('desktop-message-actions.png') });
  await page.reload(); await expect(composer(page)).toBeVisible(); expect(errors).toEqual([]);
});
test('desktop, mobile, languages and account isolation use the same original screens', async ({ page }) => {
  await login(page); await page.screenshot({ path: screenshot('desktop-chats.png') });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.setViewportSize({ width: 390, height: 844 }); await openChat(page); await page.screenshot({ path: screenshot('mobile-chat.png') });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.goto('settings'); await page.getByText('Сменить демо-аккаунт', { exact: true }).click();
  await page.getByRole('button', { name: 'Войти как Ren' }).click(); await page.waitForURL('**/chats');
  await expect(page.getByText('Sora', { exact: true })).toHaveCount(0);
  await page.goto('settings'); await expect(page.getByRole('button', { name: /Control Center/ })).toHaveCount(0);
  await page.getByText('Язык', { exact: true }).click(); await page.getByRole('radio', { name: /Английский/ }).click();
  await page.reload(); await expect(page.getByText('Language', { exact: true }).first()).toBeVisible();
});
test('Kiri Island reuses audio engine; playback and persistence work with all network offline', async ({ page, context }) => {
  await login(page); await openChat(page);
  const player = page.getByTestId('audio-30000000-0000-4000-8000-000000000023');
  await player.scrollIntoViewIfNeeded(); await player.getByRole('button', { name: 'Воспроизвести', exact: true }).click();
  await expect(player.getByText(/^0:0[1-9] \/ 0:12$/)).toBeVisible();
  // The original Island intentionally replaces the inline player only outside its source chat.
  await page.getByRole('button', { name: 'Чаты', exact: true }).click();
  await expect(page.getByTestId('kiri-island')).toBeVisible();
  await page.screenshot({ path: screenshot('desktop-island.png') });
  await openChat(page);
  await send(page, 'Saved before offline restart'); await context.setOffline(true); await page.reload();
  await expect(composer(page)).toBeVisible(); await expect(page.getByText('Saved before offline restart', { exact: true }).last()).toBeVisible();
  await send(page, 'Sent fully offline'); await page.reload(); await expect(page.getByText('Sent fully offline', { exact: true }).last()).toBeVisible();
});

test('Kiri Island local swipe, expanded player and queue operate in the browser', async ({ page }) => {
  await login(page); await openChat(page);
  const inline = page.getByTestId('audio-30000000-0000-4000-8000-000000000023');
  await inline.scrollIntoViewIfNeeded(); await inline.getByRole('button', { name: 'Воспроизвести', exact: true }).click();
  await expect(inline.getByText(/^0:0[1-9] \/ 0:12$/)).toBeVisible();
  await page.getByRole('button', { name: 'Чаты', exact: true }).click();
  const handle = page.getByRole('button', { name: 'Раскрыть плеер: Glass Signals', exact: true });
  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x + 8, box.y + box.height / 2); await page.mouse.down(); await page.mouse.move(box.x + 86, box.y + box.height / 2, { steps: 10 }); await page.mouse.up();
  await page.getByRole('button', { name: 'Раскрыть плеер: Afterlight', exact: true }).click();
  await page.getByRole('button', { name: 'Открыть полный плеер', exact: true }).click();
  await page.getByRole('button', { name: 'Очередь', exact: true }).click();
  await expect(page.getByText('Glass Signals', { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Afterlight', { exact: true }).filter({ visible: true }).last()).toBeVisible();
  await page.screenshot({ path: screenshot('desktop-player-queue.png') });
});

test('offline precache supplies valid byte ranges for local media', async ({ page, context }) => {
  await login(page); await context.setOffline(true);
  const result = await page.evaluate(async (base) => {
    const range = await fetch(base + 'demo/motion-sketch.mp4', { headers: { Range: 'bytes=0-15' } });
    const invalid = await fetch(base + 'demo/motion-sketch.mp4', { headers: { Range: 'bytes=999999999-' } });
    return { status: range.status, bytes: (await range.arrayBuffer()).byteLength, contentRange: range.headers.get('Content-Range'), invalid: invalid.status };
  }, testBase);
  expect(result).toEqual({ status: 206, bytes: 16, contentRange: 'bytes 0-15/80555', invalid: 416 });
});
test('Control Center local confirmation opens real existing modules and audit', async ({ page }) => {
  await login(page); await page.goto('settings'); await page.getByRole('button', { name: /Control Center/ }).click();
  await page.getByRole('button', { name: 'Открыть демо-панель' }).click();
  await expect(page.getByText('Локальный workspace', { exact: true })).toBeVisible();
  await expect.poll(() => page.getByText('Локальный workspace', { exact: true }).evaluate(el => { let opacity = 1; for (let p: Element | null = el; p; p = p.parentElement) opacity *= Number(getComputedStyle(p).opacity); return opacity; })).toBe(1);
  await page.screenshot({ path: screenshot('desktop-control-center.png') });
  await page.getByRole('button', { name: 'Updates Studio', exact: true }).click();
  await page.getByRole('button', { name: 'Новая публикация', exact: true }).click();
  await page.getByRole('textbox', { name: 'Объявление или список изменений' }).fill('Portfolio release note, saved locally');
  await page.getByRole('button', { name: 'Предпросмотр', exact: true }).click();
  await page.getByRole('button', { name: 'Опубликовать', exact: true }).click();
  await expect(page.getByText('Portfolio release note, saved locally', { exact: true }).last()).toBeVisible();
  await page.screenshot({ path: screenshot('desktop-updates-studio.png') });
  await page.getByRole('button', { name: 'Назад', exact: true }).click();
  await page.getByRole('button', { name: 'Назад', exact: true }).click();
  await page.getByRole('button', { name: 'Разделы управления', exact: true }).click();
  await page.getByRole('button', { name: 'Журнал аудита', exact: true }).click();
  await expect(page.getByText('Неподдерживаемый ответ сервера', { exact: false })).toHaveCount(0);
  await page.screenshot({ path: screenshot('desktop-audit.png') });
});

test('Control Center users, real case workflow and own security use local provider contracts', async ({ page }) => {
  await login(page); await page.goto('control-center'); await page.getByRole('button', { name: 'Открыть демо-панель' }).click();
  await page.getByRole('button', { name: 'Пользователи', exact: true }).click();
  await page.getByRole('textbox', { name: 'Поиск аккаунтов', exact: true }).fill('Sora');
  await page.getByRole('button', { name: 'Поиск аккаунтов', exact: true }).click();
  await page.getByRole('button', { name: 'Sora', exact: true }).click();
  await expect(page.getByText('10000000-0000-4000-8000-000000000004', { exact: true })).toBeVisible();
  await page.screenshot({ path: screenshot('desktop-users.png') });
  await page.getByRole('button', { name: 'К пользователям', exact: true }).click(); await page.getByRole('button', { name: 'Обзор', exact: true }).click();
  await page.getByRole('button', { name: 'Центр модерации', exact: true }).click();
  await page.getByRole('button', { name: /Открыть дело/ }).click();
  await page.getByRole('button', { name: 'Взять в рассмотрение', exact: true }).click();
  await page.getByRole('button', { name: 'Подтвердить действие', exact: true }).click();
  await expect(page.getByText('Состояние дела сохранено локально.', { exact: true })).toBeVisible();
  await page.screenshot({ path: screenshot('desktop-moderation.png') });
  await page.getByRole('button', { name: 'К очереди жалоб', exact: true }).click(); await page.getByRole('button', { name: 'Обзор', exact: true }).click();
  await page.getByRole('button', { name: 'Безопасность', exact: true }).click();
  await expect(page.getByText('Неподдерживаемый ответ сервера', { exact: false })).toHaveCount(0);
  await expect(page.getByText('Владелец', { exact: true })).toBeVisible(); await page.screenshot({ path: screenshot('desktop-security.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.screenshot({ path: screenshot('mobile-admin.png') });
});

test('browser microphone recording produces a persisted playable voice Blob using a synthetic device', async ({ page }) => {
  await login(page); await openChat(page); await page.getByLabel('Записать голосовое сообщение', { exact: true }).click();
  await expect(page.getByLabel('Отправить голосовое сообщение', { exact: true })).toBeVisible();
  await page.waitForTimeout(2200); // Real elapsed recording duration; not a mocked upload or playback clock.
  await page.getByLabel('Отправить голосовое сообщение', { exact: true }).click();
  await expect(page.getByText('Голосовое сообщение', { exact: true }).filter({ visible: true }).last()).toBeVisible();
  await page.reload(); await expect(composer(page)).toBeVisible();
  const voices = page.locator('[data-testid^="audio-"]'); await expect(voices).toHaveCount(4);
  await voices.first().getByRole('button', { name: 'Воспроизвести', exact: true }).click();
  await expect(voices.first().getByText(/^0:0[1-9] \/ 0:0[1-9]$/)).toBeVisible();
  await page.screenshot({ path: screenshot('desktop-recorded-voice.png') });
});
test('folder edits and sticker favorites persist through reload', async ({ page }) => {
  await login(page); await page.getByRole('button', { name: 'Управление папками чатов' }).click();
  await page.getByRole('button', { name: 'Создать папку', exact: true }).click();
  await page.getByRole('textbox', { name: 'Название папки' }).fill('Offline Lab');
  await page.getByRole('checkbox', { name: 'Ren', exact: true }).click();
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Offline Lab', exact: true })).toBeVisible();
  await page.reload(); await expect(page.getByRole('button', { name: 'Offline Lab', exact: true })).toBeVisible();
  await page.goto('chats'); await openChat(page); await page.getByRole('button', { name: 'Стикеры', exact: true }).click();
  await page.getByRole('button', { name: 'Kiri Pulse', exact: true }).click(); await page.getByRole('button', { name: 'spark', exact: true }).click();
  await page.getByRole('button', { name: /В избранное/ }).click();
  await page.getByRole('button', { name: 'Отправить стикер', exact: true }).click();
  await page.screenshot({ path: screenshot('desktop-stickers.png') });
  await page.reload(); await expect(composer(page)).toBeVisible();
  await expect(page.getByRole('img', { name: 'Стикеры', exact: true }).filter({ visible: true })).toBeVisible();
  await expect.poll(() => page.getByRole('img', { name: 'Стикеры', exact: true }).evaluate(el => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
});
test('image uploads use IndexedDB Blobs and a local video actually plays', async ({ page }) => {
  await login(page); await openChat(page);
  const video = page.getByTestId('message-30000000-0000-4000-8000-000000000026').first();
  await video.scrollIntoViewIfNeeded(); await video.getByRole('button', { name: 'Воспроизвести', exact: true }).click();
  await expect.poll(() => page.locator('video').evaluateAll(rows => rows.some(video => (video as HTMLVideoElement).currentTime > 0))).toBeTruthy();
  await page.getByLabel('Вложения', { exact: true }).click(); await page.getByText('Фото', { exact: true }).click();
  const chooser = page.waitForEvent('filechooser'); await page.getByText('Выбрать вложение', { exact: true }).click();
  await (await chooser).setFiles(path.resolve(__dirname, '../../assets/images/kirinet-icon.png'));
  await page.getByRole('textbox', { name: 'Подпись', exact: true }).fill('Portfolio IndexedDB attachment');
  await page.getByLabel('Отправить', { exact: true }).click();
  const row = () => page.locator('[data-testid^="message-"]').filter({ has: page.getByText('Portfolio IndexedDB attachment', { exact: true }) }).filter({ visible: true }).last();
  await expect(row().getByRole('button', { name: 'доставлено', exact: true })).toBeVisible();
  await expect(row().locator('img[src^="blob:"]')).toBeVisible();
  await page.reload(); await expect(row().locator('img[src^="blob:"]')).toBeVisible();
});

test('video, music and document attachments commit and a real browser download contains the original bytes', async ({ page }) => {
  await login(page); await openChat(page);
  for (const [label, file, caption] of [
    ['Музыка', 'glass-signals.wav', 'Locally attached music'],
    ['Видео', 'motion-sketch.mp4', 'Locally attached video'],
    ['Файл', 'portfolio-notes.txt', 'Locally attached document'],
  ]) {
    await page.getByLabel('Вложения', { exact: true }).click(); await page.getByText(label, { exact: true }).click();
    const chooser = page.waitForEvent('filechooser'); await page.getByText('Выбрать вложение', { exact: true }).click();
    await (await chooser).setFiles(path.resolve(__dirname, '../../public/demo', file));
    await page.getByRole('textbox', { name: 'Подпись', exact: true }).fill(caption);
    await page.getByRole('button', { name: 'Отправить', exact: true }).click();
    const row = page.locator('[data-testid^="message-"]').filter({ has: page.getByText(caption, { exact: true }) }).filter({ visible: true }).last();
    await expect(row.getByRole('button', { name: 'доставлено', exact: true })).toBeVisible();
  }
  await page.reload(); await expect(page.getByText('Locally attached document', { exact: true }).filter({ visible: true }).last()).toBeVisible();
  await menu(page, 'Locally attached document');
  const download = page.waitForEvent('download'); await page.getByRole('button', { name: 'Сохранить медиа', exact: true }).click();
  const result = await download; expect(result.suggestedFilename()).toBe('portfolio-notes.txt');
  expect(fs.readFileSync((await result.path())!, 'utf8')).toBe(fs.readFileSync(path.resolve(__dirname, '../../public/demo/portfolio-notes.txt'), 'utf8'));
});

test('forward UI, global chat search and read-only Updates use the existing screens', async ({ page }) => {
  await login(page); await openChat(page); await send(page, 'Forwarded from the original message menu');
  await menu(page, 'Forwarded from the original message menu'); await page.getByText('Переслать', { exact: true }).click();
  await page.getByLabel('Переслать: Общий чат', { exact: true }).click(); await page.waitForURL('**/chat/global*');
  await expect(page.getByText('Forwarded from the original message menu', { exact: true }).filter({ visible: true }).last()).toBeVisible();
  await send(page, 'A local global conversation message');
  await page.goto('chat-search/global'); await page.getByRole('textbox', { name: 'Поиск в чате', exact: true }).fill('local global conversation');
  await expect(page.getByText('A local global conversation message', { exact: true }).filter({ visible: true }).last()).toBeVisible();
  await page.goto('settings'); await page.getByText('Сменить демо-аккаунт', { exact: true }).click();
  await page.getByRole('button', { name: 'Войти как Ren' }).click(); await page.waitForURL('**/chats');
  await page.goto('chat/kirinet-updates'); await expect(page.getByText(/Offline by design/).filter({ visible: true }).last()).toBeVisible();
  await expect(composer(page)).toHaveCount(0);
  await page.screenshot({ path: screenshot('desktop-updates-reader.png') });
});

test('existing swipe gestures pin/archive chats and reply without replacing original handlers', async ({ page }) => {
  await login(page);
  const row = page.getByTestId('chat-swipe-20000000-0000-4000-8000-000000000001').first();
  const swipe = async (dx: number) => {
    const box = (await row.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down(); await page.mouse.move(box.x + box.width / 2 + dx, box.y + box.height / 2, { steps: 14 }); await page.mouse.up();
  };
  const controls = () => page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const req = indexedDB.open('kirinet-portfolio-v1'); req.onsuccess = () => resolve(req.result); });
    return await new Promise<any>(resolve => { const req = db.transaction('world').objectStore('world').get('active'); req.onsuccess = () => { db.close(); resolve(req.result.controls['10000000-0000-4000-8000-000000000001:20000000-0000-4000-8000-000000000001']); }; });
  });
  await swipe(110); await expect.poll(async () => (await controls())?.pinned).toBe(true);
  await swipe(-110); await expect.poll(async () => (await controls())?.archived).toBe(true);
  await page.getByRole('button', { name: 'Архив', exact: true }).click(); await openChat(page);
  await send(page, 'Swipe reply target');
  const message = page.getByText('Swipe reply target', { exact: true }).filter({ visible: true }).last(), box = (await message.boundingBox())!;
  await page.mouse.move(box.x + 8, box.y + 8); await page.mouse.down(); await page.mouse.move(box.x + 100, box.y + 8, { steps: 14 }); await page.mouse.up();
  await expect(page.getByLabel('Отменить ответ', { exact: true })).toBeVisible();
});

test('profile autosave and reset operate on persistent fictional data', async ({ page }) => {
  await login(page); await page.goto('settings/account');
  await page.getByRole('textbox', { name: 'Статус', exact: true }).fill('A local portfolio profile');
  await page.getByRole('textbox', { name: 'Статус', exact: true }).blur();
  await expect(page.getByText('Сохранено', { exact: true })).toBeVisible();
  await page.reload(); await expect(page.getByRole('textbox', { name: 'Статус', exact: true })).toHaveValue('A local portfolio profile');
  await page.goto('settings'); await page.getByText('Сбросить демонстрационные данные', { exact: true }).click();
  await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Войти как Mira' })).toBeVisible();
  await page.getByRole('button', { name: 'Войти как Mira' }).click(); await page.waitForURL('**/chats');
  await page.goto('settings/account'); await expect(page.getByRole('textbox', { name: 'Статус', exact: true })).not.toHaveValue('A local portfolio profile');
});

test('a closed browser profile reopens the demo fully offline with its saved messages', async () => {
  const root = path.resolve(__dirname, '../../../qa/.profiles'); fs.mkdirSync(root, { recursive: true });
  const profile = fs.mkdtempSync(path.join(root, 'restart-'));
  const options = { headless: true, channel: process.platform === 'win32' ? 'chrome' : undefined, locale: 'ru-RU', viewport: { width: 1365, height: 900 } };
  let context = await chromium.launchPersistentContext(profile, options);
  try {
    let page = await context.newPage(); await page.goto(testSite);
    await page.getByRole('button', { name: 'Войти как Mira' }).click(); await expect(page.getByTestId('offline-ready')).toBeVisible();
    await openChat(page); await send(page, 'Survives a browser restart');
    await context.close(); context = await chromium.launchPersistentContext(profile, options); await context.setOffline(true);
    page = await context.newPage(); await page.goto(testUrl(chat));
    await expect(composer(page)).toBeVisible(); await expect(page.getByText('Survives a browser restart', { exact: true }).filter({ visible: true }).last()).toBeVisible();
    await send(page, 'Created after offline browser restart'); await page.reload();
    await expect(page.getByText('Created after offline browser restart', { exact: true }).filter({ visible: true }).last()).toBeVisible();
    await page.screenshot({ path: screenshot('desktop-offline-restart.png') });
  } finally { await context.close(); }
});
