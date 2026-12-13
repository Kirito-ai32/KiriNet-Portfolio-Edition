export type MonitoringState = 'healthy' | 'degraded' | 'unavailable' | 'unknown';
export type MonitoringSnapshot = { checked_at: string; scope: 'this_backend_request'; state: MonitoringState;
  components: { name: 'backend' | 'mongodb' | 'websocket' | 'push' | 'media_storage'; state: MonitoringState;
    observation: 'request_served' | 'ping_succeeded' | 'probe_failed' | 'not_instrumented' | 'non_mongodb_store' }[];
  modules: { name: string; implemented: boolean; enabled: boolean; permitted: boolean; available: boolean }[];
  metrics: 'not_instrumented'; recent_errors: 'not_instrumented'; coverage: 'partial' };
const fail = (): never => { throw Error('Invalid monitoring DTO'); };
export function parseMonitoring(v: any): MonitoringSnapshot {
  const states = ['healthy', 'degraded', 'unavailable', 'unknown'];
  if (!v || v.scope !== 'this_backend_request' || !states.includes(v.state) || v.state === 'healthy' || v.coverage !== 'partial' || v.metrics !== 'not_instrumented' || v.recent_errors !== 'not_instrumented' ||
    typeof v.checked_at !== 'string' || v.checked_at.length > 40 || !/(Z|\+00:00)$/.test(v.checked_at) || !Number.isFinite(Date.parse(v.checked_at)) ||
    !Array.isArray(v.components) || v.components.length !== 5 || new Set(v.components.map((c: any) => c?.name)).size !== 5 || !Array.isArray(v.modules) || v.modules.length > 16 ||
    new Set(v.modules.map((m: any) => m?.name)).size !== v.modules.length) return fail();
  const components = v.components.map((c: any) => {
    if (!c || !['backend', 'mongodb', 'websocket', 'push', 'media_storage'].includes(c.name) || !states.includes(c.state) ||
      !['request_served', 'ping_succeeded', 'probe_failed', 'not_instrumented', 'non_mongodb_store'].includes(c.observation) ||
      c.observation === 'not_instrumented' && c.state !== 'unknown' || c.state === 'healthy' && !['request_served', 'ping_succeeded'].includes(c.observation)) return fail();
    return { name: c.name, state: c.state, observation: c.observation };
  });
  const modules = v.modules.map((m: any) => {
    if (!m || typeof m.name !== 'string' || !/^[a-z_]{1,48}$/.test(m.name) || !['implemented', 'enabled', 'permitted', 'available'].every(k => typeof m[k] === 'boolean')) return fail();
    return { name: m.name, implemented: m.implemented, enabled: m.enabled, permitted: m.permitted, available: m.available };
  });
  return { checked_at: v.checked_at, scope: 'this_backend_request', state: v.state, components, modules, metrics: 'not_instrumented', recent_errors: 'not_instrumented', coverage: 'partial' };
}
