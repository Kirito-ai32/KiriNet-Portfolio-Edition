import { administrationFetch } from './api';
import { parsePublication, parseStudioChannels, parseStudioMutation, parseStudioPage, studioUuid } from './updatesStudioContract';
import type { StudioBody, StudioCursor } from './updatesStudioContract';
import { managedUserId, parseManagedDetails, parseUsersPage } from './usersManagementContract';
import type { UsersSearchBy } from './usersManagementContract';
import { parseCasePage, parseModerationCase, caseUuid } from './moderationContract';
import type { CaseStatus, ReportKind, CaseDecision } from './moderationContract';
import { auditQuery, auditUuid, parseAuditPage, parseAuditDetail, parseOwnSession, parseOwnSecurityEvents } from './auditSecurityContract';
import type { AuditFilters } from './auditSecurityContract';
import { parseMonitoring } from './monitoringContract';
import { parseSanction, parseWarningPage } from './warningsContract';
import type { WarningBody } from './warningsContract';
import { parseConfiguration, parseConfigurationReceipt, parseConfigurationHistory, configurationUuid } from './configurationContract';
import type { ConfigurationUpdate, ConfigurationRollback } from './configurationContract';
import { parseRoleRead, parseRoleReceipt, parseRoleMatrix, parseRoleHistory, roleSubjectId } from './rolesContract';
import type { RoleBody, RoleRollback } from './rolesContract';
import { parseVisibility, parseVisibilityReceipt, parseVisibilityHistory } from './visibilityContract';
import type { VisibilityBody } from './visibilityContract';

export const adminModules = ['access', 'system_status', 'updates_studio', 'users', 'moderation', 'roles', 'audit', 'infrastructure', 'system_settings', 'security'] as const;
export type AdminModuleName = typeof adminModules[number];
export type AdminModule = { name: AdminModuleName; implemented: boolean; enabled: boolean; permitted: boolean; available: boolean };
export type AdminCapability = { name: string; permitted: boolean; implemented: boolean; enabled: boolean; elevation_required: boolean; available: boolean };
export type AdminCapabilities = { contract_version: 1; eligible: boolean; requires_reauthentication: boolean;
  elevation: { active: boolean; state: 'absent' | 'active' | 'invalid'; expires_at: string | null }; capabilities: AdminCapability[]; modules: AdminModule[] };
export type AdminStatus = { contract_version: 1; build: { id: 'unknown'; attested: false };
  flags: { control_center: boolean; updates: boolean; apk_publications: boolean }; modules: AdminModule[];
  subsystems: { database: 'indexeddb'; realtime_implementation: 'local_event_bus'; push_enabled: boolean; delivery_verified: false } };
export type AdminGrant = { session_id: string; session_token: string; expires_at: string; ttl_seconds: 600 };
export type AdminContext = { userId: string; token: string; revision: number };
export type AdminErrorCode = 'not_available' | 'not_permitted' | 'authentication_required' | 'reauthentication_failed' | 'elevation_required'
  | 'reauthentication_limited' | 'operation_conflict' | 'operation_expired' | 'security_context_changed' | 'security_store_unavailable'
  | 'security_state_unavailable' | 'security_not_configured' | 'revocation_unavailable' | 'session_not_found' | 'module_not_available'
  | 'invalid_request' | 'request_too_large' | 'network_error' | 'invalid_response' | 'server_error'
  | 'official_channel_not_found' | 'official_channel_conflict' | 'publication_not_found' | 'publication_conflict' | 'invalid_publication'
  | 'unsupported_publication' | 'studio_transactions_required' | 'studio_transaction_unconfirmed' | 'publication_operation_incomplete' | 'publication_state_unavailable'
  | 'users_index_unavailable' | 'users_state_unavailable' | 'user_not_found' | 'users_read_limited'
  | 'moderation_indexes_required' | 'moderation_state_unavailable' | 'moderation_transactions_required' | 'moderation_transaction_unconfirmed'
  | 'moderation_operation_incomplete' | 'moderation_limited' | 'case_not_found' | 'case_conflict'
  | 'audit_indexes_required' | 'audit_state_unavailable' | 'audit_read_limited' | 'audit_event_not_found' | 'monitoring_limited' | 'monitoring_unavailable'
  | 'sanctions_indexes_required' | 'sanction_conflict' | 'sanction_not_found' | 'sanction_target_unavailable' | 'messaging_policy_unavailable'
  | 'configuration_unavailable' | 'configuration_uninitialized' | 'configuration_conflict' | 'configuration_operation_not_found'
  | 'roles_state_unavailable' | 'roles_indexes_required' | 'roles_conflict' | 'role_operation_not_found' | 'owner_protected'
  | 'visibility_state_unavailable' | 'visibility_indexes_required' | 'visibility_conflict' | 'visibility_operation_not_found';
const codes = new Set<string>(['configuration_unavailable', 'configuration_uninitialized', 'configuration_conflict', 'configuration_operation_not_found', 'not_available', 'not_permitted', 'authentication_required', 'reauthentication_failed', 'elevation_required',
  'reauthentication_limited', 'operation_conflict', 'operation_expired', 'security_context_changed', 'security_store_unavailable',
  'security_state_unavailable', 'security_not_configured', 'revocation_unavailable', 'session_not_found', 'module_not_available', 'invalid_request', 'request_too_large',
  'official_channel_not_found', 'official_channel_conflict', 'publication_not_found', 'publication_conflict', 'invalid_publication', 'unsupported_publication',
  'studio_transactions_required', 'studio_transaction_unconfirmed', 'publication_operation_incomplete', 'publication_state_unavailable',
  'users_index_unavailable', 'users_state_unavailable', 'user_not_found', 'users_read_limited', 'moderation_indexes_required', 'moderation_state_unavailable',
  'moderation_transactions_required', 'moderation_transaction_unconfirmed', 'moderation_operation_incomplete', 'moderation_limited', 'case_not_found', 'case_conflict',
  'audit_indexes_required', 'audit_state_unavailable', 'audit_read_limited', 'audit_event_not_found', 'monitoring_limited', 'monitoring_unavailable',
  'sanctions_indexes_required', 'sanction_conflict', 'sanction_not_found', 'sanction_target_unavailable', 'messaging_policy_unavailable']);
export class ControlCenterError extends Error {
  constructor(public status: number, public code: AdminErrorCode, public retryAfter = 0) { super('Administrative request failed'); this.name = 'ControlCenterError'; }
}
['roles_state_unavailable', 'roles_indexes_required', 'roles_conflict', 'role_operation_not_found', 'owner_protected'].forEach(code => codes.add(code));
['visibility_state_unavailable', 'visibility_indexes_required', 'visibility_conflict', 'visibility_operation_not_found'].forEach(code => codes.add(code));
const invalid = (): never => { throw new ControlCenterError(502, 'invalid_response'); };
const object = (value: any) => value && typeof value === 'object' && !Array.isArray(value);
const booleans = (value: any, fields: string[]) => object(value) && fields.every(key => typeof value[key] === 'boolean');
const uuid = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
export const adminExpiry = (value: unknown): number => typeof value === 'string' && /(?:Z|\+00:00)$/.test(value) ? Date.parse(value) : NaN;
function modules(value: any): AdminModule[] {
  if (!Array.isArray(value) || value.length > 16 || new Set(value.map(row => row?.name)).size !== value.length) return invalid();
  return value.map(row => {
    if (!booleans(row, ['implemented', 'enabled', 'permitted', 'available']) || !adminModules.includes(row.name)) return invalid();
    return { name: row.name, implemented: row.implemented, enabled: row.enabled, permitted: row.permitted, available: row.available };
  });
}
export function parseAdminCapabilities(value: any): AdminCapabilities {
  if (!object(value) || value.contract_version !== 1 || !booleans(value, ['eligible', 'requires_reauthentication']) ||
      !booleans(value.elevation, ['active']) || !['absent', 'active', 'invalid'].includes(value.elevation.state) ||
      value.elevation.expires_at !== null && !Number.isFinite(adminExpiry(value.elevation.expires_at)) ||
      !Array.isArray(value.capabilities) || value.capabilities.length > 32 || new Set(value.capabilities.map((row: any) => row?.name)).size !== value.capabilities.length) return invalid();
  const capabilities = value.capabilities.map((row: any) => {
    if (!booleans(row, ['permitted', 'implemented', 'enabled', 'elevation_required', 'available']) || typeof row.name !== 'string' || !/^[a-z_]+\.[a-z_.]+$/.test(row.name) || row.name.length > 64) return invalid();
    return { name: row.name, permitted: row.permitted, implemented: row.implemented, enabled: row.enabled, elevation_required: row.elevation_required, available: row.available };
  });
  return { contract_version: 1, eligible: value.eligible, requires_reauthentication: value.requires_reauthentication,
    elevation: { active: value.elevation.active, state: value.elevation.state, expires_at: value.elevation.expires_at }, capabilities, modules: modules(value.modules) };
}
export function adminEligible(value: AdminCapabilities): boolean {
  const cap = value.capabilities.find(row => row.name === 'control_center.access'), module = value.modules.find(row => row.name === 'access');
  return value.eligible === true && Boolean(cap?.permitted && cap.implemented && cap.enabled && module?.permitted && module.implemented && module.enabled);
}
export const adminCan = (value: AdminCapabilities | null, name: string) => Boolean(value?.capabilities.some(row => row.name === name && row.permitted && row.implemented && row.enabled && row.available));
export const adminStudioAvailable = (value: AdminCapabilities | null) => Boolean(value?.elevation.active && value.elevation.state === 'active' &&
  !value.requires_reauthentication && adminCan(value, 'updates.manage') && value.modules.some(row => row.name === 'updates_studio' && row.permitted && row.implemented && row.enabled && row.available));
export const adminUsersAvailable = (value: AdminCapabilities | null) => Boolean(value?.elevation.active && value.elevation.state === 'active' &&
  !value.requires_reauthentication && ['users.view', 'users.search', 'users.view_details'].every(name => adminCan(value, name)) &&
  value.modules.some(row => row.name === 'users' && row.permitted && row.implemented && row.enabled && row.available));
export const adminModerationAvailable = (value: AdminCapabilities | null) => Boolean(value?.elevation.active && value.elevation.state === 'active' &&
  !value.requires_reauthentication && ['moderation.view', 'moderation.audit_view'].every(name => adminCan(value, name)) &&
  value.modules.some(row => row.name === 'moderation' && row.permitted && row.implemented && row.enabled && row.available));
const centerAvailable = (value: AdminCapabilities | null, module: 'audit' | 'security' | 'infrastructure' | 'roles', caps: string[]) => Boolean(value?.elevation.active && value.elevation.state === 'active' &&
  !value.requires_reauthentication && caps.every(name => adminCan(value, name)) && value.modules.some(row => row.name === module && row.permitted && row.implemented && row.enabled && row.available));
export const adminAuditAvailable = (value: AdminCapabilities | null) => centerAvailable(value, 'audit', ['audit.view', 'audit.view_details']);
export const adminSecurityAvailable = (value: AdminCapabilities | null) => centerAvailable(value, 'security', ['security.view']);
export const adminMonitoringAvailable = (value: AdminCapabilities | null) => centerAvailable(value, 'infrastructure', ['monitoring.view', 'monitoring.view_details']);
export const adminConfigurationAvailable = (value: AdminCapabilities | null) => Boolean(value?.elevation.active && value.elevation.state === 'active' &&
  !value.requires_reauthentication && adminCan(value, 'system.settings.manage') &&
  value.modules.some(row => row.name === 'system_settings' && row.permitted && row.implemented && row.enabled && row.available));
export const adminRolesAvailable = (value: AdminCapabilities | null) => centerAvailable(value, 'roles', ['roles.read']);
export function parseAdminStatus(value: any): AdminStatus {
  if (!object(value) || value.contract_version !== 1 || value.build?.id !== 'unknown' || value.build?.attested !== false ||
      !booleans(value.flags, ['control_center', 'updates', 'apk_publications']) ||
      !booleans(value.subsystems, ['push_enabled']) || value.subsystems.database !== 'indexeddb' ||
      value.subsystems.realtime_implementation !== 'local_event_bus' || value.subsystems.delivery_verified !== false) return invalid();
  return { contract_version: 1, build: { id: 'unknown', attested: false },
    flags: { control_center: value.flags.control_center, updates: value.flags.updates, apk_publications: value.flags.apk_publications },
    modules: modules(value.modules), subsystems: { database: 'indexeddb', realtime_implementation: 'local_event_bus',
      push_enabled: value.subsystems.push_enabled, delivery_verified: false } };
}
export function parseAdminGrant(value: any): AdminGrant {
  if (!object(value) || typeof value.session_id !== 'string' || !uuid.test(value.session_id) || typeof value.session_token !== 'string' ||
      !new RegExp(`^demo-cc1\\.${value.session_id}\\.[A-Za-z0-9_-]{43}$`).test(value.session_token) || value.ttl_seconds !== 600 || !Number.isFinite(adminExpiry(value.expires_at))) return invalid();
  return { session_id: value.session_id, session_token: value.session_token, expires_at: value.expires_at, ttl_seconds: 600 };
}
async function request(path: string, context: AdminContext, options: Parameters<typeof administrationFetch>[2] = {}) {
  let response: Response;
  try { response = await administrationFetch(path, context.token, options); }
  catch { throw new ControlCenterError(0, 'network_error'); }
  let data: any;
  try { data = await response.json(); } catch { if (response.ok) return invalid(); }
  if (!response.ok) {
    const fallback: AdminErrorCode = response.status === 404 ? 'not_available' : response.status === 403 ? 'not_permitted' : response.status === 401 ? 'authentication_required' : response.status === 429 ? 'reauthentication_limited' : 'server_error';
    throw new ControlCenterError(response.status, codes.has(data?.detail?.code) ? data.detail.code : fallback,
      Math.max(0, Math.min(300, Number(response.headers.get('Retry-After')) || 0)));
  }
  return data;
}
const studioPath = '/updates/channels/kirinet-updates/publications';
const publicationPath = (id: string) => { if (!studioUuid.test(id)) return invalid(); return studioPath + '/' + id; };
const parsed = <T,>(parser: (value: any) => T, value: any): T => { try { return parser(value); } catch { return invalid(); } };
export const controlCenterApi = {
  visibility: async (context: AdminContext, elevated: string, id: string, signal?: AbortSignal) => {
    const row = parsed(parseVisibility, await request('/visibility/users/' + roleSubjectId(id), context, { elevated, signal }));
    return row.subject_id === id ? row : invalid();
  },
  changeVisibility: async (context: AdminContext, elevated: string, id: string, body: VisibilityBody, signal?: AbortSignal) => {
    const row = parsed(parseVisibilityReceipt, await request('/visibility/users/' + roleSubjectId(id), context, { method: 'PATCH', body, elevated, signal }));
    return row.subject_id === id && row.operation_id === body.operation_id && row.version === body.expected_version + 1 ? row : invalid();
  },
  visibilityOperation: async (context: AdminContext, elevated: string, id: string, operation: string, signal?: AbortSignal) => {
    if (!configurationUuid.test(operation)) return invalid();
    const row = parsed(parseVisibilityReceipt, await request('/visibility/users/' + roleSubjectId(id) + '/operations/' + operation, context, { elevated, signal }));
    return row.subject_id === id && row.operation_id === operation ? row : invalid();
  },
  visibilityHistory: async (context: AdminContext, elevated: string, id: string, before: number | null, signal?: AbortSignal) =>
    parsed(parseVisibilityHistory, await request('/visibility/users/' + roleSubjectId(id) + '/history' + (before === null ? '' : '?before=' + before), context, { elevated, signal })),
  rolesMatrix: async (context: AdminContext, elevated: string, signal?: AbortSignal) =>
    parsed(parseRoleMatrix, await request('/roles', context, { elevated, signal })),
  roleSubject: async (context: AdminContext, elevated: string, id: string, signal?: AbortSignal) => {
    const row = parsed(parseRoleRead, await request('/roles/users/' + roleSubjectId(id), context, { elevated, signal }));
    return row.id === id ? row : invalid();
  },
  assignRole: async (context: AdminContext, elevated: string, id: string, body: RoleBody, signal?: AbortSignal) => {
    const row = parsed(parseRoleReceipt, await request('/roles/users/' + roleSubjectId(id), context, { method: 'POST', body, elevated, signal }));
    return row.subject_id === id && row.operation_id === body.operation_id && row.before_version === body.expected_version ? row : invalid();
  },
  revertRole: async (context: AdminContext, elevated: string, id: string, body: RoleRollback, signal?: AbortSignal) => {
    const row = parsed(parseRoleReceipt, await request('/roles/users/' + roleSubjectId(id) + '/rollback', context, { method: 'POST', body, elevated, signal }));
    return row.subject_id === id && row.operation_id === body.operation_id && row.before_version === body.expected_version ? row : invalid();
  },
  roleHistory: async (context: AdminContext, elevated: string, id: string, before: number | null, signal?: AbortSignal) =>
    parsed(parseRoleHistory, await request('/roles/users/' + roleSubjectId(id) + '/history' + (before === null ? '' : '?before=' + before), context, { elevated, signal })),
  roleOperation: async (context: AdminContext, elevated: string, id: string, operation: string, signal?: AbortSignal) => {
    if (!configurationUuid.test(operation)) return invalid();
    const row = parsed(parseRoleReceipt, await request('/roles/users/' + roleSubjectId(id) + '/operations/' + operation, context, { elevated, signal }));
    return row.subject_id === id && row.operation_id === operation ? row : invalid();
  },
  configuration: async (context: AdminContext, elevated: string, signal?: AbortSignal) =>
    parsed(parseConfiguration, await request('/configuration', context, { elevated, signal })),
  configurationUpdate: async (context: AdminContext, elevated: string, body: ConfigurationUpdate, signal?: AbortSignal) => {
    const row = parsed(parseConfigurationReceipt, await request('/configuration', context, { method: 'PATCH', body, elevated, signal }));
    return row.revision.operation_id === body.operation_id && row.revision.base_version === body.expected_version ? row : invalid();
  },
  configurationRollback: async (context: AdminContext, elevated: string, body: ConfigurationRollback, signal?: AbortSignal) => {
    const row = parsed(parseConfigurationReceipt, await request('/configuration/rollback', context, { method: 'POST', body, elevated, signal }));
    return row.revision.operation_id === body.operation_id && row.revision.base_version === body.expected_version ? row : invalid();
  },
  configurationHistory: async (context: AdminContext, elevated: string, before: number | null, signal?: AbortSignal) => {
    if (before !== null && (!Number.isSafeInteger(before) || before < 1 || before > 2147483647)) return invalid();
    return parsed(parseConfigurationHistory, await request('/configuration/revisions' + (before === null ? '' : '?before=' + before), context, { elevated, signal }));
  },
  configurationOperation: async (context: AdminContext, elevated: string, id: string, signal?: AbortSignal) => {
    if (!configurationUuid.test(id)) return invalid();
    const row = parsed(parseConfigurationReceipt, await request('/configuration/operations/' + id, context, { elevated, signal }));
    return row.revision.operation_id === id ? row : invalid();
  },
  caseWarnings: async (context: AdminContext, elevated: string, id: string, signal?: AbortSignal) => {
    if (!caseUuid.test(id)) return invalid();
    const page = parsed(parseWarningPage, await request('/moderation/cases/' + id + '/sanctions', context, { elevated, signal }));
    return page.case_id === id ? page : invalid();
  },
  warningMutation: async (context: AdminContext, elevated: string, caseId: string, warningId: string | null, body: WarningBody, signal?: AbortSignal) => {
    if (!caseUuid.test(caseId) || warningId && !caseUuid.test(warningId) || !caseUuid.test(body.operation_id)) return invalid();
    const row = parsed(parseSanction, await request('/moderation/cases/' + caseId + '/sanctions' + (warningId ? '/' + warningId + '/revoke' : ''), context, { method: 'POST', body, elevated, signal }));
    return row.case_id === caseId && (warningId ? row.id === warningId && row.status === 'revoked' && row.version > body.expected_version
      : row.type === (body.type || 'warning')) ? row : invalid();
  },
  monitoring: async (context: AdminContext, elevated: string, signal?: AbortSignal) => parsed(parseMonitoring, await request('/monitoring/overview', context, { elevated, signal })),
  auditEvents: async (context: AdminContext, elevated: string, filters: AuditFilters, cursor?: string | null, signal?: AbortSignal) =>
    parsed(parseAuditPage, await request('/audit/events?' + auditQuery(filters, cursor), context, { elevated, signal })),
  auditDetail: async (context: AdminContext, elevated: string, id: string, signal?: AbortSignal) => {
    if (!auditUuid.test(id)) return invalid();
    const row = parsed(parseAuditDetail, await request('/audit/events/' + id, context, { elevated, signal }));
    return row.id === id ? row : invalid();
  },
  ownAdminSession: async (context: AdminContext, elevated: string, signal?: AbortSignal) => parsed(parseOwnSession, await request('/security/session', context, { elevated, signal })),
  ownSecurityEvents: async (context: AdminContext, elevated: string, signal?: AbortSignal) => {
    const value = parsed(parseOwnSecurityEvents, await request('/security/events', context, { elevated, signal }));
    return value.events.every(row => row.actor_id === context.userId) ? value : invalid();
  },
  moderationQueue: async (context: AdminContext, elevated: string, status: CaseStatus, kind: ReportKind | null, cursor?: string | null, signal?: AbortSignal) => {
    const query = 'status=' + status + (kind ? '&object_type=' + kind : '') + (cursor ? '&cursor=' + encodeURIComponent(cursor) : '');
    return parsed(parseCasePage, await request('/moderation/cases?' + query, context, { elevated, signal }));
  },
  moderationCase: async (context: AdminContext, elevated: string, id: string, signal?: AbortSignal) => {
    if (!caseUuid.test(id)) return invalid();
    const row = parsed(parseModerationCase, await request('/moderation/cases/' + id, context, { elevated, signal }));
    return row.id === id ? row : invalid();
  },
  moderationDecide: async (context: AdminContext, elevated: string, id: string, body: CaseDecision, signal?: AbortSignal) => {
    if (!caseUuid.test(id) || !caseUuid.test(body.operation_id)) return invalid();
    const row = parsed(parseModerationCase, await request('/moderation/cases/' + id + '/actions', context, { method: 'POST', elevated, body, signal }));
    return row.id === id && row.version > body.expected_version ? row : invalid();
  },
  usersSearch: async (context: AdminContext, elevated: string, q: string, by: UsersSearchBy, cursor?: string | null, signal?: AbortSignal) => {
    const query = 'limit=20&by=' + by + '&q=' + encodeURIComponent(q) + (cursor ? '&cursor=' + encodeURIComponent(cursor) : '');
    return parsed(parseUsersPage, await request('/users?' + query, context, { elevated, signal }));
  },
  userDetails: async (context: AdminContext, elevated: string, id: string, signal?: AbortSignal) => {
    if (!managedUserId(id)) return invalid();
    return parsed(parseManagedDetails, await request('/users/' + id, context, { elevated, signal }));
  },
  studioChannels: async (context: AdminContext, elevated: string, signal?: AbortSignal) => parsed(parseStudioChannels, await request('/updates/channels', context, { elevated, signal })),
  studioPublications: async (context: AdminContext, elevated: string, cursor?: StudioCursor | null, signal?: AbortSignal) => {
    const query = 'limit=30' + (cursor ? '&before_timestamp=' + encodeURIComponent(cursor.timestamp) + '&before_id=' + encodeURIComponent(cursor.id) : '');
    return parsed(parseStudioPage, await request(studioPath + '?' + query, context, { elevated, signal }));
  },
  studioPublication: async (context: AdminContext, elevated: string, id: string, signal?: AbortSignal) => parsed(parsePublication, await request(publicationPath(id), context, { elevated, signal })),
  studioMutate: async (context: AdminContext, elevated: string, method: 'POST' | 'PATCH' | 'DELETE', id: string | null, body: StudioBody, signal?: AbortSignal) => {
    if (!studioUuid.test(body.operation_id) || method === 'POST' && id !== null || method !== 'POST' && !id) return invalid();
    return parsed(parseStudioMutation, await request(id ? publicationPath(id) : studioPath, context, { method, body, elevated, signal }));
  },
  capabilities: async (context: AdminContext, elevated?: string, signal?: AbortSignal) => parseAdminCapabilities(await request('/capabilities', context, { elevated, signal })),
  status: async (context: AdminContext, elevated: string, signal?: AbortSignal) => parseAdminStatus(await request('/status', context, { elevated, signal })),
  create: async (context: AdminContext, operation_id: string, password: string, signal?: AbortSignal) => parseAdminGrant(await request('/sessions', context, { method: 'POST', body: { operation_id, password }, signal })),
  revoke: async (context: AdminContext, sessionId: string, operation_id: string) => {
    if (!uuid.test(sessionId) || !uuid.test(operation_id)) return invalid();
    const value = await request('/sessions/' + sessionId, context, { method: 'DELETE', body: { operation_id } });
    if (value?.revoked !== true || value?.session_id !== sessionId) return invalid();
  },
};
