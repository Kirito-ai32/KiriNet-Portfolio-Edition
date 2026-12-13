import { ControlCenterError } from './controlCenter';
import { mergeAdminHistory } from './adminHistory';
import type { controlCenterApi } from './controlCenter';
import type { createControlCenterSession } from './controlCenterSession';
import { configurationKeys, configurationReasons } from './configurationContract';
import type { ConfigurationHistory, ConfigurationKey, ConfigurationReceipt, ConfigurationReason, ConfigurationRollback, ConfigurationUpdate, ConfigurationView } from './configurationContract';

export type ConfigurationState = Readonly<{ scope: number; open: boolean; view: ConfigurationView | null; loading: boolean; busy: boolean;
  draft: Partial<Record<ConfigurationKey, boolean>>; reason: ConfigurationReason; confirm: boolean; discard: boolean;
  pending: { kind: 'update'; body: ConfigurationUpdate } | { kind: 'rollback'; body: ConfigurationRollback } | null;
  unknown: boolean; conflict: boolean; error: string | null; receipt: ConfigurationReceipt | null; history: ConfigurationHistory | null; rollbackVersion: number | null }>;
type Dependencies = { session: ReturnType<typeof createControlCenterSession>; api: typeof controlCenterApi; uuid: () => string };
const empty = (scope = 0): ConfigurationState => Object.freeze({ scope, open: false, view: null, loading: false, busy: false, draft: {},
  reason: 'operational_change', confirm: false, discard: false, pending: null, unknown: false, conflict: false, error: null, receipt: null, history: null, rollbackVersion: null });

export function createSystemConfiguration(deps: Dependencies) {
  let generation = 0, read = 0, state = empty(), abort: AbortController | null = null;
  const listeners = new Set<() => void>();
  const emit = (patch: Partial<ConfigurationState>) => { state = Object.freeze({ ...state, ...patch }); listeners.forEach(fn => fn()); };
  const close = () => { generation++; read++; abort?.abort(); abort = null; state = empty(generation); listeners.forEach(fn => fn()); };
  const valid = (scope: number, ticket: number) => generation === scope && read === ticket && state.open && deps.session.hasConfigurationAccess();
  const start = () => { abort?.abort(); abort = new AbortController(); return { scope: generation, ticket: ++read, signal: abort.signal }; };
  const perform = <T,>(work: Parameters<Dependencies['session']['perform']>[0], signal: AbortSignal) => deps.session.perform(work, signal, 'system.settings.manage') as Promise<T>;
  let epoch = deps.session.getState().epoch;
  deps.session.subscribe(() => {
    const next = deps.session.getState().epoch;
    if (next !== epoch || state.open && !deps.session.hasConfigurationAccess()) { epoch = next; close(); }
  });
  const error = (value: unknown) => value instanceof ControlCenterError ? value : new ControlCenterError(0, 'network_error');
  const load = async (resetDraft = false) => {
    if (!state.open || !deps.session.hasConfigurationAccess() || state.busy) return;
    const task = start(); emit({ loading: true, error: null });
    try {
      const view = await perform<ConfigurationView>((ctx, grant, signal) => deps.api.configuration(ctx, grant, signal), task.signal);
      if (!valid(task.scope, task.ticket)) return;
      if (state.view?.current?.version !== view.current?.version && (Object.keys(state.draft).length || state.pending) && !resetDraft) {
        emit({ conflict: true, error: 'configuration_conflict' }); return;
      }
      emit({ view, ...(resetDraft ? { draft: {}, pending: null, unknown: false, conflict: false, receipt: null } : {}) });
    } catch (e) { if (valid(task.scope, task.ticket)) emit({ error: error(e).code }); }
    finally { if (valid(task.scope, task.ticket)) emit({ loading: false }); }
  };
  const history = async (more = false) => {
    if (!state.open || !state.view?.current || state.busy || state.loading || state.pending || more && !state.history?.next_before) return;
    const task = start(); emit({ loading: true, error: null });
    try {
      const page = await perform<ConfigurationHistory>((ctx, grant, signal) => deps.api.configurationHistory(ctx, grant, more ? state.history?.next_before || null : null, signal), task.signal);
      if (valid(task.scope, task.ticket)) emit({ history: { ...page, items: more ? mergeAdminHistory(state.history!.items, page.items) : page.items } });
    } catch (e) { if (valid(task.scope, task.ticket)) emit({ error: error(e).code }); }
    finally { if (valid(task.scope, task.ticket)) emit({ loading: false }); }
  };
  const prepare = (target: number | null = null) => {
    if (!deps.session.hasConfigurationAccess() || !state.view || state.busy || state.loading || state.pending || state.conflict) return;
    const current = state.view.current;
    if (target !== null && (!current || !state.history?.items.some(row => row.version === target && row.version < current.version))) return;
    if (current && target === null && !Object.keys(state.draft).length) return;
    const common = { operation_id: current ? deps.uuid() : state.view.initialization_operation_id,
      expected_version: current?.version || 0, reason: target === null ? state.reason : 'restore_previous' as const, confirmed: true as const };
    emit({ pending: target === null ? { kind: 'update', body: Object.freeze({ ...common, changes: Object.freeze({ ...state.draft }) }) } :
      { kind: 'rollback', body: Object.freeze({ ...common, target_version: target }) }, confirm: true, rollbackVersion: target, receipt: null });
  };
  const send = async () => {
    const pending = state.pending;
    if (!pending || state.busy || !deps.session.hasConfigurationAccess()) return;
    const task = start(); emit({ busy: true, confirm: false, error: null, receipt: null });
    try {
      const receipt = await perform<ConfigurationReceipt>((ctx, grant, signal) => pending.kind === 'update' ?
        deps.api.configurationUpdate(ctx, grant, pending.body, signal) : deps.api.configurationRollback(ctx, grant, pending.body, signal), task.signal);
      if (!valid(task.scope, task.ticket)) return;
      emit({ pending: null, unknown: false, conflict: false, draft: {}, receipt, history: null });
    } catch (e) {
      if (!valid(task.scope, task.ticket)) return;
      const failure = error(e), uncertain = failure.status === 0 || failure.status >= 500;
      emit({ error: failure.code, unknown: uncertain, conflict: failure.status === 409,
        ...(uncertain ? {} : { pending: null }) });
    } finally { if (valid(task.scope, task.ticket)) emit({ busy: false }); }
    if (valid(task.scope, task.ticket) && state.receipt && !state.pending && !state.conflict) await load();
  };
  const reconcile = async () => {
    const pending = state.pending;
    if (!pending || !state.unknown || state.busy || !deps.session.hasConfigurationAccess()) return;
    const task = start(); emit({ busy: true, error: null });
    try {
      const receipt = await perform<ConfigurationReceipt>((ctx, grant, signal) => deps.api.configurationOperation(ctx, grant, pending.body.operation_id, signal), task.signal);
      if (valid(task.scope, task.ticket)) emit({ receipt, pending: null, unknown: false, draft: {}, conflict: false });
    } catch (e) { if (valid(task.scope, task.ticket)) emit({ error: error(e).code }); }
    finally { if (valid(task.scope, task.ticket)) emit({ busy: false }); }
    if (valid(task.scope, task.ticket) && !state.pending) await load();
  };
  return { getState: () => state, subscribe: (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; },
    open: async () => { close(); if (deps.session.hasConfigurationAccess()) { emit({ open: true }); await load(); } }, close, load, history, prepare, send, reconcile,
    edit: (key: ConfigurationKey, value: boolean) => {
      if (!configurationKeys.includes(key) || typeof value !== 'boolean' || !state.view?.current || state.loading || state.busy || state.pending || state.conflict) return;
      const draft = { ...state.draft }; if (value === state.view.current.values[key]) delete draft[key]; else draft[key] = value;
      emit({ draft, receipt: null, error: null });
    },
    reason: (reason: ConfigurationReason) => { if (configurationReasons.includes(reason) && !state.pending && !state.busy) emit({ reason }); },
    cancelConfirm: () => { if (!state.busy && !state.unknown) emit({ confirm: false, pending: null }); },
    cancelDiscard: () => emit({ discard: false }),
    needsConfirmation: () => Boolean(Object.keys(state.draft).length || state.pending),
    back: () => { if (Object.keys(state.draft).length || state.pending) { emit({ discard: true }); return false; } close(); return true; },
  };
}
