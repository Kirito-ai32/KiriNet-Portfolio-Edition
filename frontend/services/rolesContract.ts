export const managedRoles = ['owner', 'admin', 'moderator', 'user'] as const;
export type ManagedRole = typeof managedRoles[number];
export type RoleSubject = { id: string; role: ManagedRole; version: number; auth_epoch: number; owner_protected: boolean };
export type RoleMatrix = { contract_version: 1; owner_transfer_supported: false; roles: { role: ManagedRole; capabilities: string[]; assignable: boolean }[] };
export type RoleBody = { operation_id: string; expected_role: ManagedRole; expected_version: number; expected_epoch: number;
  confirmed: true; reason: 'operational_change' | 'maintenance' | 'restore_previous'; role: Exclude<ManagedRole, 'owner'> };
export type RoleRollback = Omit<RoleBody, 'role'> & { reverts: string };
export type RoleReceipt = { contract_version: 1; operation_id: string; changed_at: string; subject_id: string; before_role: Exclude<ManagedRole, 'owner'>;
  after_role: Exclude<ManagedRole, 'owner'>; before_version: number; after_version: number; after_epoch: number; reason: RoleBody['reason']; reverts: string | null; replayed: boolean };
export type RoleHistory = { contract_version: 1; items: RoleReceipt[]; next_before: number | null };
const invalid = (): never => { throw Error('Invalid roles DTO'); };
const object = (v: any) => v && typeof v === 'object' && !Array.isArray(v);
const closed = (v: any, keys: string[]) => object(v) && Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k));
const integer = (v: any) => Number.isSafeInteger(v) && v >= 0 && v < 2147483647;
const uuid = (v: any) => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
export const roleSubjectId = (v: any): string => typeof v === 'string' && /^[A-Za-z0-9_.-]{1,128}$/.test(v) && v !== '.' && v !== '..' ? v : invalid();
export function parseRoleSubject(v: any): RoleSubject {
  if (!closed(v, ['id', 'role', 'version', 'auth_epoch', 'owner_protected']) || !managedRoles.includes(v.role) ||
      !integer(v.version) || !integer(v.auth_epoch) || v.owner_protected !== (v.role === 'owner')) return invalid();
  return { ...v, id: roleSubjectId(v.id) };
}
export function parseRoleRead(v: any) {
  if (!closed(v, ['contract_version', 'user']) || v.contract_version !== 1) return invalid();
  return parseRoleSubject(v.user);
}
export function parseRoleMatrix(v: any): RoleMatrix {
  if (!closed(v, ['contract_version', 'roles', 'owner_transfer_supported']) || v.contract_version !== 1 ||
      v.owner_transfer_supported !== false || !Array.isArray(v.roles) || v.roles.length !== 4) return invalid();
  const seen = new Set();
  const roles = v.roles.map((r: any) => {
    if (!closed(r, ['role', 'capabilities', 'assignable']) || !managedRoles.includes(r.role) || seen.has(r.role) ||
        r.assignable !== (r.role !== 'owner') || !Array.isArray(r.capabilities) || r.capabilities.length > 32 ||
        new Set(r.capabilities).size !== r.capabilities.length || r.capabilities.some((s: any) => typeof s !== 'string' || !/^[a-z_.]{1,80}$/.test(s))) return invalid();
    seen.add(r.role); return { ...r, capabilities: [...r.capabilities] };
  });
  return { contract_version: 1, roles, owner_transfer_supported: false };
}
export function parseRoleReceipt(v: any): RoleReceipt {
  if (!closed(v, ['contract_version', 'operation_id', 'changed_at', 'subject_id', 'before_role', 'after_role', 'before_version', 'after_version',
    'after_epoch', 'reason', 'reverts', 'replayed']) || v.contract_version !== 1 || !uuid(v.operation_id) ||
    typeof v.changed_at !== 'string' || !/(Z|\+00:00)$/.test(v.changed_at) || !Number.isFinite(Date.parse(v.changed_at)) ||
    !['admin','moderator','user'].includes(v.before_role) || !['admin','moderator','user'].includes(v.after_role) ||
    !integer(v.before_version) || !integer(v.after_version) || v.after_version !== v.before_version + 1 || !integer(v.after_epoch) ||
    !['operational_change','maintenance','restore_previous'].includes(v.reason) || v.reverts !== null && !uuid(v.reverts) || typeof v.replayed !== 'boolean') return invalid();
  return { ...v, subject_id: roleSubjectId(v.subject_id) };
}
export function parseRoleHistory(v: any): RoleHistory {
  if (!closed(v, ['contract_version','items','next_before']) || v.contract_version !== 1 || !Array.isArray(v.items) || v.items.length > 20) return invalid();
  const items = v.items.map(parseRoleReceipt);
  if (items.some((r: RoleReceipt, i: number) => i > 0 && items[i - 1].after_version <= r.after_version) ||
      v.next_before !== null && (!integer(v.next_before) || v.next_before !== items.at(-1)?.after_version || items.length !== 20)) return invalid();
  return { contract_version: 1, items, next_before: v.next_before };
}
