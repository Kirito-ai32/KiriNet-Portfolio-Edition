export const caseStatuses = ['open', 'in_review', 'resolved', 'dismissed'] as const;
export const reportKinds = ['user', 'message', 'channel'] as const;
export type CaseStatus = typeof caseStatuses[number];
export type ReportKind = typeof reportKinds[number];
export type CaseAction = 'review' | 'resolve' | 'dismiss';
export type CaseSummary = { id: string; object_type: ReportKind; object_id: string; created_at: string; status: CaseStatus; version: number; available_actions: CaseAction[] };
export type ModerationCase = CaseSummary & { reporter_id: string; reason: string; reviewer_id: string | null; evidence_policy: 'metadata_only';
  category?: 'spam' | 'harassment' | 'fraud' | 'impersonation' | 'inappropriate' | 'other' | null;
  history: { status: CaseStatus; actor_id: string; at: string; reason: string | null }[] };
export type CasePage = { cases: CaseSummary[]; next_cursor: string | null };
export type CaseDecision = Readonly<{ operation_id: string; action: CaseAction; expected_version: number; reason: string; confirmed: boolean }>;
export const caseUuid = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
const text = (value: unknown, length: number): value is string => typeof value === 'string' && Array.from(value).length <= length;
const identifier = (value: unknown): value is string => text(value, 128) && value.length > 0 && !/[\u0000-\u0020/?#\\]/.test(value);
const date = (value: unknown): value is string => typeof value === 'string' && /(?:Z|\+00:00)$/.test(value) && Number.isFinite(Date.parse(value));
const fail = (): never => { throw new Error('Invalid moderation contract'); };
export function parseCaseSummary(value: any): CaseSummary {
  if (!value || !caseUuid.test(value.id) || !reportKinds.includes(value.object_type) || !identifier(value.object_id) || !date(value.created_at) ||
    !caseStatuses.includes(value.status) || !Number.isSafeInteger(value.version) || value.version < 0 || !Array.isArray(value.available_actions) ||
    value.available_actions.length > 2 || new Set(value.available_actions).size !== value.available_actions.length ||
    value.available_actions.some((action: any) => !['review', 'resolve', 'dismiss'].includes(action)) ||
    value.status === 'open' && value.available_actions.some((action: any) => action !== 'review') ||
    value.status === 'in_review' && value.available_actions.includes('review') || ['resolved', 'dismissed'].includes(value.status) && value.available_actions.length) return fail();
  return { id: value.id, object_type: value.object_type, object_id: value.object_id, created_at: value.created_at, status: value.status,
    version: value.version, available_actions: [...value.available_actions] };
}
export function parseModerationCase(value: any): ModerationCase {
  const base = parseCaseSummary(value);
  if (value.category != null && !['spam', 'harassment', 'fraud', 'impersonation', 'inappropriate', 'other'].includes(value.category)) return fail();
  if (!identifier(value.reporter_id) || !(value.reviewer_id === null || identifier(value.reviewer_id)) || !text(value.reason, 1000) || value.reason.length < 3 ||
    value.evidence_policy !== 'metadata_only' || !Array.isArray(value.history) || !value.history.length || value.history.length > 3) return fail();
  const history = value.history.map((entry: any) => {
    if (!entry || !caseStatuses.includes(entry.status) || !identifier(entry.actor_id) || !date(entry.at) || !(entry.reason === null || text(entry.reason, 1000))) return fail();
    return { status: entry.status, actor_id: entry.actor_id, at: entry.at, reason: entry.reason };
  });
  if (history.at(-1).status !== value.status) return fail();
  return { ...base, reporter_id: value.reporter_id, reason: value.reason, reviewer_id: value.reviewer_id, evidence_policy: 'metadata_only', history,
    ...(value.category !== undefined ? { category: value.category } : {}) };
}
export function parseCasePage(value: any): CasePage {
  if (!value || !Array.isArray(value.cases) || value.cases.length > 20 || new Set(value.cases.map((row: any) => row?.id)).size !== value.cases.length ||
    !(value.next_cursor === null || text(value.next_cursor, 1024) && /^[A-Za-z0-9_-]+$/.test(value.next_cursor))) return fail();
  return { cases: value.cases.map(parseCaseSummary), next_cursor: value.next_cursor };
}
