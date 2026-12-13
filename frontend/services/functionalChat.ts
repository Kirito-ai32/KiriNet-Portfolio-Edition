import * as Crypto from 'expo-crypto';
import { api } from './api';
import { useUserStore } from '../stores/userStore';
import { t } from '../localization';
import { updatesPolicy } from './officialUpdates';

export function sessionGuard() {
  const { user, sessionRevision } = useUserStore.getState();
  return () => user?.id === useUserStore.getState().user?.id && sessionRevision === useUserStore.getState().sessionRevision;
}
const controlWrites = new Map<string, Promise<unknown>>();
export function changeChatControl(id: string, changes: Record<string, boolean | string | string[]>) {
  const owner = useUserStore.getState();
  const key = `${owner.user?.id}:${owner.sessionRevision}:${id}`;
  const current = sessionGuard();
  const previous = controlWrites.get(key);
  const write = (previous || Promise.resolve()).catch(() => undefined).then(() => {
    if (!current()) throw new Error(t('ui.accountChangedTryAgain'));
    return writeChatControl(id, changes);
  });
  controlWrites.set(key, write);
  void write.finally(() => { if (controlWrites.get(key) === write) controlWrites.delete(key); }).catch(() => undefined);
  return write;
}
async function writeChatControl(id: string, changes: Record<string, boolean | string | string[]>) {
  const current = sessionGuard();
  const token = useUserStore.getState().getAccessToken();
  if (!token) throw new Error(t('ui.yourSessionExpiredSignInAgain'));
  const chat = await api.getConversation(token, id);
  if (!current()) throw new Error(t('ui.accountChangedTryAgain'));
  const result = updatesPolicy(chat).official && 'pinned_message_ids' in changes
    ? await api.publicationPins(token, id, { ids: changes.pinned_message_ids as string[], expected_version: chat.publication_pins_version || 0, operation_id: Crypto.randomUUID() })
    : await api.controls(token, id, { ...changes, expected_version: chat.control_version || 0, operation_id: Crypto.randomUUID() });
  if (!current()) throw new Error(t('ui.accountChangedTryAgain'));
  return result;
}
export function orderedChats<T extends { id: string; pinned?: boolean; last_message_time?: string }>(rows: T[]) {
  return [...rows].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || (b.last_message_time || '').localeCompare(a.last_message_time || '') || b.id.localeCompare(a.id));
}
export function mergeChatControl<T extends Record<string, any>>(previous: T | undefined, incoming: T): T {
  if (previous && updatesPolicy(incoming).official) {
    const result = { ...incoming };
    if ((previous.control_version || 0) > (incoming.control_version || 0)) {
      for (const key of ['pinned', 'muted', 'marked_unread', 'archived', 'control_version']) result[key as keyof T] = previous[key];
    }
    if ((previous.publication_pins_version || 0) > (incoming.publication_pins_version || 0)) {
      for (const key of ['pinned_message_id', 'pinned_message_ids', 'pinned_messages', 'publication_pins_version']) result[key as keyof T] = previous[key];
    }
    return result;
  }
  if (!previous || (previous.control_version || 0) <= (incoming.control_version || 0)) return incoming;
  const result = { ...incoming };
  for (const key of ['pinned', 'muted', 'marked_unread', 'archived', 'pinned_message_id', 'pinned_message_ids', 'pinned_messages', 'control_version']) result[key as keyof T] = previous[key];
  return result;
}
export function toggleSelection(selected: string[], id: string) {
  return selected.includes(id) ? selected.filter(value => value !== id) : selected.length < 100 ? [...selected, id] : selected;
}

// One app media owner; each player applies its own focus/background policy.
export class PlaybackCoordinator {
  private pause: (() => void) | null = null;
  claim(pause: () => void) { if (this.pause !== pause) this.pause?.(); this.pause = pause; }
  release(pause: () => void) { if (this.pause === pause) this.pause = null; }
  stop() { this.pause?.(); this.pause = null; }
}
export const mediaPlayback = new PlaybackCoordinator();

export class PlaybackGate {
  private generation = 0;
  private pending: number | null = null;
  private available = true;
  begin() { if (!this.available || this.pending !== null) return null; const ticket = ++this.generation; this.pending = ticket; return ticket; }
  valid(ticket: number) { return this.available && ticket === this.generation; }
  finish(ticket: number) { if (this.pending === ticket) this.pending = null; }
  invalidate() { this.generation++; }
  setAvailable(value: boolean) { this.available = value; if (!value) this.invalidate(); }
}
