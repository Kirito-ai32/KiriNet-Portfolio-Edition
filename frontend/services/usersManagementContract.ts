// Separate, bounded administrative DTOs. Never hydrate a public User/security document.
export type ManagedRole = 'owner' | 'admin' | 'moderator' | 'user' | 'unknown';
export type UsersSearchBy = 'nickname' | 'id';
export type ManagedUser = { id: string; nickname: string; avatar: string | null; role: ManagedRole };
export type ManagedUserDetails = ManagedUser & { created_at: string | null; account_state: null;
  presence_visibility: 'visible' | 'hidden'; is_online: boolean | null; last_seen: string | null;
  profile_visibility: 'visible' | 'hidden'; status: string | null; about: string | null; administrative_role: boolean; available_actions: [] };
export type UsersPage = { users: ManagedUser[]; next_cursor: string | null; refine_search: boolean };
export const managedUserId = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_.-]{1,128}$/.test(value) && value !== '.' && value !== '..';
const fail = (): never => { throw new Error('Invalid users contract'); };
const text = (value: unknown, length: number): value is string => typeof value === 'string' && value.length <= length * 2 && Array.from(value).length <= length;
const optionalText = (value: unknown, length: number) => value === null || text(value, length);
const date = (value: unknown) => value === null || typeof value === 'string' && /(?:Z|\+00:00)$/.test(value) && Number.isFinite(Date.parse(value));
export const managedAvatar = (value: unknown): value is string | null => value === null || text(value, 16384) &&
  (/^\/uploads\/avatars\/[A-Za-z0-9_.-]+$/.test(value) || /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value));
export function parseManagedUser(value: any): ManagedUser {
  if (!value || !managedUserId(value.id) || !text(value.nickname, 256) || !managedAvatar(value.avatar) || !['owner', 'admin', 'moderator', 'user', 'unknown'].includes(value.role)) return fail();
  return { id: value.id, nickname: value.nickname, avatar: value.avatar, role: value.role };
}
export function parseUsersPage(value: any): UsersPage {
  if (!value || !Array.isArray(value.users) || value.users.length > 30 || new Set(value.users.map((row: any) => row?.id)).size !== value.users.length ||
    !(value.next_cursor === null || text(value.next_cursor, 2048) && /^[A-Za-z0-9_.-]+$/.test(value.next_cursor)) || typeof value.refine_search !== 'boolean') return fail();
  return { users: value.users.map(parseManagedUser), next_cursor: value.next_cursor, refine_search: value.refine_search };
}
export function parseManagedDetails(value: any): ManagedUserDetails {
  const user = parseManagedUser(value);
  if (!date(value.created_at) || value.account_state !== null || !['visible', 'hidden'].includes(value.presence_visibility) ||
    !(value.is_online === null || typeof value.is_online === 'boolean') || !date(value.last_seen) || !['visible', 'hidden'].includes(value.profile_visibility) ||
    !optionalText(value.status, 120) || !optionalText(value.about, 1000) || typeof value.administrative_role !== 'boolean' ||
    !Array.isArray(value.available_actions) || value.available_actions.length ||
    value.presence_visibility === 'hidden' && (value.is_online !== null || value.last_seen !== null) ||
    value.profile_visibility === 'hidden' && (value.status !== null || value.about !== null)) return fail();
  return { ...user, created_at: value.created_at, account_state: null, presence_visibility: value.presence_visibility, is_online: value.is_online,
    last_seen: value.last_seen, profile_visibility: value.profile_visibility, status: value.status, about: value.about,
    administrative_role: value.administrative_role, available_actions: [] };
}
