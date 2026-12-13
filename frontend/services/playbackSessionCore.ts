import { utcTime } from './conversationState';
import { messageKey } from './messageState';
import { mediaName } from './mediaPresentation';

export type PlaybackItem = { key: string; uri: string; kind: 'music' | 'voice' | 'circle'; conversationId: string; messageId: string; title: string; artist?: string; artwork?: string; avatar?: string; waveform?: number[]; duration?: number; timestamp: string; expiresAt?: string };
type Message = { id: string; conversation_id: string; message_type?: string; media_url?: string; timestamp: string; status?: string; expires_at?: string; sender_nickname?: string; sender_avatar?: string; thumbnail_url?: string; duration_ms?: number; attachment?: Record<string, any>; client_id?: string; row_key?: string };
export function playbackItem(row: Message, labels: { music: string; voice: string; circle: string }): PlaybackItem | undefined {
  const kind = row.message_type === 'video_circle' ? 'circle' : row.message_type === 'music' ? 'music' : row.message_type === 'voice' ? 'voice' : undefined;
  if (!kind || !row.media_url || row.expires_at && utcTime(row.expires_at) <= Date.now()) return undefined;
  return { key: messageKey(row), uri: row.media_url, kind, conversationId: row.conversation_id, messageId: row.id,
    title: kind === 'music' ? String(row.attachment?.title || mediaName(row.attachment, labels.music)) : row.sender_nickname || labels[kind],
    artist: kind === 'music' && typeof row.attachment?.artist === 'string' ? row.attachment.artist : undefined,
    artwork: kind === 'music' ? row.attachment?.artwork_url : row.thumbnail_url, avatar: row.sender_avatar,
    waveform: Array.isArray(row.attachment?.waveform) ? row.attachment.waveform.slice(0, 128) : undefined,
    duration: (row.duration_ms || row.attachment?.duration_ms || 0) / 1000, timestamp: row.timestamp, expiresAt: row.expires_at };
}
export function playbackQueue(current: PlaybackItem, available: PlaybackItem[], now = Date.now()) {
  const unique = new Map<string, PlaybackItem>();
  for (const item of available) if (item.kind === current.kind && item.conversationId === current.conversationId && item.uri && (!item.expiresAt || utcTime(item.expiresAt) > now)) unique.set(item.key, item);
  unique.set(current.key, unique.get(current.key) || current);
  const sorted = [...unique.values()].sort((a, b) => utcTime(a.timestamp) - utcTime(b.timestamp) || a.key.localeCompare(b.key)), index = sorted.findIndex(item => item.key === current.key);
  const maximum = current.kind === 'music' ? 50 : current.kind === 'circle' ? 12 : 1;
  const start = Math.max(0, Math.min(index - Math.floor(maximum / 2), sorted.length - maximum));
  return sorted.slice(start, start + maximum);
}

export class PlaybackLibrary {
  private conversations = new Map<string, PlaybackItem[]>();
  register(id: string, items: PlaybackItem[]) { this.conversations.delete(id); this.conversations.set(id, items.slice(-1000)); while (this.conversations.size > 6) this.conversations.delete(this.conversations.keys().next().value!); }
  queue(item: PlaybackItem) { return playbackQueue(item, this.conversations.get(item.conversationId) || []); }
  remove(id: string, messageId?: string) { if (!messageId) this.conversations.delete(id); else this.conversations.set(id, (this.conversations.get(id) || []).filter(item => item.messageId !== messageId)); }
  clear() { this.conversations.clear(); }
}
