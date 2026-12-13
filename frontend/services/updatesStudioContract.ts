export const studioChannel = 'kirinet-updates' as const;
export type StudioKind = 'text' | 'image' | 'video';
export type StudioDelivery = 'attempted_unverified' | 'unconfirmed' | 'not_attempted' | 'not_retried';
export type StudioMessage = { id: string; conversation_id: typeof studioChannel; content: string; content_version: number;
  message_type: StudioKind; timestamp: string; media_url: string | null; thumbnail_url: string | null;
  image_width?: number; image_height?: number; duration_ms?: number };
export type Publication = { state: 'published' | 'deleted'; message_id: string; conversation_id: typeof studioChannel;
  deleted_at: string | null; message: StudioMessage | null };
export type StudioMutation = Publication & { delivery: StudioDelivery };
export type StudioCursor = { timestamp: string; id: string };
export type StudioPage = { publications: Publication[]; next_cursor: StudioCursor | null };
export type StudioBody = Readonly<{ operation_id: string; content?: string; message_type?: StudioKind; media_url?: string | null; expected_content_version?: number }>;
export const studioUuid = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
export const studioMediaRef = (value: unknown): value is string => typeof value === 'string' &&
  /^\/(?:uploads\/images\/[a-zA-Z0-9_.-]+|api\/media-assets\/[a-zA-Z0-9-]+)$/.test(value);
export const studioDate = (value: string) => Date.parse(/(?:Z|[+-]\d\d:\d\d)$/i.test(value) ? value : value + 'Z');
const object = (v: any) => v && typeof v === 'object' && !Array.isArray(v);
const utc = (v: any) => typeof v === 'string' && /(?:Z|\+00:00)$/.test(v) && Number.isFinite(Date.parse(v));
const fail = (): never => { throw new Error('Invalid Studio contract'); };
export function parsePublication(v: any): Publication {
  if (!object(v) || !studioUuid.test(v.message_id) || v.conversation_id !== studioChannel) return fail();
  if (v.state === 'deleted') {
    if (v.message !== null || !utc(v.deleted_at)) return fail();
    return { state: 'deleted', message_id: v.message_id, conversation_id: studioChannel, deleted_at: v.deleted_at, message: null };
  }
  const m = v.message;
  if (v.state !== 'published' || v.deleted_at !== null || !object(m) || m.id !== v.message_id || m.conversation_id !== studioChannel ||
    typeof m.content !== 'string' || m.content.length > 10000 || !Number.isSafeInteger(m.content_version) || m.content_version < 0 ||
    !['text', 'image', 'video'].includes(m.message_type) || typeof m.timestamp !== 'string' || !Number.isFinite(studioDate(m.timestamp)) ||
    m.media_url != null && !studioMediaRef(m.media_url) || m.message_type !== 'text' && !studioMediaRef(m.media_url) ||
    m.thumbnail_url != null && !(studioMediaRef(m.thumbnail_url) || typeof m.thumbnail_url === 'string' && /^\/api\/media-assets\/[a-zA-Z0-9-]+\/thumbnail$/.test(m.thumbnail_url))) return fail();
  const message: StudioMessage = { id: m.id, conversation_id: studioChannel, content: m.content, content_version: m.content_version,
    message_type: m.message_type, timestamp: m.timestamp, media_url: m.media_url || null, thumbnail_url: m.thumbnail_url || null };
  for (const key of ['image_width', 'image_height', 'duration_ms'] as const) {
    if (m[key] != null) { if (!Number.isSafeInteger(m[key]) || m[key] < (key === 'duration_ms' ? 0 : 1)) return fail(); message[key] = m[key]; }
  }
  return { state: 'published', message_id: v.message_id, conversation_id: studioChannel, deleted_at: null, message };
}
export function parseStudioMutation(v: any): StudioMutation {
  const row = parsePublication(v);
  if (!['attempted_unverified', 'unconfirmed', 'not_attempted', 'not_retried'].includes(v.delivery)) return fail();
  return { ...row, delivery: v.delivery };
}
export function parseStudioPage(v: any): StudioPage {
  if (!object(v) || !Array.isArray(v.publications) || v.publications.length > 100) return fail();
  const publications = v.publications.map(parsePublication);
  if (new Set(publications.map((row: Publication) => row.message_id)).size !== publications.length) return fail();
  const c = v.next_cursor;
  if (c !== null && (!object(c) || !utc(c.timestamp) || !studioUuid.test(c.id))) return fail();
  return { publications, next_cursor: c ? { timestamp: c.timestamp, id: c.id } : null };
}
export function parseStudioChannels(v: any): boolean {
  if (!object(v) || !Array.isArray(v.channels) || v.channels.length > 1) return fail();
  if (v.channels.length && (v.channels[0].id !== studioChannel || v.channels[0].name !== 'KiriNet Updates' || v.channels[0].type !== 'channel' ||
    !Array.isArray(v.channels[0].content_types) || ['text', 'image', 'video'].some(kind => !v.channels[0].content_types.includes(kind)))) return fail();
  return v.channels.length === 1;
}
