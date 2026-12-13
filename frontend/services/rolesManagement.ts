import { ControlCenterError } from './controlCenter';
import type { controlCenterApi } from './controlCenter';
import type { createControlCenterSession } from './controlCenterSession';
import { roleSubjectId } from './rolesContract';
import { mergeAdminHistory } from './adminHistory';
import type { ManagedRole, RoleSubject, RoleMatrix, RoleReceipt, RoleBody, RoleRollback, RoleHistory } from './rolesContract';
import type { VisibilityRead, VisibilityBody, VisibilityReceipt, VisibilityHistory } from './visibilityContract';

export type RolesState = { open: boolean; loading: boolean; busy: boolean; target: RoleSubject | null; matrix: RoleMatrix | null;
  desired: Exclude<ManagedRole, 'owner'> | null; confirm: boolean; discard: boolean; error: string | null; unknown: boolean;
  pending: { kind: 'assign'; body: RoleBody } | { kind: 'rollback'; body: RoleRollback } | { kind: 'visibility'; body: VisibilityBody } | null;
  receipt: RoleReceipt | VisibilityReceipt | null; history: RoleHistory | null; conflict: boolean;
  visibility: VisibilityRead | null; visibilityDraft: boolean | null; visibilityReason: string; visibilityHistory: VisibilityHistory | null };
type Deps = { session: ReturnType<typeof createControlCenterSession>; api: typeof controlCenterApi; uuid: () => string };
const empty = (): RolesState => ({ open: false, loading: false, busy: false, target: null, matrix: null, desired: null,
  confirm: false, discard: false, error: null, unknown: false, pending: null, receipt: null, history: null, conflict: false,
  visibility: null, visibilityDraft: null, visibilityReason: '', visibilityHistory: null });
export function createRolesManagement(deps: Deps) {
  let state = empty(), generation = 0, ticket = 0, abort: AbortController | null = null;
  const listeners = new Set<() => void>();
  const emit = (patch: Partial<RolesState>) => { state = Object.freeze({ ...state, ...patch }); listeners.forEach(fn => fn()); };
  const close = () => { generation++; ticket++; abort?.abort(); state = empty(); listeners.forEach(fn => fn()); };
  let epoch = deps.session.getState().epoch;
  deps.session.subscribe(() => { const next = deps.session.getState().epoch;
    if (next !== epoch || state.open && !deps.session.hasRolesAccess()) { epoch = next; close(); } });
  const begin = () => { abort?.abort(); abort = new AbortController(); return { generation, ticket: ++ticket, signal: abort.signal }; };
  const valid = (task: ReturnType<typeof begin>) => task.generation === generation && task.ticket === ticket && state.open && deps.session.hasRolesAccess();
  const code = (e: unknown) => e instanceof ControlCenterError ? e.code : 'network_error';
  const load = async (subject?: string, reset = false) => {
    if (!state.open || state.busy || (state.pending || state.desired || state.visibilityDraft !== null) && !reset) return;
    const task = begin(); emit({ loading: true, error: null });
    try {
      const matrix = await deps.session.perform((ctx, grant, signal) => deps.api.rolesMatrix(ctx, grant, signal), task.signal, 'roles.read');
      if (!valid(task)) return;
      const id = subject || state.target?.id;
      const target = id ? await deps.session.perform((ctx, grant, signal) => deps.api.roleSubject(ctx, grant, roleSubjectId(id), signal), task.signal, 'roles.read') : null;
      const visibility = target && deps.session.hasConfigurationAccess() ? await deps.session.perform((ctx, grant, signal) =>
        deps.api.visibility(ctx, grant, target.id, signal), task.signal, 'system.settings.manage') : null;
      if (valid(task)) emit({ matrix, target, visibility, desired: null, pending: null, conflict: false, unknown: false, history: null,
        visibilityDraft: null, visibilityReason: '', visibilityHistory: null });
    } catch (e) { if (valid(task)) emit({ error: code(e) }); }
    finally { if (valid(task)) emit({ loading: false }); }
  };
  const prepare = (reverts?: string) => {
    const t = state.target;
    if (!t || t.owner_protected || !deps.session.hasRoleWriteAccess() || state.busy || state.loading || state.pending || state.visibilityDraft !== null || state.conflict || !reverts && !state.desired) return;
    if (reverts && !state.history?.items.some(row => row.operation_id === reverts && row.before_role !== t.role)) return;
    const common = { operation_id: deps.uuid(), expected_role: t.role, expected_version: t.version, expected_epoch: t.auth_epoch, confirmed: true as const };
    emit({ confirm: true, receipt: null, pending: reverts ? { kind: 'rollback', body: { ...common, reason: 'restore_previous', reverts } } :
      { kind: 'assign', body: { ...common, reason: 'operational_change', role: state.desired! } } });
  };
  const send = async (reconcile = false) => {
    const pending = state.pending, t = state.target;
    if (!pending || !t || state.busy || (pending.kind === 'visibility' ? !deps.session.hasConfigurationAccess() : !deps.session.hasRoleWriteAccess())) return;
    const task = begin(); emit({ busy: true, confirm: false, error: null });
    try {
      const receipt = pending.kind === 'visibility' ? await deps.session.perform((ctx, grant, signal) => reconcile ?
        deps.api.visibilityOperation(ctx, grant, t.id, pending.body.operation_id, signal) : deps.api.changeVisibility(ctx, grant, t.id, pending.body, signal), task.signal, 'system.settings.manage') :
        await deps.session.perform((ctx, grant, signal) => reconcile ? deps.api.roleOperation(ctx, grant, t.id, pending.body.operation_id, signal) :
          pending.kind === 'assign' ? deps.api.assignRole(ctx, grant, t.id, pending.body, signal) : deps.api.revertRole(ctx, grant, t.id, pending.body, signal), task.signal, 'roles.manage');
      if (valid(task)) emit({ receipt, pending: null, unknown: false, desired: null, visibilityDraft: null, visibilityReason: '', history: null, conflict: false });
    } catch (e) {
      if (valid(task)) { const unknown = state.unknown || !(e instanceof ControlCenterError) || e.status === 0 || e.status >= 500;
        emit({ error: code(e), unknown, conflict: e instanceof ControlCenterError && e.status === 409,
          ...(unknown ? {} : { pending: null }) }); }
    } finally { if (valid(task)) emit({ busy: false }); }
    if (valid(task) && !state.pending && state.receipt) await load(t.id);
  };
  const history = async (more = false) => {
    const target = state.target;
    if (!target || state.busy || state.loading || state.pending || state.desired || state.visibilityDraft !== null || more && !state.history?.next_before) return;
    const task = begin(); emit({ loading: true, error: null });
    try {
      const page = await deps.session.perform((ctx, grant, signal) => deps.api.roleHistory(ctx, grant, target.id, more ? state.history?.next_before || null : null, signal), task.signal, 'roles.read');
      if (valid(task)) emit({ history: { ...page, items: more ? mergeAdminHistory(state.history!.items, page.items) : page.items } });
      if (valid(task) && state.visibility && !more) {
        const visibilityHistory = await deps.session.perform((ctx, grant, signal) => deps.api.visibilityHistory(ctx, grant, target.id, null, signal), task.signal, 'system.settings.manage');
        if (valid(task)) emit({ visibilityHistory });
      }
    } catch (e) { if (valid(task)) emit({ error: code(e) }); }
    finally { if (valid(task)) emit({ loading: false }); }
  };
  const visibilityHistory = async () => {
    const target = state.target, cursor = state.visibilityHistory?.next_before;
    if (!target || !cursor || !state.visibility || state.busy || state.loading || state.pending || state.desired || state.visibilityDraft !== null) return;
    const task = begin(); emit({ loading: true, error: null });
    try {
      const page = await deps.session.perform((ctx, grant, signal) => deps.api.visibilityHistory(ctx, grant, target.id, cursor, signal), task.signal, 'system.settings.manage');
      if (valid(task)) emit({ visibilityHistory: { ...page, items: mergeAdminHistory(state.visibilityHistory!.items, page.items) } });
    } catch (e) { if (valid(task)) emit({ error: code(e) }); }
    finally { if (valid(task)) emit({ loading: false }); }
  };
  return { getState: () => state, subscribe: (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; }, close,
    open: async (subject?: string) => { close(); if (deps.session.hasRolesAccess()) { emit({ open: true }); await load(subject); } }, load, prepare, send, history, visibilityHistory,
    select: (value: Exclude<ManagedRole, 'owner'>) => { if (['admin','moderator','user'].includes(value) && deps.session.hasRoleWriteAccess() &&
      state.target && !state.target.owner_protected && !state.busy && !state.loading && !state.pending && !state.conflict && state.visibilityDraft === null) emit({ desired: value === state.target.role ? null : value, receipt: null }); },
    canManage: () => deps.session.hasRoleWriteAccess(), needsConfirmation: () => Boolean(state.pending || state.desired || state.visibilityDraft !== null),
    editVisibility: (hidden: boolean, reason = state.visibilityReason) => {
      if (!state.visibility || state.visibility.owner_protected || !deps.session.hasConfigurationAccess() || state.desired || state.busy || state.loading || state.pending || state.conflict) return;
      emit({ visibilityDraft: hidden === state.visibility.hidden ? null : hidden, visibilityReason: reason, receipt: null });
    },
    prepareVisibility: () => {
      if (!state.visibility || state.visibilityDraft === null || state.visibilityReason.trim().length < 3 || state.visibility.owner_protected ||
        state.pending || state.busy || state.loading || state.conflict || !deps.session.hasConfigurationAccess()) return;
      emit({ confirm: true, pending: { kind: 'visibility', body: { operation_id: deps.uuid(), expected_version: state.visibility.version,
        hidden: state.visibilityDraft, reason: state.visibilityReason, confirmed: true } } });
    },
    cancel: () => { if (!state.busy && !state.unknown) emit({ pending: null, confirm: false }); },
    back: () => { if (state.pending || state.desired || state.visibilityDraft !== null) { emit({ discard: true }); return false; } close(); return true; },
    cancelDiscard: () => emit({ discard: false }),
  };
}
