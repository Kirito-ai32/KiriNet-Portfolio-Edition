export function utcTime(value?: string | null) {
  if (!value) return 0;
  const normalized = /^\d{4}-\d\d-\d\dT/.test(value) && !/(Z|[+-]\d\d:\d\d)$/i.test(value) ? value + 'Z' : value;
  const result = Date.parse(normalized);
  return Number.isFinite(result) ? result : 0;
}

export class ConversationRemovals {
  private retired = new Set<string>();
  private cleared = new Map<string, number>();
  private pending = new Set<string>();
  begin(id: string) { if (this.pending.has(id)) return false; this.pending.add(id); return true; }
  finish(id: string) { this.pending.delete(id); }
  event(data: { conversation_id: string; event?: string; deleted_for_all?: boolean; cleared_at?: string }) {
    if (data.deleted_for_all || data.event === 'conversation_deleted') this.retired.add(data.conversation_id);
    else if (data.event === 'conversation_hidden' || data.cleared_at) this.cleared.set(data.conversation_id, Math.max(this.cleared.get(data.conversation_id) || 0, utcTime(data.cleared_at) || Date.now()));
  }
  filter<T extends { id: string; last_message_time?: string }>(rows: T[]) {
    return rows.filter(row => !this.pending.has(row.id) && !this.retired.has(row.id) && (!this.cleared.has(row.id) || utcTime(row.last_message_time) > this.cleared.get(row.id)!));
  }
}

export function conversationMessage<T extends { id: string; last_message_time?: string; unread_count?: number; last_message_obj?: any }>(rows: T[], message: any, userId: string, viewing: boolean) {
  return rows.map(row => row.id !== message.conversation_id || row.last_message_obj?.id === message.id || (message.client_id && row.last_message_obj?.client_id === message.client_id) || utcTime(message.timestamp) < utcTime(row.last_message_time) ? row : {
    ...row, last_message_obj: message, last_message_time: message.timestamp,
    unread_count: (row.unread_count || 0) + (message.sender_id !== userId && !viewing && !message.read_by?.includes(userId) ? 1 : 0),
  });
}
