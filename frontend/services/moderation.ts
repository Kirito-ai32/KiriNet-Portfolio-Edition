import { adminCan, ControlCenterError } from './controlCenter';
import type { AdminErrorCode, controlCenterApi } from './controlCenter';
import type { createControlCenterSession } from './controlCenterSession';
import { caseUuid } from './moderationContract';
import type { CaseSummary, ModerationCase, CaseStatus, ReportKind, CaseAction, CaseDecision } from './moderationContract';
import type { createWarnings } from './warnings';

export type ModerationView = Readonly<{ scope: number; screen: 'queue' | 'details'; status: CaseStatus; kind: ReportKind | null; rows: CaseSummary[]; cursor: string | null; pageLimit: boolean;
  detail: ModerationCase | null; detailId: string | null; loading: boolean; loadingMore: boolean; busy: boolean; pending: boolean; uncertain: boolean;
  error: AdminErrorCode | null; conflict: boolean; conflictVersion: number | null; reason: string; decision: CaseAction | null;
  confirm: 'decision' | 'leave' | null; saved: boolean; retryAt: number; retryStartedAt: number }>;
type Dependencies = { session: ReturnType<typeof createControlCenterSession>; api: typeof controlCenterApi; uuid: () => string; now?: () => number; warnings?: ReturnType<typeof createWarnings> };
const empty = (): ModerationView => Object.freeze({ scope: 0, screen: 'queue', status: 'open', kind: null, rows: [], cursor: null, pageLimit: false, detail: null, detailId: null,
  loading: false, loadingMore: false, busy: false, pending: false, uncertain: false, error: null, conflict: false, conflictVersion: null, reason: '',
  decision: null, confirm: null, saved: false, retryAt: 0, retryStartedAt: 0 });
export function createModeration(deps: Dependencies) {
  let state = empty(), generation = 0, readTicket = 0, pages = 0, abort: AbortController | null = null;
  let operation: { id: string; body: CaseDecision } | null = null;
  const listeners = new Set<() => void>(), now = deps.now || Date.now;
  const emit = (patch: Partial<ModerationView>) => { state = Object.freeze({ ...state, ...patch }); listeners.forEach(fn => fn()); };
  const cancel = () => { readTicket++; abort?.abort(); abort = null; };
  const reset = () => { generation++; cancel(); deps.warnings?.close(); operation = null; pages = 0; state = Object.freeze({ ...empty(), scope: generation }); listeners.forEach(fn => fn()); };
  deps.warnings?.subscribe(() => emit({}));
  let sessionEpoch = deps.session.getState().epoch;
  deps.session.subscribe(() => {
    const next = deps.session.getState();
    if (next.epoch !== sessionEpoch || !deps.session.hasModerationAccess()) { sessionEpoch = next.epoch; reset(); }
  });
  const valid = (epoch: number) => epoch === generation && deps.session.hasModerationAccess();
  const locked = () => !deps.session.hasModerationAccess() || state.busy || Boolean(operation) || Boolean(deps.warnings?.needsConfirmation());
  const can = (action: CaseAction) => Boolean(!deps.warnings?.needsConfirmation() && state.detail?.available_actions.includes(action) &&
    adminCan(deps.session.getState().capabilities, action === 'review' ? 'moderation.review' : 'moderation.resolve'));
  const fail = (value: unknown) => {
    const error = value instanceof ControlCenterError ? value : new ControlCenterError(0, 'network_error'), observed = now();
    emit({ error: error.code, retryStartedAt: observed, retryAt: error.status === 429 ? observed + Math.max(1, error.retryAfter || 60) * 1000 : 0 });
    return error;
  };
  const load = async (more = false) => {
    if (locked() || state.screen !== 'queue' || state.retryAt > now() || more && (state.loading || state.loadingMore || !state.cursor || pages >= 20)) return;
    cancel(); const epoch = generation, ticket = readTicket, cursor = more ? state.cursor : null;
    abort = new AbortController(); emit({ loading: !more, loadingMore: more, error: null });
    try {
      const page = await deps.session.perform((ctx, grant, signal) => deps.api.moderationQueue(ctx, grant, state.status, state.kind, cursor, signal), abort.signal, 'moderation.view');
      if (!valid(epoch) || ticket !== readTicket) return;
      pages = more ? pages + 1 : 1;
      const rows = more ? [...state.rows] : [], seen = new Set(rows.map(row => row.id));
      for (const row of page.cases) if (!seen.has(row.id)) { rows.push(row); seen.add(row.id); }
      emit({ rows, cursor: pages < 20 ? page.next_cursor : null, pageLimit: pages >= 20 && Boolean(page.next_cursor), retryAt: 0 });
    } catch (e) { if (valid(epoch) && ticket === readTicket) fail(e); }
    finally { if (valid(epoch) && ticket === readTicket) emit({ loading: false, loadingMore: false }); }
  };
  const detail = async (id: string, conflict = false) => {
    if (locked() || !caseUuid.test(id) || state.retryAt > now()) return;
    cancel(); const epoch = generation, ticket = readTicket; abort = new AbortController();
    emit({ screen: 'details', detailId: id, detail: null, loading: true, loadingMore: false, error: null, saved: false,
      ...(!conflict ? { conflict: false, conflictVersion: null, reason: '', decision: null, confirm: null } : {}) });
    try {
      const row = await deps.session.perform((ctx, grant, signal) => deps.api.moderationCase(ctx, grant, id, signal), abort.signal, 'moderation.audit_view');
      if (valid(epoch) && ticket === readTicket) emit({ detail: row, retryAt: 0 });
    } catch (e) { if (valid(epoch) && ticket === readTicket) fail(e); }
    finally { if (valid(epoch) && ticket === readTicket) emit({ loading: false }); }
  };
  const run = async () => {
    if (!operation || state.busy || !deps.session.hasModerationAccess() || state.retryAt > now()) return;
    const op = operation, epoch = generation; cancel(); abort = new AbortController();
    emit({ busy: true, saved: false, error: null, confirm: null });
    try {
      const row = await deps.session.perform((ctx, grant, signal) => deps.api.moderationDecide(ctx, grant, op.id, op.body, signal), abort.signal,
        op.body.action === 'review' ? 'moderation.review' : 'moderation.resolve');
      if (!valid(epoch) || operation !== op) return;
      operation = null;
      emit({ detail: row, rows: state.rows.filter(item => item.id !== row.id), pending: false, uncertain: false, saved: true, reason: '', decision: null, retryAt: 0 });
    } catch (e) {
      if (!valid(epoch) || operation !== op) return;
      const error = fail(e);
      if (error.status === 409) {
        operation = null; emit({ pending: false, uncertain: false, busy: false, conflict: true, conflictVersion: op.body.expected_version });
        await detail(op.id, true);
      } else if (error.status === 404 && error.code === 'case_not_found' || error.status === 422 || error.status === 413) {
        operation = null; emit({ pending: false, uncertain: false, ...(error.status === 404 ? { detail: null } : {}) });
      } else emit({ pending: true, uncertain: error.status !== 429 });
    } finally { if (valid(epoch)) emit({ busy: false }); }
  };
  const choose = (action: CaseAction, scope = generation) => {
    if (scope !== generation || locked() || state.conflict || !can(action)) return;
    emit({ decision: action, reason: '', error: null, saved: false });
  };
  const prepare = (scope = generation) => {
    if (scope !== generation || locked() || state.conflict || !state.decision || !can(state.decision) || state.retryAt > now()) return;
    if (state.decision !== 'review' && Array.from(state.reason.trim()).length < 3) return;
    emit({ confirm: 'decision' });
  };
  const confirm = (scope = generation) => {
    if (scope !== generation || state.confirm !== 'decision' || locked() || state.conflict || !state.detail || !state.decision || !can(state.decision)) return;
    const action = state.decision;
    const body: CaseDecision = Object.freeze({ operation_id: deps.uuid(), action, expected_version: state.detail.version,
      reason: action === 'review' ? '' : state.reason.trim(), confirmed: action !== 'review' });
    operation = { id: state.detail.id, body }; emit({ pending: true }); void run();
  };
  const dirty = () => Boolean(operation || state.busy || state.reason.trim() || deps.warnings?.needsConfirmation());
  const back = () => {
    if (deps.warnings?.back()) return true;
    if (state.confirm) { emit({ confirm: null }); return true; }
    if (operation || state.busy) return true;
    if (state.screen === 'queue') return false;
    if (dirty()) { emit({ confirm: 'leave' }); return true; }
    cancel(); emit({ screen: 'queue', detail: null, detailId: null, decision: null, conflict: false, error: null, reason: '', saved: false }); return true;
  };
  return { getState: () => state, subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    load, detail, choose, prepare, confirm, retry: (scope = generation) => scope === generation ? run() : Promise.resolve(), can, back, needsConfirmation: dirty, close: reset,
    cancelConfirm: () => emit({ confirm: null }), discard: () => { if (!operation && !state.busy) { emit({ reason: '', confirm: null }); back(); } },
    reason: (value: string, scope = generation) => { if (scope === generation && !locked() && !state.conflict) emit({ reason: Array.from(value).slice(0, 1000).join(''), saved: false }); },
    reconsider: () => { if (!locked() && state.conflict && state.detail) emit({ conflict: false, conflictVersion: null, decision: null, reason: '', error: null }); },
    refresh: () => state.screen === 'queue' ? load() : state.detailId ? detail(state.detailId, state.conflict) : Promise.resolve(),
    filter: (status: CaseStatus, kind: ReportKind | null) => {
      if (locked() || state.screen !== 'queue') return;
      cancel(); pages = 0; emit({ status, kind, rows: [], cursor: null, pageLimit: false, error: null, loading: false, loadingMore: false }); void load();
    },
  };
}
