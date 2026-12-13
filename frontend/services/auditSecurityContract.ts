// Explicit DTO projection. No journal documents, raw metadata or grants enter UI state.
export const accountAuditActions = ['moderation.suspend_account', 'moderation.permanent_ban', 'moderation.account_sanction_revoke'] as const;
export const auditActions = ['session.create', 'session.revoke', 'reauth.limited', 'updates.create', 'updates.edit', 'updates.delete',
  'users.search', 'users.view_details', 'moderation.report', 'moderation.review', 'moderation.resolve', 'moderation.dismiss', 'moderation.warning', 'moderation.sanction_revoke', 'moderation.restrict_messaging', 'moderation.restriction_revoke', 'configuration.initialize', 'configuration.update', 'configuration.rollback', 'roles.assign', 'roles.revert', 'visibility.search', ...accountAuditActions] as const;
export const auditCategories = ['administrative_security', 'moderation'] as const;
export const auditOutcomes = ['attempted', 'applied', 'denied', 'unconfirmed'] as const;
export type AuditAction = typeof auditActions[number];
export type AuditCategory = typeof auditCategories[number];
export type AuditOutcome = typeof auditOutcomes[number];
// Operation meaning is independent of whether the server attests completion.
export const accountAuditOperation = (action: AuditAction | null): 'issue' | 'revoke' | null => action === 'moderation.account_sanction_revoke' ? 'revoke'
  : action === 'moderation.suspend_account' || action === 'moderation.permanent_ban' ? 'issue' : null;
export const auditUuid = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
const identifier = /^[A-Za-z0-9_-]{1,128}$/;
const effects = ['not_confirmed', 'denial_recorded', 'read_receipt', 'transaction_record', 'session_protocol_record'] as const;
const atomicities = ['transactional_writer', 'protocol_writer', 'read_handling', 'not_attested'] as const;
export type AuditEvent = { id: string | null; occurred_at: string | null; action: AuditAction | null; category: AuditCategory | null;
  actor_id: string | null; outcome: AuditOutcome; effect: typeof effects[number]; finality: 'recorded' | 'unconfirmed' };
export type AuditDetail = AuditEvent & { finished_at: string | null; stored_result: 'pending' | 'applied' | 'denied' | null;
  target_type: string | null; target_id: string | null; operation_id: string | null; request_id: string | null;
  reason_code: 'password_rejected' | 'rate_limited' | 'context_changed' | null; contract_version: 1 | null; atomicity: typeof atomicities[number] };
export type AuditFilters = { days: 1 | 7 | 30; since?: string; until?: string; action?: AuditAction; category?: AuditCategory; outcome?: AuditOutcome; actor_id?: string };
export type AuditPage = { events: AuditEvent[]; next_cursor: string | null; window: { since: string; until: string }; bounded_scan: true };
export type OwnAdminSession = { session_id: string; state: 'active'; role: 'owner' | 'admin'; started_at: string | null; expires_at: string;
  server_time: string; remaining_seconds: number; capabilities: string[]; gates: { control_center: boolean; audit_center: boolean; security_center: boolean };
  can_end_session: boolean; tamper_evident: false; audit_retention: 'no_automatic_deletion' };
export type OwnSecurityEvents = { events: AuditEvent[]; coverage: 'recent_own_journal_only'; complete: false };
const invalid = (): never => { throw Error('Invalid administrative DTO'); };
const obj = (v: any) => v && typeof v === 'object' && !Array.isArray(v);
const choice = <T extends string,>(v: any, values: readonly T[]): T => values.includes(v) ? v : invalid();
const nullable = <T,>(v: any, parser: (x: any) => T): T | null => v === null ? null : parser(v);
const id = (v: any) => typeof v === 'string' && identifier.test(v) ? v : invalid();
const uuid = (v: any) => typeof v === 'string' && auditUuid.test(v) ? v : invalid();
const date = (v: any) => typeof v === 'string' && v.length <= 40 && /(?:Z|\+00:00)$/.test(v) && Number.isFinite(Date.parse(v)) ? v : invalid();
export function parseAuditEvent(v: any): AuditEvent {
  if (!obj(v)) return invalid();
  const row: AuditEvent = { id: nullable(v.id, uuid), occurred_at: nullable(v.occurred_at, date), action: nullable(v.action, x => choice(x, auditActions)),
    category: nullable(v.category, x => choice(x, auditCategories)), actor_id: nullable(v.actor_id, id), outcome: choice(v.outcome, auditOutcomes),
    effect: choice(v.effect, effects), finality: choice(v.finality, ['recorded', 'unconfirmed']) };
  if ((row.outcome === 'attempted' || row.outcome === 'unconfirmed') !== (row.finality === 'unconfirmed') ||
    row.outcome === 'denied' && row.effect !== 'denial_recorded' || ['attempted', 'unconfirmed'].includes(row.outcome) && row.effect !== 'not_confirmed') return invalid();
  return row;
}
export function parseAuditDetail(v: any): AuditDetail {
  const row = parseAuditEvent(v), target = nullable(v.target_type, x => choice(x, ['admin_session', 'official_publication', 'moderation_case', 'user_directory', 'administrative_account', 'system_configuration']));
  const targetId = nullable(v.target_id, x => target === 'user_directory' ? x === 'directory' ? x : invalid() : target === 'system_configuration' ? x === 'active' ? x : invalid() : target === 'administrative_account' ? id(x) : target ? uuid(x) : invalid());
  const operation = nullable(v.operation_id, x => typeof x === 'string' && (auditUuid.test(x) || row.action === 'reauth.limited' && x.startsWith('limit:') && auditUuid.test(x.slice(6))) ? x : invalid());
  return { ...row, finished_at: nullable(v.finished_at, date), stored_result: nullable(v.stored_result, x => choice(x, ['pending', 'applied', 'denied'])),
    target_type: target, target_id: targetId, operation_id: operation, request_id: nullable(v.request_id, uuid),
    reason_code: nullable(v.reason_code, x => choice(x, ['password_rejected', 'rate_limited', 'context_changed'])),
    contract_version: v.contract_version === 1 ? 1 : v.contract_version === null ? null : invalid(), atomicity: choice(v.atomicity, atomicities) };
}
export function parseAuditPage(v: any): AuditPage {
  if (!obj(v) || !Array.isArray(v.events) || v.events.length > 20 || !obj(v.window) || v.bounded_scan !== true) return invalid();
  const since = date(v.window.since), until = date(v.window.until), span = Date.parse(until) - Date.parse(since);
  if (span <= 0 || span > 31 * 86400000) return invalid();
  const cursor = nullable(v.next_cursor, x => typeof x === 'string' && /^[A-Za-z0-9_-]{1,2048}$/.test(x) ? x : invalid());
  return { events: v.events.map(parseAuditEvent), next_cursor: cursor, window: { since, until }, bounded_scan: true };
}
export function parseOwnSession(v: any): OwnAdminSession {
  if (!obj(v) || v.state !== 'active' || v.tamper_evident !== false || v.audit_retention !== 'no_automatic_deletion' ||
    !obj(v.gates) || !['control_center', 'audit_center', 'security_center'].every(key => typeof v.gates[key] === 'boolean') ||
    typeof v.can_end_session !== 'boolean' || !Number.isInteger(v.remaining_seconds) || v.remaining_seconds < 0 || v.remaining_seconds > 600 ||
    !Array.isArray(v.capabilities) || v.capabilities.length > 32 || new Set(v.capabilities).size !== v.capabilities.length ||
    !v.capabilities.every((x: any) => typeof x === 'string' && /^[a-z_]+\.[a-z_.]{1,48}$/.test(x))) return invalid();
  const expires = date(v.expires_at), server = date(v.server_time);
  if (Date.parse(expires) <= Date.parse(server) || Math.abs(Math.floor((Date.parse(expires) - Date.parse(server)) / 1000) - v.remaining_seconds) > 1) return invalid();
  return { session_id: uuid(v.session_id), state: 'active', role: choice(v.role, ['owner', 'admin']), started_at: nullable(v.started_at, date),
    expires_at: expires, server_time: server, remaining_seconds: v.remaining_seconds, capabilities: [...v.capabilities],
    gates: { control_center: v.gates.control_center, audit_center: v.gates.audit_center, security_center: v.gates.security_center },
    can_end_session: v.can_end_session, tamper_evident: false, audit_retention: 'no_automatic_deletion' };
}
export function parseOwnSecurityEvents(v: any): OwnSecurityEvents {
  if (!obj(v) || v.coverage !== 'recent_own_journal_only' || v.complete !== false || !Array.isArray(v.events) || v.events.length > 10) return invalid();
  const rows = v.events.map(parseAuditEvent);
  if (rows.some((r: AuditEvent) => !r.action || !['session.create', 'session.revoke', 'reauth.limited'].includes(r.action))) return invalid();
  return { events: rows, coverage: 'recent_own_journal_only', complete: false };
}
export function auditQuery(filters: AuditFilters, cursor?: string | null) {
  if (![1, 7, 30].includes(filters.days) || Boolean(filters.since) !== Boolean(filters.until) ||
    filters.action && !auditActions.includes(filters.action) || filters.category && !auditCategories.includes(filters.category) ||
    filters.outcome && !auditOutcomes.includes(filters.outcome) || filters.actor_id && !identifier.test(filters.actor_id) ||
    cursor && !/^[A-Za-z0-9_-]{1,2048}$/.test(cursor)) return invalid();
  const query = new URLSearchParams({ days: String(filters.days) });
  if (filters.since && filters.until) {
    const span = Date.parse(date(filters.until)) - Date.parse(date(filters.since));
    if (span <= 0 || span > 31 * 86400000) return invalid();
  }
  for (const key of ['since', 'until', 'action', 'category', 'outcome', 'actor_id'] as const) if (filters[key]) query.set(key, filters[key]!);
  if (cursor) query.set('cursor', cursor); return query.toString();
}
export function auditDateRange(first: string, last: string) {
  const day = (x: string) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(x)) return invalid(); const ms = Date.parse(x + 'T00:00:00Z');
    if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== x) return invalid(); return ms; };
  const since = day(first), until = day(last) + 86400000;
  if (until <= since || until - since > 31 * 86400000) return invalid();
  return { since: new Date(since).toISOString(), until: new Date(until).toISOString() };
}
