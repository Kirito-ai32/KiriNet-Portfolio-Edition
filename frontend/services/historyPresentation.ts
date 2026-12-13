import { utcTime } from './conversationState';

export type DateRow = { id: string; kind: 'date'; timestamp: string };
type HistoryMessage = { id: string; timestamp: string; sort_timestamp?: string };
export function senderLabels<T extends HistoryMessage & { sender_id: string }>(newest: T[], type: string, ownId?: string) {
  const labels = new Set<string>();
  if (type === 'direct') return labels;
  newest.forEach((row, index) => {
    const older = newest[index + 1];
    if (row.sender_id !== ownId && (!older || older.sender_id !== row.sender_id ||
      localDay(older.sort_timestamp || older.timestamp) !== localDay(row.sort_timestamp || row.timestamp))) labels.add(row.id);
  });
  return labels;
}
export const latestControlVisible = (distance: number, overlay: boolean) => !overlay && distance > 160;
export function localDay(timestamp: string) {
  const date = new Date(utcTime(timestamp));
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}
// Separate, keyed rows keep dividers out of bubble geometry and ACK reconciliation.
export function historyFeed<T extends HistoryMessage>(newest: T[]): (T | DateRow)[] {
  const rows: (T | DateRow)[] = [];
  newest.forEach((message, index) => {
    rows.push(message);
    const stamp = message.sort_timestamp || message.timestamp, day = localDay(stamp);
    const older = newest[index + 1];
    if (!older || localDay(older.sort_timestamp || older.timestamp) !== day) rows.push({ id: `date:${day}`, kind: 'date', timestamp: stamp });
  });
  return rows;
}
export function dateLabel(timestamp: string, locale: string, today: string, yesterday: string, now = new Date()) {
  if (localDay(timestamp) === localDay(now.toISOString())) return today;
  const previous = new Date(now); previous.setDate(previous.getDate() - 1);
  if (localDay(timestamp) === localDay(previous.toISOString())) return yesterday;
  const date = new Date(utcTime(timestamp));
  return date.toLocaleDateString(locale === 'ru' ? 'ru-RU' : 'en-GB', { day: 'numeric', month: 'long', ...(date.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) });
}
export function textLinks(content: string): { text: string; url?: string }[] {
  const parts: { text: string; url?: string }[] = []; let offset = 0;
  for (const match of content.matchAll(/https?:\/\/[^\s<>"\u0000-\u001f]+/gi)) {
    const index = match.index!;
    let text = match[0].replace(/[.,!?;:]+$/, '');
    for (const [open, close] of [['(', ')'], ['[', ']'], ['{', '}']]) while (text.endsWith(close) && text.split(close).length > text.split(open).length) text = text.slice(0, -1);
    if (index > offset) parts.push({ text: content.slice(offset, index) });
    try {
      const url = new URL(text);
      parts.push({ text, ...(['http:', 'https:'].includes(url.protocol) && url.hostname && !url.username && !url.password ? { url: url.href } : {}) });
    } catch { parts.push({ text }); }
    offset = index + text.length;
  }
  if (offset < content.length) parts.push({ text: content.slice(offset) });
  return parts;
}
