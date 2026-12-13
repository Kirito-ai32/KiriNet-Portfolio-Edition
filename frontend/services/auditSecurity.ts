import { adminCan, ControlCenterError } from './controlCenter';
import type { AdminErrorCode, controlCenterApi } from './controlCenter';
import type { createControlCenterSession } from './controlCenterSession';
import { auditQuery, auditUuid } from './auditSecurityContract';
import type { AuditFilters, AuditEvent, AuditDetail, OwnAdminSession, OwnSecurityEvents } from './auditSecurityContract';
import type { MonitoringSnapshot } from './monitoringContract';

export type AuditSecurityView = Readonly<{ scope: number; mode: 'audit' | 'security' | 'monitoring' | null; monitoring: MonitoringSnapshot | null; detailId: string | null; detail: AuditDetail | null;
  filters: AuditFilters; rows: AuditEvent[]; cursor: string | null; window: { since: string; until: string } | null; pageLimit: boolean;
  session: OwnAdminSession | null; signals: OwnSecurityEvents | null; signalError: AdminErrorCode | null; loading: boolean;
  error: AdminErrorCode | null; retryAt: number; confirmEnd: boolean }>;
type Dependencies = { session: ReturnType<typeof createControlCenterSession>; api: typeof controlCenterApi; now?: () => number };
const empty = (): AuditSecurityView => Object.freeze({ scope: 0, mode: null, monitoring: null, detailId: null, detail: null, filters: { days: 7 as const }, rows: [], cursor: null,
  window: null, pageLimit: false, session: null, signals: null, signalError: null, loading: false, error: null, retryAt: 0, confirmEnd: false });

export function createAuditSecurity(deps: Dependencies) {
  let state = empty(), generation = 0, ticket = 0, pages = 0, abort: AbortController | null = null;
  const listeners = new Set<() => void>(), now = deps.now || Date.now;
  const emit = (patch: Partial<AuditSecurityView>) => { state = Object.freeze({ ...state, ...patch }); listeners.forEach(fn => fn()); };
  const cancel = () => { ticket++; abort?.abort(); abort = null; };
  const close = () => { generation++; cancel(); pages = 0; state = Object.freeze({ ...empty(), scope: generation }); listeners.forEach(fn => fn()); };
  const access = () => state.mode === 'monitoring' ? deps.session.hasMonitoringAccess() : state.mode === 'audit' ? deps.session.hasAuditAccess() : state.mode === 'security' && deps.session.hasSecurityAccess();
  let sessionEpoch = deps.session.getState().epoch;
  deps.session.subscribe(() => { const next = deps.session.getState();
    if (next.epoch !== sessionEpoch || state.mode && !access()) { sessionEpoch = next.epoch; close(); }
  });
  const valid = (scope: number, read: number) => scope === generation && read === ticket && access();
  const failure = (value: unknown, signals = false) => {
    const err = value instanceof ControlCenterError ? value : new ControlCenterError(0, 'network_error');
    emit({ ...(signals ? { signalError: err.code } : { error: err.code }), retryAt: err.status === 429 ? now() + Math.max(1, err.retryAfter || 60) * 1000 : 0 });
  };
  const load = async (more = false, scope = generation) => {
    if (scope !== generation || !access() || state.loading || state.retryAt > now() || state.detailId || more && (!state.cursor || pages >= 20 || state.mode !== 'audit')) return;
    cancel(); const local = generation, read = ticket, mode = state.mode, filters = { ...state.filters }, cursor = more ? state.cursor : null;
    abort = new AbortController(); const signal = abort.signal; emit({ loading: true, error: null, signalError: null });
    try {
      if (mode === 'monitoring') {
        const snapshot = await deps.session.perform((ctx, grant, s) => deps.api.monitoring(ctx, grant, s), signal, 'monitoring.view');
        if (valid(local, read)) emit({ monitoring: snapshot, retryAt: 0 });
      } else if (mode === 'audit') {
        const page = await deps.session.perform((ctx, grant, s) => deps.api.auditEvents(ctx, grant, filters, cursor, s), signal, 'audit.view');
        if (!valid(local, read)) return;
        pages = more ? pages + 1 : 1;
        const rows = more ? [...state.rows] : [], seen = new Set(rows.filter(row => row.id).map(row => row.id));
        for (const row of page.events) if (!row.id || !seen.has(row.id)) { rows.push(row); if (row.id) seen.add(row.id); }
        emit({ rows, window: page.window, cursor: pages < 20 ? page.next_cursor : null, pageLimit: pages >= 20 && Boolean(page.next_cursor), retryAt: 0 });
      } else {
        const own = await deps.session.perform((ctx, grant, s) => deps.api.ownAdminSession(ctx, grant, s), signal, 'security.view');
        if (!valid(local, read)) return; emit({ session: own, signals: null, retryAt: 0 });
        try {
          const signals = await deps.session.perform((ctx, grant, s) => deps.api.ownSecurityEvents(ctx, grant, s), signal, 'security.view');
          if (valid(local, read)) emit({ signals });
        } catch (e) { if (valid(local, read)) failure(e, true); }
      }
    } catch (e) { if (valid(local, read)) failure(e); }
    finally { if (valid(local, read)) emit({ loading: false }); }
  };
  const detail = async (id: string, scope = generation) => {
    if (scope !== generation || state.mode !== 'audit' || !access() || !auditUuid.test(id) || state.retryAt > now()) return;
    cancel(); const local = generation, read = ticket; abort = new AbortController();
    emit({ detailId: id, detail: null, loading: true, error: null });
    try {
      const row = await deps.session.perform((ctx, grant, s) => deps.api.auditDetail(ctx, grant, id, s), abort.signal, 'audit.view_details');
      if (valid(local, read)) emit({ detail: row, retryAt: 0 });
    } catch (e) { if (valid(local, read)) failure(e); }
    finally { if (valid(local, read)) emit({ loading: false }); }
  };
  return {
    getState: () => state,
    subscribe: (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; },
    close, load, detail,
    open: (mode: 'audit' | 'security' | 'monitoring') => {
      if (!(mode === 'monitoring' ? deps.session.hasMonitoringAccess() : mode === 'audit' ? deps.session.hasAuditAccess() : deps.session.hasSecurityAccess())) return;
      close(); emit({ mode }); void load();
    },
    filter: (filters: AuditFilters, scope = generation) => {
      if (scope !== generation || state.mode !== 'audit' || !access() || state.retryAt > now()) return;
      try { auditQuery(filters); } catch { emit({ error: 'invalid_request' }); return; }
      generation++; cancel(); pages = 0;
      emit({ scope: generation, filters: { ...filters }, rows: [], cursor: null, window: null, detailId: null, detail: null, loading: false, error: null, pageLimit: false });
      void load();
    },
    refresh: () => state.detailId ? detail(state.detailId) : load(),
    prepareEnd: (scope: number) => {
      if (scope === generation && state.mode === 'security' && access() && state.session?.can_end_session && adminCan(deps.session.getState().capabilities, 'security.manage_own_session')) emit({ confirmEnd: true });
    },
    cancelEnd: (scope: number) => { if (scope === generation) emit({ confirmEnd: false }); },
    end: async (scope: number) => {
      if (scope !== generation || state.mode !== 'security' || !access() || !state.confirmEnd || !state.session?.can_end_session) return null;
      return deps.session.endOwn(deps.session.getState().epoch);
    },
    back: () => {
      if (state.confirmEnd) { emit({ confirmEnd: false }); return true; }
      if (state.detailId) { cancel(); emit({ detailId: null, detail: null, error: null, loading: false }); return true; }
      return false;
    },
  };
}
