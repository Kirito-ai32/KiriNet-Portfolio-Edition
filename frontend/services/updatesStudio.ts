import { ControlCenterError } from './controlCenter';
import type { AdminContext, AdminErrorCode, controlCenterApi } from './controlCenter';
import type { createControlCenterSession } from './controlCenterSession';
import { studioMediaRef } from './updatesStudioContract';
import type { Publication, StudioBody, StudioCursor, StudioDelivery, StudioKind } from './updatesStudioContract';

export type StudioAsset = { uri: string; kind: 'image' | 'video'; name: string; mime?: string; width?: number; height?: number; duration?: number };
export type StudioMedia = StudioAsset & { uploadId: string; phase: 'selected' | 'uploading' | 'ready' | 'failed'; ref?: string; progress?: number };
export type StudioDraft = { target: string | null; kind: StudioKind; content: string; baseline: string; version: number; media: StudioMedia | null };
export type StudioError = AdminErrorCode | 'media_error' | 'media_permission' | 'resolve_pending';
export type StudioView = Readonly<{ screen: 'publications' | 'details' | 'editor' | 'preview'; channel: boolean; loading: boolean; loadingMore: boolean;
  rows: Publication[]; cursor: StudioCursor | null; detail: Publication | null; draft: StudioDraft | null; conflict: Publication | null;
  conflictMissing: boolean; busy: boolean; selecting: boolean; uncertain: boolean; error: StudioError | null; delivery: StudioDelivery | null;
  confirm: 'discard' | 'delete' | null; retryAt: number }>;
type Session = ReturnType<typeof createControlCenterSession>;
type Operation = { method: 'POST' | 'PATCH' | 'DELETE'; target: string | null; body: StudioBody };
type Dependencies = { session: Session; api: typeof controlCenterApi; uuid: () => string; now?: () => number;
  cleanupMedia?: (id?: string) => void;
  pick: (kind: 'image' | 'video') => Promise<StudioAsset | null>;
  upload: (token: string, media: StudioMedia, signal: AbortSignal, progress: (sent: number, total: number) => void) => Promise<{ media_url: string }> };
const empty = (): StudioView => Object.freeze({ screen: 'publications', channel: false, loading: false, loadingMore: false, rows: [], cursor: null,
  detail: null, draft: null, conflict: null, conflictMissing: false, busy: false, selecting: false, uncertain: false, error: null, delivery: null, confirm: null, retryAt: 0 });

// Ephemeral UI data only. No Outbox, persistence, independent auth or delivery engine.
export function createUpdatesStudio(deps: Dependencies) {
  let state = empty(), generation = 0, readTicket = 0, mediaTicket = 0, pageTicket = 0, operation: Operation | null = null;
  let uploadAbort: AbortController | null = null, detailId: string | null = null;
  const listeners = new Set<() => void>(), now = deps.now || Date.now;
  const emit = (patch: Partial<StudioView>) => { state = Object.freeze({ ...state, ...patch }); listeners.forEach(fn => fn()); };
  const valid = (epoch: number) => epoch === generation && deps.session.hasStudioAccess();
  const reset = () => { generation++; readTicket++; mediaTicket++; pageTicket++; uploadAbort?.abort(); uploadAbort = null; detailId = null; operation = null; deps.cleanupMedia?.(); state = empty(); listeners.forEach(fn => fn()); };
  let sessionEpoch = deps.session.getState().epoch;
  deps.session.subscribe(() => {
    const next = deps.session.getState();
    if (next.epoch !== sessionEpoch || !deps.session.hasStudioAccess()) { sessionEpoch = next.epoch; reset(); }
  });
  const error = (value: unknown): AdminErrorCode => value instanceof ControlCenterError ? value.code : 'network_error';
  const perform = <T,>(work: (context: AdminContext, grant: string, signal: AbortSignal) => Promise<T>, signal?: AbortSignal) => deps.session.perform(work, signal);
  const put = (row: Publication) => {
    const index = state.rows.findIndex(item => item.message_id === row.message_id);
    const rows = [...state.rows]; if (index < 0) rows.unshift(row); else rows[index] = row;
    return rows;
  };
  const locked = () => !deps.session.hasStudioAccess() || state.busy || Boolean(operation) || state.selecting || state.draft?.media?.phase === 'uploading';
  const dirty = () => Boolean(state.draft && (state.draft.content !== state.draft.baseline || !state.draft.target && state.draft.media));
  const load = async (more = false) => {
    if (!deps.session.hasStudioAccess() || state.busy || more && (state.loading || state.loadingMore || !state.cursor)) return;
    const epoch = generation, ticket = ++pageTicket, cursor = more ? state.cursor : null;
    emit({ loading: !more, loadingMore: more, error: null });
    try {
      const channel = await perform((context, grant, signal) => deps.api.studioChannels(context, grant, signal));
      if (!valid(epoch) || ticket !== pageTicket) return;
      if (!channel) { emit({ channel: false, rows: [], cursor: null, error: 'official_channel_not_found' }); return; }
      const page = await perform((context, grant, signal) => deps.api.studioPublications(context, grant, cursor, signal));
      if (!valid(epoch) || ticket !== pageTicket) return;
      const seen = new Set((more ? state.rows : []).map(row => row.message_id));
      emit({ channel: true, rows: more ? [...state.rows, ...page.publications.filter(row => !seen.has(row.message_id))] : page.publications, cursor: page.next_cursor });
    } catch (e) { if (valid(epoch) && ticket === pageTicket) emit({ error: error(e) }); }
    finally { if (valid(epoch) && ticket === pageTicket) emit({ loading: false, loadingMore: false }); }
  };
  const detail = async (id: string) => {
    if (locked()) return;
    const epoch = generation, ticket = ++readTicket;
    detailId = id;
    emit({ screen: 'details', detail: null, loading: true, error: null, delivery: null, draft: null, conflict: null, conflictMissing: false });
    try {
      const row = await perform((context, grant, signal) => deps.api.studioPublication(context, grant, id, signal));
      if (valid(epoch) && ticket === readTicket) emit({ detail: row });
    } catch (e) { if (valid(epoch) && ticket === readTicket) emit({ error: error(e) }); }
    finally { if (valid(epoch) && ticket === readTicket) emit({ loading: false }); }
  };
  const resolveConflict = async (op: Operation, epoch: number) => {
    if (!op.target) return;
    try {
      const row = await perform((context, grant, signal) => deps.api.studioPublication(context, grant, op.target!, signal));
      if (valid(epoch)) emit({ conflict: row, conflictMissing: false, detail: row, rows: put(row) });
    } catch (e) {
      if (valid(epoch)) emit({ conflictMissing: true, error: error(e), ...(e instanceof ControlCenterError && e.status === 404 ?
        { detail: null, rows: state.rows.filter(row => row.message_id !== op.target) } : {}) });
    }
  };
  const run = async () => {
    if (!operation || state.busy || !deps.session.hasStudioAccess() || state.retryAt > now()) return;
    const op = operation, epoch = generation; pageTicket++; readTicket++;
    emit({ busy: true, loading: false, loadingMore: false, error: null, confirm: null, delivery: null, conflict: null, conflictMissing: false });
    try {
      const row = await perform((context, grant, signal) => deps.api.studioMutate(context, grant, op.method, op.target, op.body, signal));
      if (!valid(epoch) || operation !== op) return;
      operation = null;
      detailId = row.message_id;
      deps.cleanupMedia?.();
      emit({ detail: row, rows: put(row), draft: null, screen: 'details', uncertain: false, conflict: null, conflictMissing: false, delivery: row.delivery, retryAt: 0 });
    } catch (e) {
      if (!valid(epoch) || operation !== op) return;
      const status = e instanceof ControlCenterError ? e.status : 0;
      const uncertain = status === 0 || status >= 500;
      if (!uncertain && status !== 429) operation = null;
      emit({ uncertain: uncertain || status === 429, error: error(e), retryAt: status === 429 ? now() + Math.max(1, (e as ControlCenterError).retryAfter || 300) * 1000 : 0 });
      if (status === 409 || status === 404 && op.target) await resolveConflict(op, epoch);
    } finally { if (valid(epoch)) emit({ busy: false }); }
  };
  const validateDraft = () => {
    const d = state.draft;
    return Boolean(d && d.content.trim().length > 0 && d.content.length <= (d.kind === 'text' ? 10000 : 1000) ||
      d && !d.target && d.kind !== 'text' && d.content.length <= 1000 && d.media?.phase === 'ready');
  };
  return {
    getState: () => state,
    subscribe: (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; },
    reset, load, detail, retryDetail: () => { if (detailId) return detail(detailId); },
    needsConfirmation: () => dirty() || Boolean(operation) || state.busy || state.selecting || state.draft?.media?.phase === 'uploading',
    canSubmit: () => !locked() && validateDraft() && (!state.draft || state.draft.kind === 'text' || Boolean(state.draft.target) || state.draft.media?.phase === 'ready') && !state.conflict && !state.conflictMissing,
    create: () => {
      if (locked() || !state.channel) return;
      readTicket++;
      emit({ screen: 'editor', draft: { target: null, kind: 'text', content: '', baseline: '', version: 0, media: null }, detail: null, conflict: null, conflictMissing: false, error: null, delivery: null });
    },
    edit: () => {
      const row = state.detail?.message; if (locked() || !row || state.detail?.state !== 'published') return;
      emit({ screen: 'editor', draft: { target: row.id, kind: row.message_type, content: row.content, baseline: row.content, version: row.content_version, media: null }, conflict: null, conflictMissing: false, error: null, delivery: null });
    },
    setContent: (content: string) => { if (!locked() && state.draft && !state.conflict && !state.conflictMissing) emit({ draft: { ...state.draft, content }, error: null }); },
    preview: () => { if (!locked() && state.draft) emit({ screen: 'preview' }); },
    back: () => {
      if (state.confirm) { emit({ confirm: null }); return true; }
      if (state.busy || operation) { emit({ error: 'resolve_pending' }); return true; }
      if (state.screen === 'preview') { emit({ screen: 'editor' }); return true; }
      if (state.screen === 'editor' && dirty()) { emit({ confirm: 'discard' }); return true; }
      if (state.screen !== 'publications') {
        readTicket++; mediaTicket++; uploadAbort?.abort();
        deps.cleanupMedia?.();
        emit({ screen: state.screen === 'editor' && state.detail ? 'details' : 'publications', draft: null, loading: false, selecting: false, error: null, conflict: null, conflictMissing: false }); return true;
      }
      return false;
    },
    cancelConfirm: () => emit({ confirm: null }),
    confirmDiscard: () => {
      if (state.confirm !== 'discard' || operation || state.busy) return;
      mediaTicket++; uploadAbort?.abort();
      deps.cleanupMedia?.();
      emit({ screen: state.detail ? 'details' : 'publications', draft: null, selecting: false, confirm: null, conflict: null, conflictMissing: false, error: null });
    },
    requestDelete: () => { if (!locked() && state.detail?.message && state.detail.state === 'published') emit({ confirm: 'delete' }); },
    confirmDelete: async () => {
      const row = state.detail?.message; if (state.confirm !== 'delete' || locked() || !row) return;
      operation = { method: 'DELETE', target: row.id, body: Object.freeze({ operation_id: deps.uuid(), expected_content_version: row.content_version }) }; await run();
    },
    submit: async () => {
      if (locked() || !validateDraft() || state.conflict || state.conflictMissing) return;
      const d = state.draft!;
      if (!d.target && d.kind !== 'text' && d.media?.phase !== 'ready') return;
      operation = { method: d.target ? 'PATCH' : 'POST', target: d.target, body: Object.freeze(d.target ?
        { operation_id: deps.uuid(), content: d.content, expected_content_version: d.version } :
        { operation_id: deps.uuid(), content: d.content, message_type: d.kind, media_url: d.kind === 'text' ? null : d.media!.ref! }) };
      await run();
    },
    retry: run,
    reloadConflict: async () => {
      if (!state.draft?.target || state.busy || operation) return;
      emit({ busy: true }); const epoch = generation;
      await resolveConflict({ method: 'PATCH', target: state.draft.target, body: { operation_id: '' } }, epoch);
      if (valid(epoch)) emit({ busy: false });
    },
    useLatest: () => {
      const m = state.conflict?.message; if (locked() || !m || !state.draft || m.id !== state.draft.target) return;
      emit({ draft: { ...state.draft, content: m.content, baseline: m.content, version: m.content_version }, conflict: null, conflictMissing: false, error: null });
    },
    select: async (kind: 'image' | 'video') => {
      if (locked() || !state.draft || state.draft.target || state.conflict) return;
      const epoch = generation, ticket = ++mediaTicket; emit({ selecting: true, error: null });
      try {
        const asset = await deps.pick(kind);
        if (valid(epoch) && ticket === mediaTicket && asset && state.draft) {
          if (!/^(file:|content:|blob:)/i.test(asset.uri) || asset.kind !== kind) throw Error('Local selection required');
          deps.cleanupMedia?.(state.draft.media?.uploadId);
          emit({ draft: { ...state.draft, kind, media: { ...asset, uploadId: deps.uuid(), phase: 'selected' } } });
        }
      } catch (e) { if (valid(epoch) && ticket === mediaTicket) emit({ error: (e as { permissionDenied?: boolean })?.permissionDenied ? 'media_permission' : 'media_error' }); }
      finally { if (valid(epoch) && ticket === mediaTicket) emit({ selecting: false }); }
    },
    attach: (asset: StudioAsset) => {
      if (locked() || !state.draft || state.draft.target || state.conflict || !/^(file:|content:|blob:)/i.test(asset.uri)) return;
      deps.cleanupMedia?.(state.draft.media?.uploadId);
      emit({ draft: { ...state.draft, kind: asset.kind, media: { ...asset, uploadId: deps.uuid(), phase: 'selected' } }, error: null });
    },
    removeMedia: () => { if (!locked() && state.draft && !state.draft.target) { deps.cleanupMedia?.(state.draft.media?.uploadId); emit({ draft: { ...state.draft, kind: 'text', media: null }, error: null }); } },
    cancelUpload: () => {
      mediaTicket++; uploadAbort?.abort(); uploadAbort = null;
      if (state.draft?.media) emit({ draft: { ...state.draft, media: { ...state.draft.media, phase: 'selected', progress: undefined } } });
    },
    upload: async () => {
      const media = state.draft?.media;
      if (locked() || !media || state.draft?.target || media.phase === 'ready') return;
      const epoch = generation, ticket = ++mediaTicket; uploadAbort = new AbortController();
      emit({ error: null, draft: { ...state.draft!, media: { ...media, phase: 'uploading', progress: undefined } } });
      try {
        const result = await perform((context, _grant, signal) => deps.upload(context.token, media, signal, (sent, total) => {
          if (valid(epoch) && ticket === mediaTicket && state.draft?.media?.uploadId === media.uploadId && total > 0) emit({ draft: { ...state.draft, media: { ...state.draft.media, progress: Math.min(1, Math.max(0, sent / total)) } } });
        }), uploadAbort.signal);
        if (!studioMediaRef(result.media_url)) throw new ControlCenterError(502, 'invalid_response');
        if (valid(epoch) && ticket === mediaTicket && state.draft) emit({ draft: { ...state.draft, media: { ...media, phase: 'ready', ref: result.media_url } } });
      } catch {
        if (valid(epoch) && ticket === mediaTicket && state.draft) emit({ draft: { ...state.draft, media: { ...media, phase: 'failed' } }, error: 'media_error' });
      }
    },
  };
}
