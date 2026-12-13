import type { World } from './seed';
import type { DemoEvent } from './events';

const uid = () => crypto.randomUUID();
const now = () => new Date().toISOString();
export function recordAudit(world: World, actor: string, action: string, target: string, targetType = 'moderation_case') {
  const id = uid(), at = now();
  world.audits.push({ id, occurred_at: at, finished_at: at, action, category: action.startsWith('moderation.') ? 'moderation' : 'administrative_security',
    actor_id: actor, outcome: 'applied', effect: 'transaction_record', finality: 'recorded', stored_result: 'applied',
    target_type: targetType, target_id: target, operation_id: uid(), request_id: null, reason_code: null, contract_version: 1, atomicity: 'transactional_writer' });
}
const moduleNames = ['access', 'updates_studio', 'users', 'moderation', 'audit', 'security'];
const capabilityNames = ['control_center.access', 'system.status.read', 'updates.manage', 'users.view', 'users.search', 'users.view_details',
  'moderation.view', 'moderation.audit_view', 'moderation.review', 'moderation.resolve', 'audit.view', 'audit.view_details', 'security.view', 'security.manage_own_session'];
const publication = (row: any) => ({ state: row.deleted_at ? 'deleted' : 'published', message_id: row.id, conversation_id: 'kirinet-updates', deleted_at: row.deleted_at || null,
  message: row.deleted_at ? null : { ...row, media_url: row.media_url || null, thumbnail_url: row.thumbnail_url || null } });
export function adminRequest(world: World, path: string[], query: URLSearchParams, method: string, body: any, actor: string, events: DemoEvent[], headers: Headers): any {
  const user = world.users.find(user => user.id === actor), eligible = ['owner', 'admin'].includes(user.role);
  const fail = (message: string, status = 403, code = 'not_permitted'): never => { throw Object.assign(new Error(message), { status, code, localDemoError: true }); };
  const token = headers.get('X-Kiri-Admin-Session');
  const grant = Object.values<any>(world.grants).find(row => row.session_token === token && row.actor === actor && !row.revoked && Date.parse(row.expires_at) > Date.now());
  const modules = moduleNames.map(name => ({ name, implemented: true, enabled: true, permitted: eligible, available: eligible && Boolean(grant) }));
  if (path[0] === 'capabilities') return { contract_version: 1, eligible, requires_reauthentication: !grant,
    elevation: { active: Boolean(grant), state: grant ? 'active' : 'absent', expires_at: grant?.expires_at || null }, modules,
    capabilities: capabilityNames.map(name => ({ name, permitted: eligible, implemented: true, enabled: true, elevation_required: true, available: eligible && Boolean(grant) })) };
  if (!eligible) return fail('Only a demo Owner/Admin can enter Control Center.');
  if (path[0] === 'sessions') {
    if (method === 'POST') {
      if (body.password !== 'portfolio-confirmation') return fail('Use the local demo confirmation. No real password is required.');
      const id = body.operation_id; const created = { session_id: id, session_token: 'demo-cc1.' + id + '.' + uid().replace(/-/g, '').padEnd(43, '0'),
        expires_at: new Date(Date.now() + 600000).toISOString(), ttl_seconds: 600, started_at: now(), actor, revoked: false };
      world.grants[id] = created; recordAudit(world, actor, 'session.create', id, 'admin_session'); return created;
    }
    const own = world.grants[path[1]]; if (!own || own.actor !== actor) return fail('Demo session not found');
    own.revoked = true; recordAudit(world, actor, 'session.revoke', own.session_id, 'admin_session'); return { revoked: true, session_id: own.session_id };
  }
  if (!grant) return fail('Confirm local demo administration again.');
  if (path[0] === 'status') return { contract_version: 1, build: { id: 'unknown', attested: false }, flags: { control_center: true, updates: true, apk_publications: false }, modules,
    subsystems: { database: 'indexeddb', realtime_implementation: 'local_event_bus', push_enabled: false, delivery_verified: false } };
  if (path[0] === 'users') {
    if (!path[1]) return { users: world.users.filter(row => (query.get('by') === 'id' ? row.id : row.nickname.toLowerCase()).includes((query.get('q') || '').toLowerCase())).map(row => ({ id: row.id, nickname: row.nickname, avatar: null, role: row.role })), next_cursor: null, refine_search: false };
    const row = world.users.find(row => row.id === path[1]); if (!row) return fail('Demo user not found');
    return { id: row.id, nickname: row.nickname, avatar: null, role: row.role, created_at: row.created_at, account_state: null,
      presence_visibility: 'visible', is_online: row.is_online, last_seen: row.last_seen, profile_visibility: 'visible', status: row.status, about: row.about,
      administrative_role: ['owner', 'admin', 'moderator'].includes(row.role), available_actions: [] };
  }
  if (path[0] === 'moderation') {
    if (!path[2]) return { cases: world.cases.filter(row => row.status === (query.get('status') || 'open') && (!query.get('object_type') || row.object_type === query.get('object_type'))), next_cursor: null };
    const row = world.cases.find(row => row.id === path[2]); if (!row) return fail('Demo case not found');
    if (path[3] === 'sanctions') return { case_id: row.id, case_version: row.version, target_user_id: row.object_id, sanctions: [], can_warn: false, can_restrict: false,
      duration_seconds: [], server_time: now(), can_suspend: false, can_ban: false, account_duration_seconds: [] };
    if (path[3] === 'actions') {
      if (row.version !== body.expected_version) return fail('The local case changed; reload it before retrying.', 409, 'case_conflict');
      if (!row.available_actions.includes(body.action) || body.action !== 'review' && (!body.confirmed || typeof body.reason !== 'string' || Array.from(body.reason.trim()).length < 3)) return fail('Review the case and confirmation before applying.', 400, 'invalid_request');
      row.status = body.action === 'review' ? 'in_review' : body.action === 'resolve' ? 'resolved' : 'dismissed'; row.version++; row.reviewer_id = actor;
      row.available_actions = row.status === 'in_review' ? ['resolve', 'dismiss'] : [];
      row.history.push({ status: row.status, actor_id: actor, at: now(), reason: body.reason });
      recordAudit(world, actor, 'moderation.' + body.action, row.id);
    }
    return row;
  }
  if (path[0] === 'updates') {
    if (!path[2]) return { channels: [{ id: 'kirinet-updates', name: 'KiriNet Updates', type: 'channel', content_types: ['text', 'image', 'video'] }] };
    let row = world.messages.find(row => row.id === path[4] && row.conversation_id === 'kirinet-updates');
    if (method === 'GET') {
      if (path[4]) return row ? publication(row) : fail('Publication not found');
      const before = query.get('before_timestamp');
      return { publications: world.messages.filter(row => row.conversation_id === 'kirinet-updates' && (!before || row.timestamp < before)).reverse().slice(0, 30).map(publication), next_cursor: null };
    }
    if (method === 'POST') {
      if (!body.content?.trim() && !body.media_url) return fail('A publication cannot be empty.');
      row = { id: uid(), client_id: body.operation_id, conversation_id: 'kirinet-updates', sender_id: actor, sender_nickname: user.nickname, sender_avatar: user.avatar,
        content: body.content || '', message_type: body.message_type || 'text', content_version: 0, interaction_version: 0, media_url: body.media_url || null, timestamp: now(), read_by: [actor], status: 'sent' };
      world.messages.push(row);
    } else {
      if (!row || row.deleted_at || row.content_version !== body.expected_content_version) return fail('Publication changed or no longer exists.', 409, 'operation_conflict');
      if (method === 'PATCH') {
        row.content = body.content ?? row.content;
        if (body.message_type) row.message_type = body.message_type;
        if ('media_url' in body) { row.media_url = body.media_url; row.thumbnail_url = null; delete row.image_width; delete row.image_height; delete row.duration_ms; }
        row.content_version++; row.edited_at = now();
      }
      else row.deleted_at = now();
    }
    recordAudit(world, actor, 'updates.' + (method === 'POST' ? 'create' : method === 'PATCH' ? 'edit' : 'delete'), row.id, 'official_publication');
    events.push({ type: method === 'POST' ? 'new_message' : method === 'PATCH' ? 'message_updated' : 'message_deleted', data: row, audience: world.users.map(user => user.id) });
    return { ...publication(row), delivery: 'not_attempted' };
  }
  if (path[0] === 'audit') {
    if (path[2]) return world.audits.find(row => row.id === path[2]) || fail('Audit entry not found');
    const until = query.get('until') || now(), since = query.get('since') || new Date(Date.parse(until) - Number(query.get('days') || 1) * 86400000).toISOString();
    return { events: world.audits.filter(row => row.occurred_at >= since && row.occurred_at <= until && ['action', 'category', 'outcome', 'actor_id'].every(key => !query.get(key) || query.get(key) === row[key])).reverse().slice(0, 20), next_cursor: null, window: { since, until }, bounded_scan: true };
  }
  if (path[0] === 'security') {
    if (path[1] === 'events') return { events: world.audits.filter(row => row.actor_id === actor && row.action.startsWith('session.')).reverse().slice(0, 10), coverage: 'recent_own_journal_only', complete: false };
    return { session_id: grant.session_id, state: 'active', role: user.role, started_at: grant.started_at, expires_at: grant.expires_at, server_time: now(),
      remaining_seconds: Math.max(0, Math.floor((Date.parse(grant.expires_at) - Date.now()) / 1000)), capabilities: capabilityNames,
      gates: { control_center: true, audit_center: true, security_center: true }, can_end_session: true, tamper_evident: false, audit_retention: 'no_automatic_deletion' };
  }
  return fail('This module depends on infrastructure excluded from Portfolio Edition.');
}
