import { change, read, resetDatabase } from './database';
import { seedWorld, World, defaultSettings, ids } from './seed';
import { demoSession } from './session';
import { hydrateBlobs, releaseBlobs, saveBlob, measuredMetadata } from './media';
import { localEvents, DemoEvent } from './events';
import { adminRequest, recordAudit } from './administration';

export class LocalDataError extends Error { constructor(public status: number, message: string) { super(message); } }
export const uuid = () => crypto.randomUUID();
let initialized: Promise<void> | undefined;
export async function initializeDemo() {
  return initialized ||= (async () => {
    await change(seedWorld, () => undefined); await hydrateBlobs(); localEvents.start();
  })().catch(error => { initialized = undefined; throw error; });
}
export async function worldSnapshot(): Promise<World> { await initializeDemo(); return (await read<World>('world', 'active'))!; }
export async function resetDemo() { demoSession.bind(null); await resetDatabase(); releaseBlobs(); initialized = undefined; await initializeDemo(); localEvents.emit({ type: 'demo_reset', data: {} }); }
export function requireConversation(world: World, id: string, actor: string) {
  const row = world.conversations.find(row => row.id === id && !row.retired_at && row.participants.includes(actor));
  if (!row) throw new LocalDataError(404, 'Conversation not available in this demo account'); return row;
}
export function viewMessage(world: World, row: any, actor: string) {
  const votes = world.reactions[row.id] || {}, counts = new Map<string, number>();
  for (const vote of Object.values<any>(votes)) if (vote.emoji) counts.set(vote.emoji, (counts.get(vote.emoji) || 0) + 1);
  const source = world.messages.find(message => message.id === row.reply_to_id && !message.deleted_at);
  const { deleted_at, ...result } = row;
  if (deleted_at) throw new LocalDataError(404, 'Message was deleted');
  return { ...result, own_reaction: votes[actor] || { emoji: null, version: 0 }, reactions: [...counts].map(([emoji, count]) => ({ emoji, count, mine: votes[actor]?.emoji === emoji })),
    reply_preview: row.reply_to_id ? source ? { sender_nickname: source.sender_nickname, content: source.content.slice(0, 160), message_type: source.message_type, available: true }
      : { sender_nickname: '', content: '', message_type: 'text', available: false } : null };
}
export function conversationView(world: World, row: any, actor: string) {
  const control = world.controls[actor + ':' + row.id] || {}, hidden = world.hidden[actor + ':' + row.id] || [];
  const messages = world.messages.filter(m => m.conversation_id === row.id && !m.deleted_at && !hidden.includes(m.id));
  const last = messages.at(-1), pins = (row.pinned_message_ids || []).flatMap((id: string) => {
    const message = messages.find(m => m.id === id); return message ? [viewMessage(world, message, actor)] : [];
  });
  const user = world.users.find(user => user.id === actor), official = row.id === 'kirinet-updates';
  return { ...row, ...control, other_user: world.users.find(user => user.id !== actor && row.participants.includes(user.id)),
    last_message_obj: last ? viewMessage(world, last, actor) : null, last_message: last?.content || '', last_message_time: last?.timestamp || null,
    unread_count: control.marked_unread ? 1 : messages.filter(m => m.sender_id !== actor && !m.read_by.includes(actor)).length,
    pinned_message_ids: row.pinned_message_ids || [], pinned_message_id: pins[0]?.id || null, pinned_messages: pins,
    control_version: control.control_version || 0, publication_pins_version: row.publication_pins_version || 0,
    can_publish: official && ['owner', 'admin'].includes(user.role), can_manage_publications: official && ['owner', 'admin'].includes(user.role), can_react: true };
}
function memberMessage(world: World, id: string, actor: string, permitDeleted = false) {
  const row = world.messages.find(m => m.id === id || m.client_id === id);
  if (!row || row.deleted_at && !permitDeleted || (world.hidden[actor + ':' + row.conversation_id] || []).includes(row.id)) throw new LocalDataError(404, 'Message not available');
  requireConversation(world, row.conversation_id, actor); return row;
}
function dispatch(world: World, path: string[], query: URLSearchParams, method: string, body: any, actor: string, events: DemoEvent[], headers: Headers): any {
  const current = world.users.find(user => user.id === actor);
  if (!current) throw new LocalDataError(401, 'Choose a demo account');
  const emit = (type: string, data: any, chat?: any) => events.push({ type, data, audience: chat?.participants || [actor] });
  if (path[0] === 'control-center') return adminRequest(world, path.slice(1), query, method, body, actor, events, headers);
  if (path.join('/') === 'auth/account-access') return { access: 'allowed', block: null, server_time: new Date().toISOString() };
  if (path.join('/') === 'auth/logout') return { success: true };
  if (path[0] === 'auth') throw new LocalDataError(410, 'This edition uses demo accounts, not production authentication.');
  if (path[0] === 'users') {
    if (path[1] === 'me' && path[2] === 'chat-folders') {
      const old = world.folders[actor];
      if (method === 'GET') return old;
      if (old.version !== body.expected_version) throw new LocalDataError(409, 'Folder version changed');
      if (!Array.isArray(body.folders) || body.folders.length > 50 || body.folders.some((f: any) => !f.id || !f.name?.trim() || f.name.length > 32 || !Array.isArray(f.conversation_ids))) throw new LocalDataError(400, 'Invalid folder');
      world.folders[actor] = { version: old.version + 1, folders: body.folders.map((f: any) => ({ ...f, conversation_ids: f.conversation_ids.filter((id: string) => world.conversations.some(c => c.id === id && c.participants.includes(actor))) })) };
      emit('folders_changed', world.folders[actor]); return world.folders[actor];
    }
    if (path[1] === 'me' && path[2] === 'settings') {
      const old = world.settings[actor] || defaultSettings(); if (method === 'GET') return old;
      if (body.expected_version != null && old.version !== body.expected_version) throw new LocalDataError(409, 'Settings changed');
      for (const key of ['privacy', 'notifications']) for (const field of Object.keys(old[key])) if (typeof body[key]?.[field] === 'boolean') old[key][field] = body[key][field];
      old.version++; world.settings[actor] = old; return old;
    }
    if (path.length === 1) return world.users.filter(user => user.id !== actor && world.settings[user.id]?.privacy.discoverable !== false && (!query.get('search') || user.nickname.toLowerCase().includes(query.get('search')!.toLowerCase())));
    const user = path[1] === 'me' ? current : world.users.find(user => user.id === path[1]); if (!user) throw new LocalDataError(404, 'Demo user not found');
    if (method === 'GET') return user;
    if (user.id !== actor) throw new LocalDataError(403, 'Only the current demo profile can be edited');
    for (const key of ['nickname', 'status', 'about', 'avatar', 'language']) if (typeof body[key] === 'string') user[key] = body[key].slice(0, key === 'about' ? 1000 : 256);
    return user;
  }
  if (path[0] === 'stickers') {
    const packs = ['kirinet-pulse', 'studio-notes'].map((id, i) => ({ id, title: { ru: i ? 'Studio Notes' : 'Kiri Pulse', en: i ? 'Studio Notes' : 'Kiri Pulse' }, cover_sticker_id: 'spark',
      stickers: ['spark', 'heart', 'hello', 'done'].map(sticker_id => ({ schema_version: 1, format: 'static', pack_id: id, sticker_id, label: { ru: sticker_id, en: sticker_id }, media_url: `/api/stickers/media/${id}/${sticker_id}`, width: 256, height: 256 })) }));
    return { schema_version: 1, packs };
  }
  if (path[0] === 'moderation') return { contract_version: 1, warnings: [], sanctions: [], next_cursor: null };
  if (path[0] === 'reports') throw new LocalDataError(410, 'Reports are demonstrated in the local Control Center.');
  if (path[0] === 'conversations') {
    if (path.length === 1) {
      if (method === 'GET') return world.conversations.filter(c => !c.retired_at && c.participants.includes(actor) && !world.controls[actor + ':' + c.id]?.hidden).map(c => conversationView(world, c, actor));
      const participants = [...new Set<string>([actor, ...(body.participants || [])])];
      if (participants.length !== 2 || participants.some(id => !world.users.some(user => user.id === id))) throw new LocalDataError(400, 'Choose another demo user');
      let row = world.conversations.find(c => !c.retired_at && c.type === 'direct' && c.participants.length === 2 && participants.every(id => c.participants.includes(id)));
      if (!row) { row = { id: uuid(), type: 'direct', participants }; world.conversations.push(row); }
      delete world.controls[actor + ':' + row.id]?.hidden; emit('conversation_changed', { event: 'conversation_updated', conversation_id: row.id }, row); return conversationView(world, row, actor);
    }
    const row = requireConversation(world, path[1], actor), key = actor + ':' + row.id;
    if (method === 'DELETE') {
      if (query.get('scope') === 'all') {
        if (row.type !== 'direct') throw new LocalDataError(403, 'Only a direct demo conversation can be removed for everyone');
        row.retired_at = new Date().toISOString(); row.pinned_message_ids = [];
        for (const message of world.messages.filter(message => message.conversation_id === row.id)) message.deleted_at ||= row.retired_at;
        emit('conversation_changed', { event: 'conversation_deleted', conversation_id: row.id, id: row.id }, row);
        return { conversation_id: row.id, deleted_for_all: true, event: 'conversation_deleted', success: true };
      }
      world.hidden[key] = [...new Set([...(world.hidden[key] || []), ...world.messages.filter(message => message.conversation_id === row.id).map(message => message.id)])];
      world.controls[key] = { ...(world.controls[key] || {}), hidden: true }; emit('conversation_changed', { event: 'conversation_hidden', conversation_id: row.id, id: row.id });
      return { conversation_id: row.id, scope: 'me', event: 'conversation_hidden', success: true };
    }
    if (path[2] === 'read') { for (const m of world.messages.filter(m => m.conversation_id === row.id)) if (!m.read_by.includes(actor)) m.read_by.push(actor); if (world.controls[key]) world.controls[key].marked_unread = false; emit('read_receipt', { user_id: actor, conversation_id: row.id }, row); return { success: true }; }
    if (path[2] === 'controls' || path[2] === 'publications') {
      const old = world.controls[key] || { control_version: 0 };
      if (path[2] !== 'publications' && body.expected_version !== old.control_version) throw new LocalDataError(409, 'Conversation changed');
      const pins = body.ids || body.pinned_message_ids;
      if (pins) { if (row.id === 'kirinet-updates' && !['owner', 'admin'].includes(current.role)) throw new LocalDataError(403, 'Publication management requires a demo administrator');
        row.pinned_message_ids = pins.filter((id: string) => { if (memberMessage(world, id, actor).conversation_id !== row.id) throw new LocalDataError(404, 'Message is not in this conversation'); return true; }); row.publication_pins_version = (row.publication_pins_version || 0) + 1; }
      for (const field of ['pinned', 'archived', 'muted', 'marked_unread']) if (typeof body[field] === 'boolean') old[field] = body[field];
      old.control_version++; world.controls[key] = old; emit('conversation_changed', { event: 'conversation_updated', conversation_id: row.id }, row); return conversationView(world, row, actor);
    }
    if (path[2] === 'hide-messages') { world.hidden[key] = [...new Set([...(world.hidden[key] || []), ...body.ids])]; emit('conversation_changed', { event: 'conversation_updated', conversation_id: row.id }); return { success: true }; }
    if (path[2] === 'search') { const messages = world.messages.filter(m => m.conversation_id === row.id && !m.deleted_at && !(world.hidden[key] || []).includes(m.id) && m.content.toLowerCase().includes((query.get('q') || '').toLowerCase())).reverse(); return { messages: messages.slice(Number(query.get('offset')) || 0, (Number(query.get('offset')) || 0) + 30).map(m => viewMessage(world, m, actor)), has_more: messages.length > 30, next_offset: null }; }
    return conversationView(world, row, actor);
  }
  if (path[0] === 'messages') {
    if (path.length === 1 && method === 'POST') {
      const chat = requireConversation(world, body.conversation_id, actor);
      if (chat.id === 'kirinet-updates' && !['owner', 'admin'].includes(current.role)) throw new LocalDataError(403, 'This demo account can read and react, not publish.');
      const previous = world.messages.find(m => m.sender_id === actor && m.client_id === body.client_id);
      if (previous) { if (previous.deleted_at) throw new LocalDataError(410, 'The original message was deleted'); return viewMessage(world, previous, actor); }
      if (body.reply_to_id) { const source = memberMessage(world, body.reply_to_id, actor); if (source.conversation_id !== chat.id) throw new LocalDataError(400, 'Reply must reference this conversation'); }
      if (!body.client_id || (!body.content?.trim() && !body.media_url && body.message_type !== 'sticker')) throw new LocalDataError(400, 'A message cannot be empty');
      const row = { ...body, id: uuid(), sender_id: actor, sender_nickname: current.nickname, sender_avatar: current.avatar, timestamp: new Date().toISOString(), status: 'sent',
        message_type: body.message_type || 'text', content: String(body.content || '').slice(0, 10000), content_version: 0, interaction_version: 0, read_by: [actor] };
      world.messages.push(row); for (const participant of chat.participants) delete world.controls[participant + ':' + chat.id]?.hidden;
      emit('new_message', row, chat); if (chat.id === 'kirinet-updates') recordAudit(world, actor, 'updates.create', row.id, 'official_publication'); return viewMessage(world, row, actor);
    }
    const chat = world.conversations.find(c => c.id === path[1]);
    if (path.length === 2 && method === 'GET' && chat) {
      requireConversation(world, chat.id, actor); const before = query.get('before_timestamp');
      return world.messages.filter(m => m.conversation_id === chat.id && !m.deleted_at && !(world.hidden[actor + ':' + chat.id] || []).includes(m.id) && (!before || m.timestamp < before || m.timestamp === before && m.id < (query.get('before_id') || '')))
        .slice(-(Math.max(1, Math.min(100, Number(query.get('limit')) || 60)))) .map(m => viewMessage(world, m, actor));
    }
    const row = memberMessage(world, path[1], actor, method === 'DELETE'); const conversation = requireConversation(world, row.conversation_id, actor);
    if (path[2] === 'details') return viewMessage(world, row, actor);
    if (path[2] === 'reaction') {
      const votes = world.reactions[row.id] ||= {}, old = votes[actor] || { version: 0, emoji: null };
      if (old.version !== body.expected_reaction_version) throw new LocalDataError(409, 'Reaction changed');
      if (body.emoji != null && !['👍', '❤️', '😂', '🔥', '😢', '🎉', '👏', '😍', '🤔', '👎', '🚀', '💯'].includes(body.emoji)) throw new LocalDataError(400, 'Unsupported reaction');
      votes[actor] = { emoji: body.emoji, version: old.version + 1 }; row.interaction_version++; emit('message_updated', row, conversation); return viewMessage(world, row, actor);
    }
    if (path[2] === 'forward') {
      const target = requireConversation(world, body.conversation_id || body.destination_conversation_id, actor);
      if (target.id === 'kirinet-updates' && !['owner', 'admin'].includes(current.role)) throw new LocalDataError(403, 'Read-only channel');
      const prior = world.messages.find(m => m.client_id === body.client_id && m.sender_id === actor); if (prior) return viewMessage(world, prior, actor);
      const result = { ...row, id: uuid(), client_id: body.client_id, conversation_id: target.id, sender_id: actor, sender_nickname: current.nickname, sender_avatar: current.avatar,
        forwarded_from: { sender_nickname: row.sender_nickname, message_type: row.message_type }, reply_to_id: null, content_version: 0, interaction_version: 0, timestamp: new Date().toISOString(), read_by: [actor] };
      world.messages.push(result); for (const participant of target.participants) delete world.controls[participant + ':' + target.id]?.hidden;
      emit('new_message', result, target); return viewMessage(world, result, actor);
    }
    if (method === 'PATCH' || method === 'DELETE') {
      if (row.sender_id !== actor && !(conversation.id === 'kirinet-updates' && ['owner', 'admin'].includes(current.role))) throw new LocalDataError(403, 'You can only edit or delete your own messages.');
      if (method === 'PATCH') { if (body.expected_content_version !== row.content_version) throw new LocalDataError(409, 'Message changed'); if (!body.content?.trim()) throw new LocalDataError(400, 'Message cannot be empty'); row.content = body.content.slice(0, 10000); row.content_version++; row.edited_at = new Date().toISOString(); if (conversation.id === 'kirinet-updates') recordAudit(world, actor, 'updates.edit', row.id, 'official_publication'); emit('message_updated', row, conversation); return viewMessage(world, row, actor); }
      const existed = Boolean(row.deleted_at); row.deleted_at ||= new Date().toISOString(); conversation.pinned_message_ids = (conversation.pinned_message_ids || []).filter((id: string) => id !== row.id);
      if (!existed && conversation.id === 'kirinet-updates') recordAudit(world, actor, 'updates.delete', row.id, 'official_publication');
      if (!existed) emit('message_deleted', { id: row.id, client_id: row.client_id, conversation_id: row.conversation_id, deleted_at: row.deleted_at }, conversation);
      return { id: row.id, client_id: row.client_id, conversation_id: row.conversation_id, deleted_at: row.deleted_at, success: true };
    }
  }
  throw new LocalDataError(404, 'This operation is not part of Portfolio Edition.');
}
export async function localFetch(input: string, options: RequestInit = {}): Promise<Response> {
  await initializeDemo();
  const scope = demoSession.current();
  const response = (data: any, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  if (!scope) return response({ detail: 'Choose a demo account' }, 401);
  try {
    const url = new URL(input, 'https://portfolio.invalid');
    if (url.origin !== 'https://portfolio.invalid' && (typeof location === 'undefined' || url.origin !== location.origin)) throw new LocalDataError(400, 'Remote backends are excluded from this edition');
    if (!url.pathname.startsWith('/api/')) throw new LocalDataError(400, 'Only local data-provider routes are allowed');
    const headers = new Headers(options.headers);
    if (headers.get('Authorization') !== 'Bearer ' + demoSession.token(scope.userId)) throw new LocalDataError(401, 'Demo session changed');
    if (options.signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    const path = url.pathname.slice(5).split('/').map(decodeURIComponent), method = options.method || 'GET';
    if (path[0] === 'uploads') {
      const form = options.body as FormData, blob = form.get('file');
      if (!(blob instanceof Blob)) throw new LocalDataError(400, 'Choose a local media file');
      if (!demoSession.matches(scope)) throw new LocalDataError(409, 'Demo account changed');
      const id = String(form.get('upload_id') || uuid());
      const metadata = await measuredMetadata(blob);
      const current = () => demoSession.matches(scope) && !options.signal?.aborted;
      if (!current()) throw new LocalDataError(409, 'Demo account changed');
      const media_url = await saveBlob(id, scope.userId, blob, String(form.get('original_filename') || 'upload'), current);
      if (!demoSession.matches(scope)) throw new LocalDataError(409, 'Demo account changed');
      return response({ id, upload_id: id, media_url, url: media_url, avatar_url: media_url, ...metadata,
        ...(Number(form.get('duration_ms')) > 0 ? { duration_ms: Number(form.get('duration_ms')) } : {}), size_bytes: blob.size, mime_type: blob.type });
    }
    const body = typeof options.body === 'string' ? JSON.parse(options.body) : {}, events: DemoEvent[] = [];
    const operation = body.operation_id || url.searchParams.get('operation_id') || (path[0] === 'messages' && method === 'POST' ? body.client_id : undefined);
    const key = operation ? `${scope.userId}:${method}:${url.pathname}:${operation}` : undefined;
    const result = method === 'GET' ? dispatch(await worldSnapshot(), path, url.searchParams, method, body, scope.userId, events, headers) : await change(seedWorld, (world: World) => {
      if (!demoSession.matches(scope) || options.signal?.aborted) throw new LocalDataError(409, 'Demo account changed or operation cancelled');
      if (key && world.receipts[key]) {
        const saved = world.receipts[key];
        // A retry may recover an ACK, never revive deleted/hidden content.
        if (path[0] === 'messages' && method !== 'DELETE' && saved.id) return viewMessage(world, memberMessage(world, saved.id, scope.userId), scope.userId);
        return saved;
      }
      const result = dispatch(world, path, url.searchParams, method, body, scope.userId, events, headers);
      if (key) world.receipts[key] = result; return result;
    });
    if (!demoSession.matches(scope)) throw new LocalDataError(409, 'Demo account changed');
    events.forEach(localEvents.emit); return response(result);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    const administrative = (error as any)?.localDemoError === true;
    const status = error instanceof LocalDataError || administrative ? (error as any).status : 503;
    return response({ detail: administrative ? { code: (error as any).code } : error instanceof LocalDataError ? error.message : 'Local data could not be saved. Check browser storage permissions and free space.' }, status);
  }
}
export { ids };
