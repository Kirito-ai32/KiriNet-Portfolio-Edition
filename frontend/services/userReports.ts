import { reportingFetch } from './api';
export const reportCategories = ['spam', 'harassment', 'fraud', 'impersonation', 'inappropriate', 'other'] as const;
export type ReportCategory = typeof reportCategories[number];
export type ReportTarget = { kind: 'user' | 'message' | 'channel'; id: string; label: string };
export type ReportBody = { operation_id: string; object_type: ReportTarget['kind']; object_id: string; category: ReportCategory; reason: string };
export type ReportContext = { userId: string; revision: number; token: string };
export type ReportErrorCode = 'network' | 'unavailable' | 'limited' | 'target' | 'duplicate' | 'invalid' | 'conflict' | 'unauthorized' | 'unconfirmed';
export class ReportError extends Error {
  constructor(public code: ReportErrorCode, public retryAfter = 0) { super('Report request failed'); }
}
const uuid = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
export const reportIdentity = (id: unknown): id is string => typeof id === 'string' && /^[^\s/\\?#]{1,128}$/.test(id);
export const reportableMessage = (message: { id: string; sender_id: string; status: string } | null, userId?: string) => Boolean(userId && message && reportIdentity(message.id) && !message.id.startsWith('local-') && message.status === 'sent' && message.sender_id !== userId);
async function request(token: string, body?: ReportBody, signal?: AbortSignal) {
  let response: Response, value: any;
  try { response = await reportingFetch(token, body, signal); value = await response.json(); } catch { throw new ReportError('network'); }
  if (!response.ok) {
    const code = value?.detail?.code;
    const mapped: ReportErrorCode = code === 'report_already_open' ? 'duplicate' : code === 'report_target_unavailable' ? 'target' : response.status === 429 ? 'limited' :
      response.status === 401 || response.status === 403 ? 'unauthorized' : response.status === 404 ? 'unavailable' : response.status === 422 || response.status === 413 ? 'invalid' :
        response.status === 409 ? 'conflict' : 'unconfirmed';
    throw new ReportError(mapped, Math.max(1, Math.min(3600, Number(response.headers.get('Retry-After')) || 60)));
  }
  return value;
}
export const reportApi = {
  options: async (token: string, signal?: AbortSignal) => {
    const v = await request(token, undefined, signal);
    if (v?.reason_min !== 3 || v?.reason_max !== 1000 || !Array.isArray(v.categories) || v.categories.length !== 6 || new Set(v.categories).size !== 6 || !v.categories.every((c: any) => reportCategories.includes(c))) throw new ReportError('unconfirmed');
    return true;
  },
  submit: async (token: string, body: ReportBody, signal?: AbortSignal) => {
    if (!uuid.test(body.operation_id) || !reportCategories.includes(body.category) || !['user', 'message', 'channel'].includes(body.object_type) || !reportIdentity(body.object_id) || Array.from(body.reason.trim()).length < 3 || Array.from(body.reason).length > 1000) throw new ReportError('invalid');
    const v = await request(token, body, signal);
    if (v?.accepted !== true || typeof v.id !== 'string' || !uuid.test(v.id)) throw new ReportError('unconfirmed');
  },
};
export type ReportView = Readonly<{ scope: number; available: boolean; target: ReportTarget | null; category: ReportCategory; reason: string;
  busy: boolean; pending: boolean; accepted: boolean; error: ReportErrorCode | null; retryAt: number; confirmClose: boolean }>;
const empty = (scope: number, available = false): ReportView => Object.freeze({ scope, available, target: null, category: 'spam', reason: '', busy: false, pending: false, accepted: false, error: null, retryAt: 0, confirmClose: false });
// Ordinary-account flow, not an admin grant or a second Outbox. Never persists/replays.
export function createUserReports(deps: { context: () => ReportContext | null; api: typeof reportApi; uuid: () => string; now?: () => number }) {
  let owner = deps.context(), state = empty(0), generation = 0, operation: Readonly<ReportBody> | null = null, abort: AbortController | null = null, probing = false;
  const listeners = new Set<() => void>(), now = deps.now || Date.now;
  const same = (a: ReportContext | null, b: ReportContext | null) => a === null && b === null || Boolean(a && b && a.userId === b.userId && a.revision === b.revision);
  const emit = (patch: Partial<ReportView>) => { state = Object.freeze({ ...state, ...patch }); listeners.forEach(fn => fn()); };
  const reset = (available = state.available) => { generation++; abort?.abort(); abort = null; operation = null; state = empty(generation, available); listeners.forEach(fn => fn()); };
  const sync = () => { const next = deps.context(); if (!same(owner, next)) { owner = next; probing = false; reset(false); } };
  const valid = (scope: number, ctx: ReportContext) => scope === generation && same(ctx, deps.context());
  const send = async (scope: number) => {
    sync(); const ctx = deps.context(); if (!ctx || scope !== generation || !operation || state.busy || state.retryAt > now()) return;
    const body = operation; abort = new AbortController(); emit({ busy: true, error: null });
    try { await deps.api.submit(ctx.token, body, abort.signal); if (valid(scope, ctx) && operation === body) { operation = null; emit({ pending: false, accepted: true, reason: '', error: null }); } }
    catch (e) { if (valid(scope, ctx) && operation === body) {
      const error = e instanceof ReportError ? e : new ReportError('network');
      const terminal = ['target', 'duplicate', 'invalid', 'conflict', 'unauthorized', 'unavailable'].includes(error.code);
      if (terminal) operation = null;
      emit({ error: error.code, pending: !terminal, ...(error.code === 'unavailable' || error.code === 'unauthorized' ? { available: false } : {}), retryAt: error.code === 'limited' ? now() + Math.max(1, error.retryAfter) * 1000 : 0 });
    } } finally { if (valid(scope, ctx)) emit({ busy: false }); }
  };
  return {
    getState: () => state, subscribe: (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; }, sync,
    probe: async () => { sync(); const ctx = deps.context(), scope = generation; if (!ctx || probing || state.available) return; probing = true;
      try { await deps.api.options(ctx.token); if (valid(scope, ctx)) emit({ available: true }); }
      catch { if (valid(scope, ctx)) emit({ available: false }); }
      finally { if (valid(scope, ctx)) probing = false; }
    },
    open: (target: ReportTarget, userId: string, revision: number) => {
      sync(); const ctx = deps.context(); if (!ctx || ctx.userId !== userId || ctx.revision !== revision || !state.available || state.target || !reportIdentity(target.id) ||
        !['user', 'message', 'channel'].includes(target.kind) || target.kind === 'user' && target.id === ctx.userId || target.kind === 'channel' && target.id !== 'kirinet-updates') return;
      reset(); emit({ target: { kind: target.kind, id: target.id, label: String(target.label).slice(0, 120) } });
    },
    edit: (scope: number, category: ReportCategory, reason: string) => { sync(); if (scope === generation && state.target && !operation && !state.busy && !state.accepted && reportCategories.includes(category)) emit({ category, reason: Array.from(reason).slice(0, 1000).join(''), error: null }); },
    submit: (scope: number) => { sync(); if (scope !== generation || !state.target || operation || state.busy || state.accepted || Array.from(state.reason.trim()).length < 3 || state.retryAt > now()) return;
      operation = Object.freeze({ operation_id: deps.uuid(), object_type: state.target.kind, object_id: state.target.id, category: state.category, reason: state.reason.trim() }); emit({ pending: true }); void send(scope);
    },
    retry: send,
    close: (scope: number, confirmed = false) => { sync(); if (scope !== generation) return; if (!confirmed && !state.accepted && (state.reason.trim() || operation || state.busy)) { emit({ confirmClose: true }); return; } reset(); },
    cancelClose: (scope: number) => { if (scope === generation) emit({ confirmClose: false }); },
  };
}
