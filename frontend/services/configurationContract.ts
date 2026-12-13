export const configurationKeys = ['users_directory', 'audit_journal', 'system_monitoring'] as const;
export type ConfigurationKey = typeof configurationKeys[number];
export const configurationReasons = ['operational_change', 'maintenance', 'restore_previous'] as const;
export type ConfigurationReason = typeof configurationReasons[number];
export type ConfigurationValues = Record<ConfigurationKey, boolean>;
export type ConfigurationRevision = { schema_version: 1; version: number; base_version: number; values: ConfigurationValues;
  operation_id: string; changed_at: string; changed_by: string; reason: ConfigurationReason };
export type ConfigurationView = { contract_version: 1; state: 'ready' | 'uninitialized'; initialization_operation_id: string;
  current: ConfigurationRevision | null; read_contract: 'admission_snapshot'; catalog: { key: ConfigurationKey; type: 'boolean'; stored: boolean | null;
    default: true; operational_enabled: boolean; effective: boolean; state: 'uninitialized' | 'unavailable' | 'applied'; consumer: ConfigurationKey; editable: boolean }[];
  readonly: Record<'session_ttl_seconds' | 'reauth_attempt_limit' | 'reauth_window_seconds' | 'admin_body_limit_bytes' | 'image_max_bytes' | 'media_max_bytes' | 'voice_max_bytes', number>;
  unavailable: string[] };
export type ConfigurationUpdate = { operation_id: string; expected_version: number; reason: ConfigurationReason; confirmed: true; changes: Partial<ConfigurationValues> };
export type ConfigurationRollback = Omit<ConfigurationUpdate, 'changes'> & { target_version: number };
export type ConfigurationReceipt = { contract_version: 1; result: 'applied'; revision: ConfigurationRevision; replayed: boolean };
export type ConfigurationHistory = { contract_version: 1; items: ConfigurationRevision[]; next_before: number | null };
export const configurationUuid = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/;
const invalid = (): never => { throw Error('Invalid configuration DTO'); };
const obj = (v: any) => v && typeof v === 'object' && !Array.isArray(v);
const exact = (v: any, keys: string[]) => obj(v) && Object.keys(v).length === keys.length && keys.every(key => Object.hasOwn(v, key));
const integer = (v: any, min = 0): number => Number.isSafeInteger(v) && v >= min && v <= 2147483647 ? v : invalid();
const uuid = (v: any): string => typeof v === 'string' && configurationUuid.test(v) ? v : invalid();
export function parseConfigurationValues(v: any): ConfigurationValues {
  if (!exact(v, [...configurationKeys]) || configurationKeys.some(key => typeof v[key] !== 'boolean')) return invalid();
  return { users_directory: v.users_directory, audit_journal: v.audit_journal, system_monitoring: v.system_monitoring };
}
export function parseConfigurationRevision(v: any): ConfigurationRevision {
  if (!exact(v, ['schema_version', 'version', 'base_version', 'values', 'operation_id', 'changed_at', 'changed_by', 'reason']) ||
    v.schema_version !== 1 || integer(v.version, 1) !== integer(v.base_version) + 1 || !configurationReasons.includes(v.reason) ||
    typeof v.changed_at !== 'string' || !/(?:Z|\+00:00)$/.test(v.changed_at) || !Number.isFinite(Date.parse(v.changed_at)) ||
    typeof v.changed_by !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(v.changed_by)) return invalid();
  return { schema_version: 1, version: v.version, base_version: v.base_version, values: parseConfigurationValues(v.values),
    operation_id: uuid(v.operation_id), changed_at: v.changed_at, changed_by: v.changed_by, reason: v.reason };
}
export function parseConfiguration(v: any): ConfigurationView {
  if (!exact(v, ['contract_version', 'state', 'initialization_operation_id', 'current', 'catalog', 'read_contract', 'readonly', 'unavailable']) ||
    v.contract_version !== 1 || !['ready', 'uninitialized'].includes(v.state) || v.read_contract !== 'admission_snapshot' ||
    !Array.isArray(v.catalog) || v.catalog.length !== 3 || new Set(v.catalog.map((r: any) => r?.key)).size !== 3 ||
    !Array.isArray(v.unavailable) || v.unavailable.length > 12 || v.unavailable.some((s: any) => typeof s !== 'string' || !/^[a-z_]{1,40}$/.test(s))) return invalid();
  const current = v.current === null ? null : parseConfigurationRevision(v.current);
  if ((v.state === 'ready') !== Boolean(current)) return invalid();
  const catalog = v.catalog.map((r: any) => {
    if (!exact(r, ['key', 'type', 'stored', 'default', 'operational_enabled', 'effective', 'state', 'consumer', 'editable']) ||
      !configurationKeys.includes(r.key) || r.consumer !== r.key || r.type !== 'boolean' || r.default !== true ||
      typeof r.operational_enabled !== 'boolean' || typeof r.effective !== 'boolean' || typeof r.editable !== 'boolean' ||
      r.stored !== null && typeof r.stored !== 'boolean' || !['uninitialized', 'unavailable', 'applied'].includes(r.state) ||
      r.stored !== (current ? current.values[r.key as ConfigurationKey] : null) ||
      r.effective !== Boolean(current && r.stored && r.operational_enabled) || r.editable !== Boolean(current) ||
      r.state !== (!current ? 'uninitialized' : r.operational_enabled ? 'applied' : 'unavailable')) return invalid();
    return { ...r };
  });
  const fields = ['session_ttl_seconds', 'reauth_attempt_limit', 'reauth_window_seconds', 'admin_body_limit_bytes', 'image_max_bytes', 'media_max_bytes', 'voice_max_bytes'];
  if (!exact(v.readonly, fields) || fields.some(key => !Number.isSafeInteger(v.readonly[key]) || v.readonly[key] <= 0)) return invalid();
  return { contract_version: 1, state: v.state, initialization_operation_id: uuid(v.initialization_operation_id), current,
    catalog, readonly: { ...v.readonly }, unavailable: [...v.unavailable], read_contract: 'admission_snapshot' };
}
export function parseConfigurationReceipt(v: any): ConfigurationReceipt {
  if (!exact(v, ['contract_version', 'result', 'revision', 'replayed']) || v.contract_version !== 1 || v.result !== 'applied' || typeof v.replayed !== 'boolean') return invalid();
  return { contract_version: 1, result: 'applied', revision: parseConfigurationRevision(v.revision), replayed: v.replayed };
}
export function parseConfigurationHistory(v: any): ConfigurationHistory {
  if (!exact(v, ['contract_version', 'items', 'next_before']) || v.contract_version !== 1 || !Array.isArray(v.items) || v.items.length > 20) return invalid();
  const items = v.items.map(parseConfigurationRevision);
  if (items.some((r: ConfigurationRevision, i: number) => i > 0 && items[i - 1].version <= r.version) ||
      v.next_before !== null && (integer(v.next_before, 1) !== items.at(-1)?.version || items.length !== 20)) return invalid();
  return { contract_version: 1, items, next_before: v.next_before };
}
