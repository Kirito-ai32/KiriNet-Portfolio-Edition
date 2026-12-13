import 'fake-indexeddb/auto';
import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { localFetch, resetDemo, worldSnapshot, ids, initializeDemo } from '../portfolio/provider';
import { dmId, seedWorld, type World } from '../portfolio/seed';
import { demoSession } from '../portfolio/session';
import { change, read } from '../portfolio/database';
import { localEvents } from '../portfolio/events';
import { saveBlob, resolveLocalMedia } from '../portfolio/media';

const call = async (path: string, method = 'GET', body?: any, actor = ids.mira) => {
  return localFetch('/api' + path, { method, headers: { Authorization: 'Bearer ' + demoSession.token(actor) }, body: body ? JSON.stringify(body) : undefined });
};
beforeEach(async () => { await resetDemo(); demoSession.bind({ userId: ids.mira, revision: 1 }); });
test('seed is populated and fully synthetic; direct conversations and Updates are visible', async () => {
  const rows = await (await call('/conversations')).json(); assert.ok(rows.length >= 4); assert.ok(rows.some((r: any) => r.id === 'kirinet-updates'));
  assert.ok((await worldSnapshot()).messages.length > 60); assert.ok((await worldSnapshot()).users.every(user => user.id.startsWith('10000000')));
});
test('send, UUID replay, edit, reaction, reply, forward and tombstone survive authoritative reads', async () => {
  const client = crypto.randomUUID(), draft = { conversation_id: dmId, client_id: client, content: 'A locally saved message' };
  const one = await (await call('/messages', 'POST', draft)).json(), replay = await (await call('/messages', 'POST', draft)).json(); assert.equal(one.id, replay.id);
  assert.equal((await worldSnapshot()).messages.filter(row => row.client_id === client).length, 1);
  const edited = await (await call('/messages/' + one.id, 'PATCH', { operation_id: crypto.randomUUID(), expected_content_version: 0, content: 'Edited locally' })).json(); assert.equal(edited.content_version, 1);
  const reaction = await (await call('/messages/' + one.id + '/reaction', 'PUT', { operation_id: crypto.randomUUID(), expected_reaction_version: 0, emoji: '🔥' })).json(); assert.equal(reaction.reactions[0].count, 1);
  const reply = await (await call('/messages', 'POST', { conversation_id: dmId, client_id: crypto.randomUUID(), content: 'A reply', reply_to_id: one.id })).json(); assert.equal(reply.reply_preview.available, true);
  const forwarded = await (await call('/messages/' + one.id + '/forward', 'POST', { conversation_id: 'global', client_id: crypto.randomUUID() })).json(); assert.equal(forwarded.content, 'Edited locally');
  assert.equal((await call('/messages/' + one.id, 'DELETE')).status, 200); assert.equal((await call('/messages/' + one.id + '/details')).status, 404);
  const gone = await (await call('/messages/' + reply.id + '/details')).json(); assert.equal(gone.reply_preview.available, false);
});
test('ordinary account cannot modify another user message or publish to Updates', async () => {
  demoSession.bind({ userId: ids.ren, revision: 2 });
  assert.equal((await call('/messages', 'POST', { conversation_id: 'kirinet-updates', client_id: crypto.randomUUID(), content: 'Not allowed' }, ids.ren)).status, 403);
  const mine = (await worldSnapshot()).messages.find(row => row.sender_id === ids.mira)!;
  assert.equal((await call('/messages/' + mine.id, 'DELETE', undefined, ids.ren)).status, 403);
});
test('account membership, stale sessions, foreign profiles and external endpoints fail closed', async () => {
  assert.equal((await call('/messages/20000000-0000-4000-8000-000000000003')).status, 404);
  assert.equal((await call('/users/' + ids.ren, 'PATCH', { nickname: 'Injected' })).status, 403);
  assert.equal((await call('/users/me', 'GET', undefined, ids.ren)).status, 401);
  assert.equal((await localFetch('https://backend.invalid/api/users', { headers: { Authorization: 'Bearer ' + demoSession.token(ids.mira) } })).status, 400);
});
test('rollback leaves no partial world mutation', async () => {
  const before = (await worldSnapshot()).users.length;
  await assert.rejects(change(seedWorld, world => { world.users.push({ id: 'bad' }); throw new Error('rollback'); }));
  assert.equal((await worldSnapshot()).users.length, before);
});
test('concurrent providers serialize writes without lost messages', async () => {
  await Promise.all(Array.from({ length: 12 }, (_, i) => call('/messages', 'POST', { conversation_id: dmId, client_id: crypto.randomUUID(), content: 'Concurrent ' + i })));
  assert.equal((await worldSnapshot()).messages.filter(m => m.content.startsWith('Concurrent ')).length, 12);
});
test('folders and controls persist with CAS, private account preferences stay separate', async () => {
  const response = await call('/users/me/chat-folders', 'PUT', { expected_version: 0, operation_id: crypto.randomUUID(), folders: [{ id: 'saved', name: 'Saved', conversation_ids: [dmId] }] }); assert.equal(response.status, 200);
  assert.equal((await call('/users/me/chat-folders', 'PUT', { expected_version: 0, operation_id: crypto.randomUUID(), folders: [] })).status, 409);
  await call('/conversations/' + dmId + '/controls', 'PUT', { expected_version: 0, operation_id: crypto.randomUUID(), pinned: true });
  demoSession.bind({ userId: ids.ren, revision: 2 }); const other = await (await call('/conversations/' + dmId, 'GET', undefined, ids.ren)).json(); assert.equal(other.pinned, undefined);
  assert.equal((await read<World>('world', 'active'))!.folders[ids.mira].folders[0].name, 'Saved');
});
test('reset removes messages, files and session preferences without external storage', async () => {
  await call('/messages', 'POST', { conversation_id: dmId, client_id: crypto.randomUUID(), content: 'Remove on reset' }); await resetDemo(); await initializeDemo();
  assert.equal((await worldSnapshot()).messages.some(m => m.content === 'Remove on reset'), false); assert.equal(demoSession.current(), null);
});
test('demo Control Center uses local confirmation, reviews cases and records atomic audit', async () => {
  const start = await (await call('/control-center/capabilities')).json(); assert.equal(start.eligible, true); assert.equal(start.elevation.active, false);
  const grant = await (await call('/control-center/sessions', 'POST', { operation_id: crypto.randomUUID(), password: 'portfolio-confirmation' })).json();
  assert.ok(grant.session_token.startsWith('demo-cc1.'));
  const admin = (path: string, method = 'GET', body?: any) => localFetch('/api/control-center' + path, { method, headers: { Authorization: 'Bearer ' + demoSession.token(ids.mira), 'X-Kiri-Admin-Session': grant.session_token }, body: body ? JSON.stringify(body) : undefined });
  const page = await (await admin('/moderation/cases?status=open')).json(); assert.equal(page.cases.length, 1);
  const id = page.cases[0].id;
  const result = await admin('/moderation/cases/' + id + '/actions', 'POST', { operation_id: crypto.randomUUID(), expected_version: 0, action: 'review', reason: '', confirmed: false });
  assert.equal(result.status, 200); assert.equal((await result.json()).status, 'in_review');
  assert.equal((await worldSnapshot()).audits.filter(row => row.action === 'moderation.review').length, 1);
  const resolved = await admin('/moderation/cases/' + id + '/actions', 'POST', { operation_id: crypto.randomUUID(), expected_version: 1, action: 'resolve', reason: 'Synthetic review completed', confirmed: true });
  assert.equal(resolved.status, 200); assert.equal((await resolved.json()).status, 'resolved');
  demoSession.bind({ userId: ids.ren, revision: 2 }); assert.equal((await call('/control-center/status', 'GET', undefined, ids.ren)).status, 403);
});

test('Updates Studio media edits, CAS and receipts retain the existing publication contract', async () => {
  const grant = await (await call('/control-center/sessions', 'POST', { operation_id: crypto.randomUUID(), password: 'portfolio-confirmation' })).json();
  const admin = (path: string, method: string, body: any) => localFetch('/api/control-center' + path, { method, headers: { Authorization: 'Bearer ' + demoSession.token(ids.mira), 'X-Kiri-Admin-Session': grant.session_token }, body: JSON.stringify(body) });
  const path = '/updates/channels/kirinet-updates/publications';
  const created = await (await admin(path, 'POST', { operation_id: crypto.randomUUID(), content: 'Synthetic media draft', message_type: 'text' })).json();
  const file = crypto.randomUUID(); await saveBlob(file, ids.mira, new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"/>'], { type: 'image/svg+xml' }), 'local.svg', () => true);
  const body = { operation_id: crypto.randomUUID(), expected_content_version: 0, content: 'Updated local image', message_type: 'image', media_url: '/api/media-assets/' + file };
  const changed = await (await admin(path + '/' + created.message_id, 'PATCH', body)).json();
  assert.equal(changed.message.message_type, 'image'); assert.equal(changed.message.media_url, body.media_url); assert.equal(changed.message.content_version, 1);
  assert.deepEqual(await (await admin(path + '/' + created.message_id, 'PATCH', body)).json(), changed);
  assert.equal((await admin(path + '/' + created.message_id, 'PATCH', { ...body, operation_id: crypto.randomUUID() })).status, 409);
  assert.equal((await worldSnapshot()).audits.filter(row => row.action === 'updates.edit').length, 1);
});
test('local upload ownership and execution-time guards prevent cross-account overwrites', async () => {
  const id = crypto.randomUUID(), blob = new Blob(['fictional bytes'], { type: 'text/plain' });
  await saveBlob(id, ids.mira, blob, 'notes.txt', () => true);
  await assert.rejects(saveBlob(id, ids.ren, new Blob(['replacement']), 'other.txt', () => true));
  await assert.rejects(saveBlob(id, ids.mira, new Blob(['replacement']), 'other.txt', () => true));
  assert.equal((await read<any>('blobs', id)).owner, ids.mira);
  assert.equal(await (await read<any>('blobs', id)).blob.text(), 'fictional bytes');
  const denied = crypto.randomUUID(); await assert.rejects(saveBlob(denied, ids.mira, blob, 'cancelled.txt', () => false));
  assert.equal(await read('blobs', denied), undefined);
  assert.equal(resolveLocalMedia('//external.invalid/private.png'), '');
  assert.equal(resolveLocalMedia('/\\external.invalid/private.png'), '');
});

test('conversation removal is atomic, idempotent and cannot resurrect old history', async () => {
  const operation = crypto.randomUUID(), path = '/conversations/' + dmId + '?scope=all&operation_id=' + operation;
  const first = await (await call(path, 'DELETE')).json(), replay = await (await call(path, 'DELETE')).json();
  assert.equal(first.deleted_for_all, true); assert.deepEqual(first, replay);
  const world = await worldSnapshot(); assert.ok(world.messages.filter(row => row.conversation_id === dmId).every(row => row.deleted_at));
  assert.equal((await call('/messages/' + dmId)).status, 404);
  const fresh = await (await call('/conversations', 'POST', { participants: [ids.ren] })).json(); assert.notEqual(fresh.id, dmId);
  assert.equal((await (await call('/messages/' + fresh.id)).json()).length, 0);
});

test('self-only conversation removal preserves the other account and never restores cleared history', async () => {
  await call('/conversations/' + dmId + '?scope=me&operation_id=' + crypto.randomUUID(), 'DELETE');
  assert.equal((await (await call('/messages/' + dmId)).json()).length, 0);
  demoSession.bind({ userId: ids.ren, revision: 2 });
  assert.ok((await (await call('/messages/' + dmId, 'GET', undefined, ids.ren)).json()).length > 0);
  const fresh = await (await call('/messages', 'POST', { conversation_id: dmId, client_id: crypto.randomUUID(), content: 'Only this new message returns' }, ids.ren)).json();
  demoSession.bind({ userId: ids.mira, revision: 3 });
  const history = await (await call('/messages/' + dmId)).json(); assert.deepEqual(history.map((row: any) => row.id), [fresh.id]);
  assert.ok((await (await call('/conversations')).json()).some((row: any) => row.id === dmId));
});

test('UUID recovery respects tombstones while a committed forward remains recoverable after source deletion', async () => {
  const client_id = crypto.randomUUID(), draft = { conversation_id: dmId, client_id, content: 'Must not revive' };
  const source = await (await call('/messages', 'POST', draft)).json();
  const forward = { conversation_id: 'global', client_id: crypto.randomUUID() };
  const destination = await (await call('/messages/' + source.id + '/forward', 'POST', forward)).json();
  await call('/messages/' + source.id, 'DELETE');
  assert.equal((await call('/messages', 'POST', draft)).status, 404);
  const recovery = await (await call('/messages/' + source.id + '/forward', 'POST', forward)).json();
  assert.equal(recovery.id, destination.id);
  assert.equal((await worldSnapshot()).messages.filter(row => row.client_id === client_id).length, 1);
});

after(() => { localEvents.stop(); });
