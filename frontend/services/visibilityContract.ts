export type VisibilityRead = { contract_version: 1; subject_id: string; version: number; hidden: boolean; personal_discoverable: boolean; effective_discoverable: boolean; owner_protected: boolean };
export type VisibilityBody = { operation_id: string; expected_version: number; hidden: boolean; reason: string; confirmed: true };
export type VisibilityReceipt = { contract_version: 1; operation_id: string; changed_at: string; subject_id: string; version: number; before_hidden: boolean; hidden: boolean; reason: string; replayed: boolean };
export type VisibilityHistory = { contract_version: 1; items: VisibilityReceipt[]; next_before: number | null };
const invalid = (): never => { throw Error('Invalid visibility DTO'); };
const exact = (v: any, keys: string[]) => v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k));
const num = (v: any) => Number.isSafeInteger(v) && v >= 0 && v < 2147483647;
const id = (v: any) => typeof v === 'string' && /^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,127}$/.test(v);
export function parseVisibility(v: any): VisibilityRead {
  if (!exact(v, ['contract_version','subject_id','version','hidden','personal_discoverable','effective_discoverable','owner_protected']) || v.contract_version !== 1 ||
    !id(v.subject_id) || !num(v.version) || ['hidden','personal_discoverable','effective_discoverable','owner_protected'].some(k => typeof v[k] !== 'boolean') ||
    v.effective_discoverable !== (v.personal_discoverable && !v.hidden)) return invalid();
  return { ...v };
}
export function parseVisibilityReceipt(v: any): VisibilityReceipt {
  if (!exact(v, ['contract_version','operation_id','changed_at','subject_id','version','before_hidden','hidden','reason','replayed']) || v.contract_version !== 1 ||
    !id(v.subject_id) || !num(v.version) || v.version < 1 || typeof v.operation_id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v.operation_id) ||
    typeof v.changed_at !== 'string' || !/(Z|\+00:00)$/.test(v.changed_at) || !Number.isFinite(Date.parse(v.changed_at)) ||
    ['hidden','before_hidden','replayed'].some(k => typeof v[k] !== 'boolean') || typeof v.reason !== 'string' || v.reason.length > 500 || v.reason.trim().length < 3) return invalid();
  return { ...v };
}
export function parseVisibilityHistory(v: any): VisibilityHistory {
  if (!exact(v, ['contract_version','items','next_before']) || v.contract_version !== 1 || !Array.isArray(v.items) || v.items.length > 20) return invalid();
  const items = v.items.map(parseVisibilityReceipt);
  if (items.some((row: VisibilityReceipt, i: number) => i > 0 && row.version >= items[i - 1].version) ||
      v.next_before !== null && (!num(v.next_before) || v.next_before !== items.at(-1)?.version || items.length !== 20)) return invalid();
  return { contract_version: 1, items, next_before: v.next_before };
}
