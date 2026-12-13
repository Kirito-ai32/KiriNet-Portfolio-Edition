export type NotificationPreferences = { enabled: boolean; sound: boolean; vibration: boolean; preview: boolean; global_messages: boolean; mentions: boolean; reactions: boolean };
export type PrivacyPreferences = { online: boolean; profile_status: boolean; read_receipts: boolean; discoverable: boolean; typing: boolean };
export type AccountPreferences = { version: number; notifications: NotificationPreferences; privacy: PrivacyPreferences };
export const defaultAccountPreferences: AccountPreferences = {
  version: 0, notifications: { enabled: true, sound: true, vibration: true, preview: true, global_messages: true, mentions: true, reactions: false },
  privacy: { online: true, profile_status: true, read_receipts: true, discoverable: true, typing: true },
};
export function normalizeAccountPreferences(input: unknown): AccountPreferences {
  const value = input as Partial<AccountPreferences> | null;
  const result = JSON.parse(JSON.stringify(defaultAccountPreferences)) as AccountPreferences;
  result.version = Number.isSafeInteger(value?.version) && value!.version! >= 0 ? value!.version! : 0;
  for (const category of ['notifications', 'privacy'] as const) for (const key of Object.keys(result[category])) {
    const data = value?.[category] as Record<string, unknown> | undefined;
    if (typeof data?.[key] === 'boolean') (result[category] as Record<string, boolean>)[key] = data[key];
  }
  return result;
}
export function preferenceChanges(base: AccountPreferences, draft: AccountPreferences) {
  const patch: { notifications: Partial<NotificationPreferences>; privacy: Partial<PrivacyPreferences> } = { notifications: {}, privacy: {} };
  for (const category of ['notifications', 'privacy'] as const) for (const key of Object.keys(base[category])) {
    if ((base[category] as Record<string, boolean>)[key] !== (draft[category] as Record<string, boolean>)[key]) (patch[category] as Record<string, boolean>)[key] = (draft[category] as Record<string, boolean>)[key];
  }
  return patch;
}
export const notificationChannel = (sound: boolean, vibration: boolean) => `kirinet-messages-s${Number(sound)}-v${Number(vibration)}`;
