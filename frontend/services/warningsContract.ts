export type OwnWarning = { id: string; type: 'warning'; reason: string; created_at: string; starts_at: string; expires_at: null; status: 'active' | 'revoked'; revoked_at: string | null; version: number };
export type Warning = OwnWarning & { target_user_id: string; issuer_id: string; case_id: string; revoked_by: string | null; revoked_reason: string | null; can_revoke: boolean };
export type OwnRestriction = Omit<OwnWarning, 'type' | 'expires_at'> & { type: 'messaging_restriction'; expires_at: string; effective_status: 'active' | 'revoked' | 'expired' | 'not_started' };
export type Restriction = OwnRestriction & Omit<Warning, keyof OwnWarning>;
export type AccountSanction = Omit<Restriction, 'type' | 'expires_at'> & { type: 'account_suspension' | 'permanent_ban'; expires_at: string | null };
export type CaseSanction = Warning | Restriction | AccountSanction;
export type WarningPage = { case_id: string; case_version: number; target_user_id: string | null; can_warn: boolean; sanctions: CaseSanction[];
  can_restrict?: boolean; duration_seconds?: number[]; server_time?: string; can_suspend?: boolean; can_ban?: boolean; account_duration_seconds?: number[] };
export type WarningBody = Readonly<{ operation_id: string; expected_version: number; reason: string; confirmed: true; type?: 'messaging_restriction' | 'account_suspension' | 'permanent_ban'; duration_seconds?: number }>;
const uuid = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
const id = (v: any) => typeof v === 'string' && /^[A-Za-z0-9_.-]{1,128}$/.test(v);
const text = (v: any) => typeof v === 'string' && Array.from(v).length >= 3 && Array.from(v).length <= 1000;
const date = (v: any) => typeof v === 'string' && v.length < 40 && /(?:Z|\+00:00)$/.test(v) && Number.isFinite(Date.parse(v));
const fail = (): never => { throw Error('Invalid warning DTO'); };
export function parseOwnWarning(v: any): OwnWarning {
  if (!v || typeof v.id !== 'string' || !uuid.test(v.id) || v.type !== 'warning' || !text(v.reason) || !date(v.created_at) || !date(v.starts_at) || v.expires_at !== null ||
    !['active', 'revoked'].includes(v.status) || !Number.isSafeInteger(v.version) || v.version < 0 || (v.status === 'active' ? v.revoked_at !== null : !date(v.revoked_at))) return fail();
  return { id: v.id, type: 'warning', reason: v.reason, created_at: v.created_at, starts_at: v.starts_at, expires_at: null, status: v.status, revoked_at: v.revoked_at, version: v.version };
}
export function parseWarning(v: any): Warning {
  const own = parseOwnWarning(v);
  if (!id(v.target_user_id) || !id(v.issuer_id) || !uuid.test(v.case_id) || !(v.revoked_by === null || id(v.revoked_by)) || !(v.revoked_reason === null || text(v.revoked_reason)) || typeof v.can_revoke !== 'boolean' || v.status === 'revoked' && v.can_revoke) return fail();
  return { ...own, target_user_id: v.target_user_id, issuer_id: v.issuer_id, case_id: v.case_id, revoked_by: v.revoked_by, revoked_reason: v.revoked_reason, can_revoke: v.can_revoke };
}
export function parseOwnSanction(v: any): OwnWarning | OwnRestriction {
  if (v?.type === 'warning') return parseOwnWarning(v);
  if (v?.type !== 'messaging_restriction' || !date(v.expires_at) || Date.parse(v.expires_at) <= Date.parse(v.starts_at) ||
      !['active', 'revoked', 'expired', 'not_started'].includes(v.effective_status) || (v.status === 'revoked') !== (v.effective_status === 'revoked')) return fail();
  const base = parseOwnWarning({ ...v, type: 'warning', expires_at: null });
  return { ...base, type: 'messaging_restriction', expires_at: v.expires_at, effective_status: v.effective_status };
}
export function parseSanction(v: any): CaseSanction {
  if (v?.type === 'account_suspension' || v?.type === 'permanent_ban') {
    const base = parseWarning({ ...v, type: 'warning', expires_at: null });
    if (!['active', 'revoked', 'expired', 'not_started'].includes(v.effective_status) ||
        (v.status === 'revoked') !== (v.effective_status === 'revoked') || v.can_revoke && v.effective_status !== 'active' ||
        (v.type === 'permanent_ban' ? v.expires_at !== null || v.effective_status === 'expired'
          : !date(v.expires_at) || Date.parse(v.expires_at) <= Date.parse(v.starts_at))) return fail();
    return { ...base, type: v.type, expires_at: v.expires_at, effective_status: v.effective_status };
  }
  const own = parseOwnSanction(v);
  const administrative = parseWarning({ ...v, type: 'warning', expires_at: null });
  if (own.type === 'messaging_restriction' && own.effective_status !== 'active' && administrative.can_revoke) return fail();
  return { ...administrative, ...own };
}
export function parseOwnSanctions(v: any): { server_time: string; active_restriction_expires_at: string | null; sanctions: (OwnWarning | OwnRestriction)[] } {
  if (!v || !date(v.server_time) || !(v.active_restriction_expires_at === null || date(v.active_restriction_expires_at)) || !Array.isArray(v.sanctions) || v.sanctions.length > 20) return fail();
  const sanctions = v.sanctions.map(parseOwnSanction);
  if (new Set(sanctions.map((r: OwnWarning | OwnRestriction) => r.id)).size !== sanctions.length) return fail();
  return { server_time: v.server_time, active_restriction_expires_at: v.active_restriction_expires_at, sanctions };
}
export function parseWarningPage(v: any): WarningPage {
  const modern = typeof v?.can_restrict === 'boolean';
  const accounts = v && ('can_suspend' in v || 'can_ban' in v || 'account_duration_seconds' in v);
  if (!v || !uuid.test(v.case_id) || !Number.isSafeInteger(v.case_version) || v.case_version < 0 || !(v.target_user_id === null || id(v.target_user_id)) || typeof v.can_warn !== 'boolean' ||
    !Array.isArray(v.sanctions) || v.sanctions.length > (accounts ? 4 : modern ? 2 : 1)) return fail();
  const sanctions: CaseSanction[] = v.sanctions.map(modern ? parseSanction : parseWarning);
  if (sanctions.some(r => r.case_id !== v.case_id || r.target_user_id !== v.target_user_id) ||
      new Set(sanctions.map(r => r.type)).size !== sanctions.length || v.can_warn && sanctions.some(r => r.type === 'warning')) return fail();
  if (modern && (!date(v.server_time) || !Array.isArray(v.duration_seconds) || v.duration_seconds.length > 3 ||
      v.duration_seconds.some((n: unknown) => ![3600, 86400, 604800].includes(n as number)) || new Set(v.duration_seconds).size !== v.duration_seconds.length ||
      (v.can_restrict ? !v.duration_seconds.length || sanctions.some(r => r.type === 'messaging_restriction') : v.duration_seconds.length))) return fail();
  if (!accounts && sanctions.some(r => r.type === 'account_suspension' || r.type === 'permanent_ban')) return fail();
  if (accounts && (!modern || typeof v.can_suspend !== 'boolean' || typeof v.can_ban !== 'boolean' ||
      !Array.isArray(v.account_duration_seconds) || v.account_duration_seconds.length > 3 ||
      v.account_duration_seconds.some((n: unknown) => ![86400, 604800, 2592000].includes(n as number)) ||
      new Set(v.account_duration_seconds).size !== v.account_duration_seconds.length ||
      (v.can_suspend ? !v.target_user_id || !v.account_duration_seconds.length || sanctions.some(r => r.type === 'account_suspension') : v.account_duration_seconds.length) ||
      v.can_ban && (!v.target_user_id || sanctions.some(r => r.type === 'permanent_ban')))) return fail();
  return { case_id: v.case_id, case_version: v.case_version, target_user_id: v.target_user_id, can_warn: v.can_warn, sanctions,
    ...(modern ? { can_restrict: v.can_restrict, duration_seconds: [...v.duration_seconds], server_time: v.server_time } : {}),
    ...(accounts ? { can_suspend: v.can_suspend, can_ban: v.can_ban, account_duration_seconds: [...v.account_duration_seconds] } : {}) };
}
