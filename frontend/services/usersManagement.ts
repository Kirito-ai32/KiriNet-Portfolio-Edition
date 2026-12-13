import { ControlCenterError } from './controlCenter';
import type { AdminErrorCode, controlCenterApi } from './controlCenter';
import type { createControlCenterSession } from './controlCenterSession';
import { managedUserId } from './usersManagementContract';
import type { ManagedUser, ManagedUserDetails, UsersSearchBy } from './usersManagementContract';

export type UsersView = Readonly<{ screen: 'directory' | 'details'; query: string; by: UsersSearchBy; rows: ManagedUser[];
  cursor: string | null; refine: boolean; searched: boolean; waiting: boolean; loading: boolean; loadingMore: boolean;
  detail: ManagedUserDetails | null; detailId: string | null; error: AdminErrorCode | null; retryAt: number; retryStartedAt: number }>;
type Dependencies = { session: ReturnType<typeof createControlCenterSession>; api: typeof controlCenterApi;
  now?: () => number; timer?: typeof setTimeout; clearTimer?: typeof clearTimeout };
const empty = (): UsersView => Object.freeze({ screen: 'directory', query: '', by: 'nickname', rows: [], cursor: null, refine: false,
  searched: false, waiting: false, loading: false, loadingMore: false, detail: null, detailId: null, error: null, retryAt: 0, retryStartedAt: 0 });
export function usersQueryValid(query: string, by: UsersSearchBy) {
  const q = query.trim();
  const length = Array.from(q).length;
  return length <= 160 && (by === 'id' ? managedUserId(q) : length >= 2 && length <= 80 && !/[\u0000-\u001f\u007f-\u009f\ud800-\udfff]/u.test(q));
}

// In-memory directory only; the existing session owns credentials, revocation and account isolation.
export function createUsersManagement(deps: Dependencies) {
  let state = empty(), generation = 0, read = 0, pageCount = 0;
  let scheduled: ReturnType<typeof setTimeout> | undefined, abort: AbortController | undefined;
  const now = deps.now || Date.now, timer = deps.timer || setTimeout, clear = deps.clearTimer || clearTimeout, listeners = new Set<() => void>();
  const emit = (patch: Partial<UsersView>) => { state = Object.freeze({ ...state, ...patch }); listeners.forEach(fn => fn()); };
  const cancel = () => { read++; abort?.abort(); abort = undefined; if (scheduled !== undefined) clear(scheduled); scheduled = undefined; };
  const reset = () => { cancel(); generation++; pageCount = 0; state = empty(); listeners.forEach(fn => fn()); };
  let sessionEpoch = deps.session.getState().epoch;
  deps.session.subscribe(() => {
    const next = deps.session.getState();
    if (next.epoch !== sessionEpoch || !deps.session.hasUsersAccess()) { sessionEpoch = next.epoch; reset(); }
  });
  const valid = (epoch: number, ticket: number) => epoch === generation && ticket === read && deps.session.hasUsersAccess();
  const failure = (e: unknown) => {
    const error = e instanceof ControlCenterError ? e : new ControlCenterError(0, 'network_error');
    const observed = now();
    emit({ error: error.code, retryAt: error.status === 429 ? observed + Math.max(1, error.retryAfter || 60) * 1000 : 0, retryStartedAt: observed });
  };
  const load = async (more = false) => {
    if (!deps.session.hasUsersAccess() || state.screen !== 'directory' || state.retryAt > now() || !usersQueryValid(state.query, state.by) ||
      more && (state.loading || state.loadingMore || !state.cursor || pageCount >= 10)) { if (state.waiting) emit({ waiting: false }); return; }
    const q = state.query.trim(), by = state.by, cursor = more ? state.cursor : null;
    cancel(); abort = new AbortController(); const signal = abort.signal, epoch = generation, ticket = read;
    emit({ loading: !more, loadingMore: more, waiting: false, error: null });
    try {
      const page = await deps.session.perform((ctx, grant, effective) => deps.api.usersSearch(ctx, grant, q, by, cursor, effective), signal, 'users.search');
      if (!valid(epoch, ticket)) return;
      pageCount = more ? pageCount + 1 : 1;
      const rows = more ? [...state.rows] : [], seen = new Set(rows.map(row => row.id));
      for (const row of page.users) if (!seen.has(row.id)) { rows.push(row); seen.add(row.id); }
      emit({ rows, cursor: pageCount < 10 ? page.next_cursor : null, refine: page.refine_search || pageCount >= 10 && Boolean(page.next_cursor), searched: true, retryAt: 0 });
    } catch (e) { if (valid(epoch, ticket)) failure(e); }
    finally { if (valid(epoch, ticket)) emit({ loading: false, loadingMore: false }); }
  };
  const search = (query: string, by: UsersSearchBy = state.by) => {
    if (!deps.session.hasUsersAccess() || state.screen !== 'directory') return;
    cancel(); pageCount = 0;
    // Changed query cannot retain rows from an unrelated result set. Rate cooldown survives typing.
    emit({ query: Array.from(query).slice(0, 160).join(''), by, rows: [], cursor: null, searched: false, refine: false, loading: false, loadingMore: false, error: null,
      waiting: usersQueryValid(query, by) && state.retryAt <= now() });
    if (state.waiting) scheduled = timer(() => { scheduled = undefined; void load(); }, 450);
  };
  const detail = async (id: string) => {
    if (!deps.session.hasUsersAccess() || !managedUserId(id) || state.retryAt > now()) return;
    cancel(); abort = new AbortController(); const signal = abort.signal, epoch = generation, ticket = read;
    emit({ screen: 'details', detailId: id, detail: null, loading: true, loadingMore: false, waiting: false, error: null });
    try {
      const row = await deps.session.perform((ctx, grant, effective) => deps.api.userDetails(ctx, grant, id, effective), signal, 'users.view_details');
      if (valid(epoch, ticket)) emit({ detail: row, retryAt: 0 });
    } catch (e) { if (valid(epoch, ticket)) failure(e); }
    finally { if (valid(epoch, ticket)) emit({ loading: false }); }
  };
  return { getState: () => state, subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    search, load, detail, close: reset,
    refresh: () => state.screen === 'details' && state.detailId ? detail(state.detailId) : load(),
    back: () => { if (state.screen !== 'details') return false; cancel(); emit({ screen: 'directory', detailId: null, detail: null, loading: false, loadingMore: false, waiting: false, error: null }); return true; },
  };
}
