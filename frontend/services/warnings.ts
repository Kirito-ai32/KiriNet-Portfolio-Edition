import { adminCan, ControlCenterError } from './controlCenter';
import type { controlCenterApi, AdminErrorCode } from './controlCenter';
import type { createControlCenterSession } from './controlCenterSession';
import type { WarningBody, WarningPage } from './warningsContract';
export type WarningsView = Readonly<{ scope: number; caseId: string | null; page: WarningPage | null; loading: boolean; busy: boolean; pending: boolean;
  reason: string; action: 'warn' | 'restrict' | 'suspend' | 'ban' | 'revoke' | null; duration: number; warningId: string | null; confirm: 'action' | 'ban' | 'leave' | null; error: AdminErrorCode | null; saved: boolean; retryAt: number; reconciled: boolean }>;
const empty = (scope: number): WarningsView => Object.freeze({ scope, caseId: null, page: null, loading: false, busy: false, pending: false, reason: '', action: null,
  warningId: null, duration: 3600, confirm: null, error: null, saved: false, retryAt: 0, reconciled: false });
export function createWarnings(deps: { session: ReturnType<typeof createControlCenterSession>; api: typeof controlCenterApi; uuid: () => string; now?: () => number }) {
  let generation = 0, state = empty(0), read = 0, abort: AbortController | null = null, operation: { caseId: string; warningId: string | null; body: WarningBody; account: boolean } | null = null;
  const listeners = new Set<() => void>(), now = deps.now || Date.now;
  const emit = (patch: Partial<WarningsView>) => { state = Object.freeze({ ...state, ...patch }); listeners.forEach(fn => fn()); };
  const retire = (patch: Partial<WarningsView>) => { generation++; read++; abort?.abort(); emit({ scope: generation, loading: false, ...patch }); };
  const access = () => deps.session.hasModerationAccess() && adminCan(deps.session.getState().capabilities, 'sanctions.view');
  const close = () => { generation++; read++; abort?.abort(); operation = null; state = empty(generation); listeners.forEach(fn => fn()); };
  let sessionEpoch = deps.session.getState().epoch;
  const actionCap = (action: WarningsView['action']) => action === 'warn' ? 'sanctions.issue_warning' as const : action === 'restrict' ? 'sanctions.restrict_messaging' as const
    : action === 'suspend' ? 'sanctions.suspend_account' as const : action === 'ban' ? 'sanctions.permanent_ban' as const : 'sanctions.revoke' as const;
  const allowed = (action: WarningsView['action'], warningId: string | null = null) => Boolean(state.page && action && adminCan(deps.session.getState().capabilities, actionCap(action)) &&
    (action === 'revoke' ? state.page.sanctions.some(r => r.id === warningId && r.can_revoke)
      : action === 'warn' ? state.page.can_warn : action === 'restrict' ? state.page.can_restrict
        : state.page.target_user_id && (action === 'suspend' ? state.page.can_suspend : state.page.can_ban)));
  deps.session.subscribe(() => { const next = deps.session.getState(); if (next.epoch !== sessionEpoch || !access() ||
    state.action && !adminCan(next.capabilities, actionCap(state.action))) { sessionEpoch = next.epoch; close(); } });
  const valid = (scope: number) => scope === generation && access();
  const fail = (e: unknown) => { const error = e instanceof ControlCenterError ? e : new ControlCenterError(0, 'network_error');
    emit({ error: error.code, retryAt: error.status === 429 ? now() + Math.max(1, error.retryAfter || 60) * 1000 : 0 }); return error; };
  const load = async (reconcile = false) => {
    if (!access() || !state.caseId || operation && !reconcile || state.busy || state.retryAt > now()) return;
    const caseId = state.caseId, scope = generation, ticket = ++read; abort?.abort(); abort = new AbortController(); emit({ loading: true, error: null });
    try { const page = await deps.session.perform((ctx, grant, signal) => deps.api.caseWarnings(ctx, grant, caseId, signal), abort.signal, 'sanctions.view');
      if (valid(scope) && ticket === read) emit({ page, retryAt: 0, reconciled: reconcile });
    } catch (e) { if (valid(scope) && ticket === read) fail(e); }
    finally { if (valid(scope) && ticket === read) emit({ loading: false }); }
  };
  const run = async (scope: number) => {
    if (!valid(scope) || !operation || state.busy || state.loading || state.retryAt > now()) return;
    const op = operation; read++; abort?.abort(); abort = new AbortController(); emit({ busy: true, confirm: null, error: null, saved: false });
    try { await deps.session.perform((ctx, grant, signal) => deps.api.warningMutation(ctx, grant, op.caseId, op.warningId, op.body, signal), abort.signal, op.warningId ? 'sanctions.revoke' : op.body.type === 'account_suspension' ? 'sanctions.suspend_account' : op.body.type === 'permanent_ban' ? 'sanctions.permanent_ban' : op.body.type === 'messaging_restriction' ? 'sanctions.restrict_messaging' : 'sanctions.issue_warning');
      if (!valid(scope) || operation !== op) return;
      operation = null; emit({ busy: false, pending: false, saved: true, reason: '', action: null, warningId: null, page: null, reconciled: false }); await load();
    } catch (e) { if (valid(scope) && operation === op) { const error = fail(e);
      if ([409, 404, 422, 413].includes(error.status)) { operation = null; emit({ pending: false, action: null, warningId: null, reason: '', page: null }); }
      if (op.account && error.status === 409) { emit({ busy: false }); await load(); if (valid(scope)) emit({ error: error.code }); }
    } } finally { if (valid(scope)) emit({ busy: false }); }
  };
  const dirty = () => Boolean(operation || state.busy || state.reason.trim());
  return { getState: () => state, subscribe: (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; }, close, load, access,
    open: (caseId: string) => { if (!access() || dirty()) return; close(); emit({ caseId }); void load(); },
    choose: (warningId: string | null, scope: number, restrict = false) => { const action = warningId ? 'revoke' : restrict ? 'restrict' : 'warn';
      if (!valid(scope) || dirty() || state.loading || state.retryAt > now() || !allowed(action, warningId)) return;
      retire({ action, warningId, reason: '', duration: state.page?.duration_seconds?.[0] || 3600, saved: false, reconciled: false }); },
    chooseAccount: (action: 'suspend' | 'ban', scope: number) => {
      if (!valid(scope) || dirty() || state.loading || state.retryAt > now() || !allowed(action)) return;
      retire({ action, warningId: null, reason: '', duration: state.page?.account_duration_seconds?.[0] || 86400, saved: false, reconciled: false }); },
    duration: (duration: number, scope: number) => { const choices = state.action === 'suspend' ? state.page?.account_duration_seconds : state.action === 'restrict' ? state.page?.duration_seconds : [];
      if (valid(scope) && !operation && !state.busy && choices?.includes(duration)) emit({ duration }); },
    reason: (reason: string, scope: number) => { if (valid(scope) && !operation && !state.busy && state.action) emit({ reason: Array.from(reason).slice(0, 1000).join('') }); },
    prepare: (scope: number) => { if (valid(scope) && !operation && state.action && Array.from(state.reason.trim()).length >= 3 && state.retryAt <= now()) retire({ confirm: 'action' }); },
    confirm: (scope: number) => { if (!valid(scope) || !['action', 'ban'].includes(state.confirm || '') || operation || !state.page || !state.caseId || !state.action || !allowed(state.action, state.warningId) || Array.from(state.reason.trim()).length < 3 || state.retryAt > now()) return;
      if (state.action === 'ban' && state.confirm === 'action') { retire({ confirm: 'ban' }); return; }
      const version = state.warningId ? state.page.sanctions.find(r => r.id === state.warningId)?.version : state.page.case_version;
      if (version === undefined) return;
      if (state.action === 'restrict' && !state.page.duration_seconds?.includes(state.duration)) return;
      if (state.action === 'suspend' && !state.page.account_duration_seconds?.includes(state.duration)) return;
      const account = state.action === 'suspend' || state.action === 'ban' || state.page.sanctions.some(r => r.id === state.warningId && (r.type === 'account_suspension' || r.type === 'permanent_ban'));
      operation = { caseId: state.caseId, warningId: state.warningId, account, body: Object.freeze({ operation_id: deps.uuid(), expected_version: version, reason: state.reason.trim(), confirmed: true,
        ...(state.action === 'restrict' ? { type: 'messaging_restriction' as const, duration_seconds: state.duration } : state.action === 'suspend' ? { type: 'account_suspension' as const, duration_seconds: state.duration } : state.action === 'ban' ? { type: 'permanent_ban' as const } : {}) }) };
      emit({ pending: true }); void run(scope);
    },
    can: (action: WarningsView['action'], id: string | null = null) => access() && allowed(action, id),
    retry: run, reconcile: (scope: number) => { if (valid(scope) && operation) return load(true); }, needsConfirmation: dirty,
    cancel: (scope: number) => { if (scope === generation) retire({ confirm: null }); },
    discard: (scope: number) => { if (scope === generation && !operation && !state.busy) retire({ confirm: null, action: null, warningId: null, reason: '' }); },
    back: () => { if (state.confirm) { retire({ confirm: null }); return true; } if (operation || state.busy) return true; if (state.reason.trim()) { retire({ confirm: 'leave' }); return true; } close(); return false; },
  };
}
