type StableMessage = { id?: string; client_id?: string; row_key?: string; sort_timestamp?: string; layout_width?: number; layout_height?: number; timestamp?: string; read_by?: string[]; is_read?: boolean; interaction_version?: number; attachment?: Record<string, any>; duration_ms?: number; image_width?: number; image_height?: number };
export const messageKey = (message: StableMessage) => message.row_key || message.client_id || message.id || '';
export const sameMessage = (a: StableMessage, b: StableMessage) => Boolean(a.id && a.id === b.id || a.client_id && a.client_id === b.client_id);
export function mergeMessage<T extends StableMessage>(previous: T, incoming: T): T {
  const defined = Object.fromEntries(Object.entries(incoming).filter(([, value]) => value !== undefined));
  // A late REST ACK must not undo a read receipt already delivered by WS.
  const payload = (incoming.interaction_version || 0) < (previous.interaction_version || 0)
    ? { ...defined, ...previous } : { ...previous, ...defined };
  const attachment = (incoming.interaction_version || 0) < (previous.interaction_version || 0) ? previous.attachment
    : incoming.attachment ? { ...previous.attachment, ...incoming.attachment } : previous.attachment;
  if (attachment && previous.attachment?.file_name && /^[a-f0-9-]{32,36}\./i.test(attachment.file_name || '')) {
    attachment.file_name = previous.attachment.file_name;
    attachment.original_filename = previous.attachment.original_filename || previous.attachment.file_name;
  }
  return { ...payload, is_read: Boolean(previous.is_read || incoming.is_read),
    attachment, row_key: messageKey(previous), client_id: previous.client_id || incoming.client_id,
    sort_timestamp: previous.sort_timestamp || previous.timestamp || incoming.timestamp,
    layout_width: previous.layout_width || previous.image_width || incoming.layout_width,
    layout_height: previous.layout_height || previous.image_height || incoming.layout_height,
    image_width: previous.image_width || incoming.image_width, image_height: previous.image_height || incoming.image_height,
    duration_ms: incoming.duration_ms || previous.duration_ms,
    read_by: Array.from(new Set([...(previous.read_by || []), ...(incoming.read_by || [])])) } as T;
}

export function reconcileHistory<T extends StableMessage & { status?: string }>(previous: T[], snapshot: T[], compare: (a: T, b: T) => number): T[] {
  const identities = new Map<string, T>();
  for (const row of previous) { if (row.id) identities.set(row.id, row); if (row.client_id) identities.set(row.client_id, row); }
  const confirmed = snapshot.map(row => {
    const old = identities.get(row.id || '') || identities.get(row.client_id || '');
    if (!old) return row;
    const merged = mergeMessage(old, row);
    return JSON.stringify(merged) === JSON.stringify(old) ? old : merged;
  });
  const keys = new Set(confirmed.flatMap(row => [row.id, row.client_id].filter(Boolean)));
  const pending = previous.filter(row => row.status !== 'sent' && !keys.has(row.id) && !keys.has(row.client_id));
  const rank = new Map(previous.map((row, index) => [messageKey(row), index]));
  // Equal timestamp precision must not let a reordered snapshot move already displayed rows.
  const result = [...confirmed, ...pending].sort((a, b) => compare(a, b) || (rank.get(messageKey(a)) ?? previous.length) - (rank.get(messageKey(b)) ?? previous.length));
  return result.length === previous.length && result.every((row, index) => row === previous[index]) ? previous : result;
}

export function rememberDeletion(keys: Set<string>, message: { id: string; client_id?: string }) {
  keys.add(`id:${message.id}`);
  if (message.client_id) keys.add(`client:${message.client_id}`);
}

export function isMessageDeleted(keys: Set<string>, message: { id: string; client_id?: string }) {
  return keys.has(`id:${message.id}`) || Boolean(message.client_id && keys.has(`client:${message.client_id}`));
}
