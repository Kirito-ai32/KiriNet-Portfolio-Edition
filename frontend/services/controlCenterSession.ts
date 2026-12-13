import { adminCan, adminEligible, adminExpiry, adminStudioAvailable, adminUsersAvailable, adminModerationAvailable, adminAuditAvailable, adminSecurityAvailable, adminMonitoringAvailable, adminConfigurationAvailable, adminRolesAvailable, ControlCenterError } from './controlCenter';
import type { AdminCapabilities, AdminContext, AdminErrorCode, AdminGrant, AdminStatus, controlCenterApi } from './controlCenter';

export type AdminPhase = 'idle' | 'checking' | 'confirmation' | 'active' | 'expired' | 'denied' | 'unavailable' | 'error';
export type AdminView = Readonly<{ phase: AdminPhase; entryVisible: boolean; busy: boolean; epoch: number;
  capabilities: AdminCapabilities | null; status: AdminStatus | null; error: AdminErrorCode | null; expiresAt: string | null; retryAt: number }>;
type Issuance = { context: AdminContext; id: string; revokeId: string };
type PrivateGrant = Issuance & { token: string; expires: number; expiresAt: string };
type Dependencies = { context: () => AdminContext | null; api: typeof controlCenterApi; uuid: () => string;
  now?: () => number; timer?: typeof setTimeout; clearTimer?: typeof clearTimeout };
const same = (a: AdminContext | null, b: AdminContext | null) => a === null && b === null || Boolean(a && b && a.userId === b.userId && a.revision === b.revision && a.token === b.token);

// No persistence, React state or public snapshot contains the grant/password/bearer.
export function createControlCenterSession(deps: Dependencies) {
  const now = deps.now || Date.now, timer = deps.timer || setTimeout, clear = deps.clearTimer || clearTimeout;
  const listeners = new Set<() => void>();
  let context = deps.context(), generation = 0, entryGeneration = 0;
  let grant: PrivateGrant | null = null, pending: Issuance | null = null, timeout: ReturnType<typeof setTimeout> | undefined;
  let abort: AbortController | null = null, entryAbort: AbortController | null = null, validating = false;
  const operations = new Set<AbortController>();
  let state: AdminView = Object.freeze({ phase: 'idle', entryVisible: false, busy: false, epoch: 0, capabilities: null, status: null, error: null, expiresAt: null, retryAt: 0 });
  const publish = (patch: Partial<AdminView>) => { state = Object.freeze({ ...state, ...patch }); listeners.forEach(fn => fn()); };
  const current = (ticket: number, owner: AdminContext) => ticket === generation && same(owner, deps.context());
  const cleanup = (value: Issuance | null) => { if (value) void deps.api.revoke(value.context, value.id, value.revokeId).catch(() => { /* Best effort only; local access is already erased. Server TTL remains authoritative. */ }); };
  const reset = (phase: AdminPhase, error: AdminErrorCode | null = null, revokeRemote = true) => {
    generation++; abort?.abort(); abort = null; validating = false;
    operations.forEach(controller => controller.abort()); operations.clear();
    if (timeout) clear(timeout); timeout = undefined;
    const old = grant || pending; grant = null; pending = null;
    publish({ phase, busy: false, epoch: generation, capabilities: null, status: null, error, expiresAt: null, retryAt: 0, entryVisible: false });
    if (revokeRemote) cleanup(old);
  };
  const syncAuth = () => {
    const next = deps.context();
    if (!same(context, next)) {
      context = next; entryGeneration++; entryAbort?.abort();
      reset(next ? 'expired' : 'denied', next ? 'security_context_changed' : 'authentication_required');
    }
  };
  const failure = (error: unknown, confirmation = false) => {
    const known = error instanceof ControlCenterError ? error : new ControlCenterError(0, 'network_error');
    const retryAt = known.status === 429 ? now() + Math.max(1, known.retryAfter || 300) * 1000 : 0;
    const phase: AdminPhase = known.code === 'reauthentication_failed' && confirmation || known.status === 429 && confirmation ? 'confirmation'
      : known.status === 401 || known.code === 'operation_expired' || known.code === 'security_context_changed' ? 'expired'
        : known.status === 403 ? 'denied' : known.status === 404 ? 'unavailable' : 'error';
    reset(phase, known.code); if (retryAt) publish({ retryAt });
  };
  const authorized = () => Boolean(grant && state.phase === 'active' && same(grant.context, deps.context()) && grant.expires > now() && adminCan(state.capabilities, 'control_center.access'));
  const verify = async (ticket: number, active: PrivateGrant, signal: AbortSignal) => {
    const caps = await deps.api.capabilities(active.context, active.token, signal);
    if (!current(ticket, active.context) || grant !== active) return;
    if (!adminEligible(caps)) throw new ControlCenterError(403, 'not_permitted');
    const serverExpires = adminExpiry(caps.elevation.expires_at);
    if (!caps.elevation.active || caps.elevation.state !== 'active' || caps.requires_reauthentication || !adminCan(caps, 'control_center.access') || !Number.isFinite(serverExpires) || serverExpires <= now()) throw new ControlCenterError(401, 'elevation_required');
    // Revalidation can shorten access, never renew it from a later response.
    active.expires = Math.min(active.expires, serverExpires);
    active.expiresAt = new Date(active.expires).toISOString();
    const status = adminCan(caps, 'system.status.read') ? await deps.api.status(active.context, active.token, signal) : null;
    if (!current(ticket, active.context) || grant !== active) return;
    if (status && !status.flags.control_center) throw new ControlCenterError(404, 'not_available');
    if (active.expires <= now()) throw new ControlCenterError(401, 'elevation_required');
    if (timeout) clear(timeout);
    timeout = timer(() => { if (grant === active) reset('expired', 'elevation_required'); }, Math.max(1, active.expires - now()));
    publish({ phase: 'active', busy: false, capabilities: caps, status, error: null, expiresAt: active.expiresAt, retryAt: 0 });
  };
  return {
    getState: () => state,
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    hasAccess: authorized,
    hasStudioAccess: () => authorized() && adminStudioAvailable(state.capabilities),
    hasUsersAccess: () => authorized() && adminUsersAvailable(state.capabilities),
    hasModerationAccess: () => authorized() && adminModerationAvailable(state.capabilities),
    hasAuditAccess: () => authorized() && adminAuditAvailable(state.capabilities),
    hasSecurityAccess: () => authorized() && adminSecurityAvailable(state.capabilities),
    hasMonitoringAccess: () => authorized() && adminMonitoringAvailable(state.capabilities),
    hasConfigurationAccess: () => authorized() && adminConfigurationAvailable(state.capabilities),
    hasRolesAccess: () => authorized() && adminRolesAvailable(state.capabilities),
    hasRoleWriteAccess: () => authorized() && adminRolesAvailable(state.capabilities) && adminCan(state.capabilities, 'roles.manage'),
    endOwn: async (expectedEpoch: number): Promise<{ outcome: 'revoked' | 'unconfirmed' | 'stale'; epoch: number }> => {
      syncAuth(); const active = grant;
      if (expectedEpoch !== generation || !active || !authorized() || !adminSecurityAvailable(state.capabilities) || !adminCan(state.capabilities, 'security.manage_own_session')) return { outcome: 'stale', epoch: generation };
      // Erase locally before IO; reuse the same revocation operation, never a second engine.
      reset('idle', null, false); const retiredEpoch = generation;
      try { await deps.api.revoke(active.context, active.id, active.revokeId); return { outcome: 'revoked', epoch: retiredEpoch }; }
      catch { return { outcome: 'unconfirmed', epoch: retiredEpoch }; }
    },
    perform: async <T,>(work: (context: AdminContext, elevated: string, signal: AbortSignal) => Promise<T>, signal?: AbortSignal,
      capability: 'updates.manage' | 'users.search' | 'users.view_details' | 'moderation.view' | 'moderation.audit_view' | 'moderation.review' | 'moderation.resolve' | 'audit.view' | 'audit.view_details' | 'security.view' | 'monitoring.view' | 'monitoring.view_details' | 'sanctions.view' | 'sanctions.issue_warning' | 'sanctions.restrict_messaging' | 'sanctions.suspend_account' | 'sanctions.permanent_ban' | 'sanctions.revoke' | 'system.settings.manage' | 'roles.read' | 'roles.manage' = 'updates.manage'): Promise<T> => {
      syncAuth(); const active = grant, ticket = generation;
      const permitted = () => capability.startsWith('sanctions.') ? adminModerationAvailable(state.capabilities) && adminCan(state.capabilities, capability) : capability.startsWith('monitoring.') ? adminMonitoringAvailable(state.capabilities) && adminCan(state.capabilities, capability) : capability.startsWith('audit.') ? adminAuditAvailable(state.capabilities) && adminCan(state.capabilities, capability) :
        capability.startsWith('roles.') ? adminRolesAvailable(state.capabilities) && adminCan(state.capabilities, capability) :
        capability === 'system.settings.manage' ? adminConfigurationAvailable(state.capabilities) :
        capability === 'security.view' ? adminSecurityAvailable(state.capabilities) : capability === 'updates.manage' ? adminStudioAvailable(state.capabilities) :
        (capability.startsWith('moderation.') ? adminModerationAvailable(state.capabilities) : adminUsersAvailable(state.capabilities)) && adminCan(state.capabilities, capability);
      if (!active || !authorized() || !permitted()) throw new ControlCenterError(401, 'elevation_required');
      const controller = new AbortController(), cancel = () => controller.abort();
      operations.add(controller); signal?.addEventListener('abort', cancel, { once: true });
      if (signal?.aborted) cancel();
      try {
        if (controller.signal.aborted) throw new ControlCenterError(0, 'network_error');
        const result = await work(active.context, active.token, controller.signal);
        if (controller.signal.aborted) throw new ControlCenterError(0, 'network_error');
        if (!current(ticket, active.context) || grant !== active || !authorized() || !permitted()) throw new ControlCenterError(401, 'elevation_required');
        return result;
      } catch (error) {
        if (current(ticket, active.context) && grant === active && error instanceof ControlCenterError &&
          (error.status === 401 || error.status === 403 || ['not_available', 'module_not_available'].includes(error.code))) failure(error);
        throw error;
      } finally { operations.delete(controller); signal?.removeEventListener('abort', cancel); }
    },
    syncAuth,
    cancelProbe: () => { entryGeneration++; entryAbort?.abort(); entryAbort = null; publish({ entryVisible: false }); },
    probe: async () => {
      syncAuth(); const owner = deps.context(), ticket = ++entryGeneration;
      entryAbort?.abort(); entryAbort = new AbortController(); publish({ entryVisible: false });
      if (!owner) return;
      try {
        const caps = await deps.api.capabilities(owner, undefined, entryAbort.signal);
        if (ticket === entryGeneration && same(owner, deps.context())) publish({ entryVisible: adminEligible(caps) });
      } catch { if (ticket === entryGeneration && same(owner, deps.context())) publish({ entryVisible: false }); }
    },
    enter: async () => {
      syncAuth(); reset('checking'); const owner = deps.context(), ticket = generation;
      if (!owner) { reset('denied', 'authentication_required'); return; }
      abort = new AbortController();
      try {
        const caps = await deps.api.capabilities(owner, undefined, abort.signal);
        if (!current(ticket, owner)) return;
        if (!adminEligible(caps)) throw new ControlCenterError(403, 'not_permitted');
        publish({ phase: 'confirmation', capabilities: caps, busy: false, error: null });
      } catch (error) { if (current(ticket, owner)) failure(error); }
    },
    reauthenticate: async (password: string) => {
      syncAuth(); const owner = deps.context(), ticket = generation;
      if (!owner || state.phase !== 'confirmation' || state.busy || state.retryAt > now() || !password) return;
      const issuance = { context: owner, id: deps.uuid(), revokeId: deps.uuid() };
      pending = issuance; abort = new AbortController(); publish({ busy: true, error: null });
      try {
        const response: AdminGrant = await deps.api.create(owner, issuance.id, password, abort.signal);
        if (!current(ticket, owner)) { cleanup(issuance); return; }
        const expires = Math.min(adminExpiry(response.expires_at), now() + response.ttl_seconds * 1000);
        if (response.session_id !== issuance.id || !Number.isFinite(expires) || expires <= now()) throw new ControlCenterError(502, 'invalid_response');
        grant = { ...issuance, token: response.session_token, expires, expiresAt: response.expires_at };
        pending = null;
        await verify(ticket, grant, abort.signal);
      } catch (error) { if (current(ticket, owner)) failure(error, true); }
    },
    revalidate: async () => {
      syncAuth(); const active = grant, ticket = generation;
      if (!active || state.phase !== 'active' || validating) return;
      if (active.expires <= now()) { reset('expired', 'elevation_required'); return; }
      validating = true; abort = new AbortController(); publish({ busy: true });
      try { await verify(ticket, active, abort.signal); }
      catch (error) { if (current(ticket, active.context) && grant === active) failure(error); }
      finally { if (current(ticket, active.context)) validating = false; }
    },
    leave: () => { entryGeneration++; entryAbort?.abort(); reset('idle'); },
    suspend: () => { entryGeneration++; entryAbort?.abort(); reset('expired', 'elevation_required'); },
  };
}
