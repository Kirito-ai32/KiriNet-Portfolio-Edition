import { utcTime } from './conversationState';
import { isMessageDeleted, mergeMessage, sameMessage } from './messageState';
import { markReplyUnavailable, MessageInteractions } from './messageInteractions';

export type CachedMessage = MessageInteractions & { id: string; conversation_id: string; timestamp: string; client_id?: string; status?: string; expires_at?: string; [key: string]: any };
export type ReadingPosition = { id?: string; key?: string; timestamp?: string; offset: number; absolute: number; latest: boolean; savedAt: number };
export type HistoryWindow = { floor: { id: string; timestamp: string; client_id?: string } | null; hasOlder: boolean; cursor?: { timestamp: string; id: string } };
export type CachedHistory = HistoryWindow & { rows: CachedMessage[]; deleted: string[]; position?: ReadingPosition; touched: number };
type Storage = { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<void>; removeItem(key: string): Promise<void>; getAllKeys(): Promise<readonly string[]> };
type Manifest = Omit<CachedHistory, 'rows'> & { schema: number; chunks: string[] };
export const HISTORY_RETENTION = { conversations: 12, messages: 1000, ageMs: 7 * 86400000, bytes: 4 * 1024 * 1024, chunkChars: 28000 };
const empty = (): CachedHistory => ({ rows: [], deleted: [], floor: null, hasOlder: true, touched: 0 });
const validRow = (row: any, id: string): row is CachedMessage => row && typeof row.id === 'string' && row.id && row.conversation_id === id && typeof row.timestamp === 'string' && utcTime(row.timestamp) > 0;
export const liveHistory = (rows: CachedMessage[], deleted: string[], now = Date.now()) => {
  const keys = new Set(deleted);
  const expired = new Set(rows.filter(row => row.expires_at && utcTime(row.expires_at) <= now).map(row => row.id));
  return rows.filter(row => !isMessageDeleted(keys, row) && !expired.has(row.id)).map(row => row.reply_to_id && (keys.has(`id:${row.reply_to_id}`) || expired.has(row.reply_to_id)) ? markReplyUnavailable(row, row.reply_to_id) : row);
};
export function fallbackAnchor(position: ReadingPosition, rows: CachedMessage[]) {
  return rows.find(row => row.id === position.id || row.row_key === position.key || row.client_id === position.key)
    || rows.reduce<CachedMessage | undefined>((best, row) => !best || Math.abs(utcTime(row.timestamp) - utcTime(position.timestamp)) < Math.abs(utcTime(best.timestamp) - utcTime(position.timestamp)) ? row : best, undefined);
}

// Chunked, versioned local snapshots. Network authority and Outbox ownership stay outside.
export class HistoryCache {
  private account = '';
  private generation = 0;
  private memory = new Map<string, CachedHistory>();
  private loading = new Map<string, Promise<CachedHistory | undefined>>();
  private versions = new Map<string, number>();
  private index: Record<string, { touched: number; size: number }> = {};
  private writes: Promise<void> = Promise.resolve();
  private ready: Promise<void> = Promise.resolve();
  private sequence = 0;
  private queued = new Set<string>();
  private prefix(account = this.account) { return `kirinet.history.v1.${encodeURIComponent(account)}.`; }
  constructor(private readonly storage: Storage, private readonly now = Date.now, private readonly limits = HISTORY_RETENTION) {}
  async bind(account?: string) {
    const ticket = ++this.generation;
    this.account = account || ''; this.memory.clear(); this.loading.clear(); this.versions.clear(); this.index = {};
    if (!account) return;
    this.ready = (async () => {
      try {
        await this.writes.catch(() => {});
        if (ticket !== this.generation) return;
        const raw = await this.storage.getItem(this.prefix(account) + 'index');
        if (ticket !== this.generation) return;
        const value = JSON.parse(raw || '{}');
        if (value.schema === 1 && value.entries && typeof value.entries === 'object' && !Array.isArray(value.entries)) {
          this.index = Object.fromEntries(Object.entries(value.entries).filter(([, meta]: any) => Number.isFinite(meta?.touched) && meta.touched > this.now() - this.limits.ageMs && Number.isFinite(meta.size) && meta.size >= 0)) as typeof this.index;
        }
        const ids = Object.keys(this.index).sort((a, b) => this.index[b].touched - this.index[a].touched).slice(0, this.limits.conversations);
        this.index = Object.fromEntries(ids.map(id => [id, this.index[id]]));
        for (const id of ids) { if (ticket !== this.generation) return; await this.hydrate(id, true); }
        if (ticket !== this.generation) return;
        // Reclaim expired/evicted snapshots and interrupted-write chunks on startup.
        const prefix = this.prefix(account), keep = new Set([prefix + 'index']);
        for (const id of ids) {
          const key = prefix + encodeURIComponent(id);
          try { const manifest = JSON.parse(await this.storage.getItem(key + '.manifest') || 'null'); if (manifest?.schema === 1 && Array.isArray(manifest.chunks)) { keep.add(key + '.manifest'); keep.add(key + '.position'); for (const chunk of manifest.chunks) if (typeof chunk === 'string' && chunk.startsWith(key + '.chunk.')) keep.add(chunk); } } catch { /* Cache corruption is discarded, not interpreted as empty server history. */ }
        }
        for (const key of await this.storage.getAllKeys()) { if (ticket !== this.generation) return; if (key.startsWith(prefix) && !keep.has(key)) await this.storage.removeItem(key); }
      } catch { /* Corrupt or unavailable storage is a cache miss, never an empty REST result. */ }
    })();
    await this.ready;
  }
  peek(id: string) { const value = this.memory.get(id); return value ? { ...value, rows: liveHistory(value.rows, value.deleted, this.now()) } : undefined; }
  async hydrate(id: string, warming = false): Promise<CachedHistory | undefined> {
    if (!warming) await this.ready;
    if (!this.account) return undefined;
    if (this.memory.has(id)) return this.peek(id);
    if (this.loading.has(id)) return this.loading.get(id);
    const ticket = this.generation, version = this.versions.get(id) || 0, prefix = this.prefix();
    const request = (async () => {
      try {
        const meta = JSON.parse(await this.storage.getItem(prefix + encodeURIComponent(id) + '.manifest') || 'null') as Manifest | null;
        if (!meta || meta.schema !== 1 || !Array.isArray(meta.chunks) || meta.chunks.length > this.limits.messages || !Array.isArray(meta.deleted) || meta.deleted.some(key => typeof key !== 'string') || !Number.isFinite(meta.touched) || meta.touched < this.now() - this.limits.ageMs) return undefined;
        const rows: CachedMessage[] = [];
        for (const chunk of meta.chunks) {
          if (ticket !== this.generation) return undefined;
          if (typeof chunk !== 'string' || !chunk.startsWith(prefix + encodeURIComponent(id) + '.chunk.')) return undefined;
          const raw = await this.storage.getItem(chunk);
          if (!raw || raw.length > this.limits.chunkChars + 2) return undefined;
          const page = JSON.parse(raw);
          if (!Array.isArray(page) || page.some(row => !validRow(row, id))) return undefined;
          rows.push(...page);
          if (rows.length > this.limits.messages) return undefined;
          // Yield between small parses; no whole-account multi-megabyte JSON hydration.
          await new Promise<void>(resolve => setTimeout(resolve, 0));
        }
        if (ticket !== this.generation || version !== (this.versions.get(id) || 0)) return this.peek(id);
        let position = meta.position;
        try { position = JSON.parse(await this.storage.getItem(prefix + encodeURIComponent(id) + '.position') || 'null') || position; } catch { /* A bad anchor does not invalidate the message snapshot. */ }
        if (ticket !== this.generation || version !== (this.versions.get(id) || 0)) return this.peek(id);
        const result: CachedHistory = { rows: liveHistory(rows, meta.deleted, this.now()), deleted: meta.deleted.slice(-2000),
          floor: meta.floor && validRow({ ...meta.floor, conversation_id: id }, id) ? meta.floor : null,
          cursor: meta.cursor && validRow({ ...meta.cursor, conversation_id: id }, id) ? meta.cursor : undefined,
          hasOlder: Boolean(meta.hasOlder), touched: meta.touched,
          position: position && Number.isFinite(position.offset) && Number.isFinite(position.absolute) && Number.isFinite(position.savedAt) && typeof position.latest === 'boolean' ? position : undefined };
        this.memory.set(id, result); return this.peek(id);
      } catch { return undefined; }
    })();
    this.loading.set(id, request);
    try { return await request; } finally { if (this.loading.get(id) === request) this.loading.delete(id); }
  }
  save(id: string, rows: CachedMessage[], window?: HistoryWindow) {
    if (!this.account || rows.some(row => !validRow(row, id))) return;
    const old = this.memory.get(id) || empty();
    let bounded = liveHistory(rows, old.deleted, this.now()).slice(-this.limits.messages);
    // A single huge metadata object is not allowed to monopolize AsyncStorage.
    if (bounded.some(row => JSON.stringify(row).length + 2 > this.limits.chunkChars)) return;
    while (bounded.length > 1 && JSON.stringify(bounded).length * 2 > this.limits.bytes / 2) bounded = bounded.slice(Math.max(1, Math.floor(bounded.length / 8)));
    const next = { ...old, ...window, rows: bounded, touched: this.now() };
    if (rows.length !== bounded.length && next.floor && bounded.length) {
      const first = bounded.find(row => row.status === 'sent' && !row.id.startsWith('local-'));
      if (first) { next.floor = { id: first.id, timestamp: first.timestamp, client_id: first.client_id }; next.cursor = { id: first.id, timestamp: first.timestamp }; next.hasOlder = true; }
    }
    this.memory.set(id, next); this.changed(id); this.queueWrite(id);
  }
  position(id: string, position: ReadingPosition) {
    if (!this.account || !Number.isFinite(position.offset) || !Number.isFinite(position.absolute)) return;
    const old = this.memory.get(id) || empty(); this.memory.set(id, { ...old, position, touched: this.now() }); this.changed(id);
    const ticket = this.generation, key = this.prefix() + encodeURIComponent(id) + '.position', operation = `${ticket}:position:${id}`;
    if (this.queued.has(operation)) return;
    this.queued.add(operation);
    this.writes = this.writes.catch(() => {}).then(async () => { this.queued.delete(operation); if (ticket !== this.generation) return; const latest = this.memory.get(id)?.position; if (latest) await this.storage.setItem(key, JSON.stringify(latest)); }).catch(() => {});
  }
  upsert(row: CachedMessage, existingOnly = false) {
    if (!this.account || !validRow(row, row.conversation_id)) return;
    const old = this.memory.get(row.conversation_id);
    if (!old || isMessageDeleted(new Set(old.deleted), row)) return;
    const index = old.rows.findIndex(value => sameMessage(value, row));
    if (index < 0 && existingOnly) return;
    const rows = [...old.rows];
    if (index < 0) rows.push(row); else rows[index] = mergeMessage(rows[index], row);
    this.save(row.conversation_id, rows.sort((a, b) => utcTime(a.sort_timestamp || a.timestamp) - utcTime(b.sort_timestamp || b.timestamp)));
  }
  rememberMissing(id: string, snapshot: CachedMessage[], floor: HistoryWindow['floor']) {
    // Only a validated, fully fetched REST window can establish missed deletions.
    const cached = this.memory.get(id);
    if (!cached || !floor) return;
    for (const row of cached.rows) if (row.status === 'sent' && !row.id.startsWith('local-') && utcTime(row.timestamp) >= utcTime(floor.timestamp) && !snapshot.some(next => sameMessage(row, next))) this.remove(id, row);
  }
  remove(id: string, message: { id: string; client_id?: string }) {
    if (!this.account) return;
    if (!this.memory.has(id)) {
      const ticket = this.generation;
      void this.hydrate(id).then(() => { if (ticket === this.generation && this.account) { if (!this.memory.has(id)) this.memory.set(id, empty()); this.remove(id, message); } });
      return;
    }
    const old = this.memory.get(id) || empty();
    const deleted = [...new Set([...old.deleted, `id:${message.id}`, ...(message.client_id ? [`client:${message.client_id}`] : [])])].slice(-2000);
    this.memory.set(id, { ...old, deleted }); this.save(id, old.rows);
  }
  forget(id: string) {
    this.memory.delete(id); this.changed(id); delete this.index[id];
    const prefix = this.prefix(), ticket = this.generation;
    this.writes = this.writes.catch(() => {}).then(async () => {
      if (ticket !== this.generation || !this.account) return;
      await this.removeStored(prefix, id); await this.writeIndex(prefix);
    }).catch(() => {});
  }
  async purge(account: string) {
    // Only local history keys for this account; never auth, Outbox or media staging files.
    const prefix = this.prefix(account);
    const ticket = this.generation;
    await this.writes.catch(() => {});
    if (ticket !== this.generation && this.account === account) return;
    const keys = await this.storage.getAllKeys();
    for (const key of keys) if (key.startsWith(prefix)) await this.storage.removeItem(key);
  }
  async flush() { await this.writes; }
  private changed(id: string) { this.versions.set(id, (this.versions.get(id) || 0) + 1); }
  private queueWrite(id: string) {
    const ticket = this.generation, prefix = this.prefix();
    const operation = `${ticket}:${id}`;
    if (this.queued.has(operation)) return;
    this.queued.add(operation);
    this.writes = this.writes.catch(() => {}).then(async () => {
      this.queued.delete(operation);
      if (ticket !== this.generation) return;
      const value = this.peek(id); if (!value) return;
      const key = prefix + encodeURIComponent(id), suffix = `${this.now()}-${++this.sequence}`;
      let old: { chunks?: string[] } | undefined;
      try { old = JSON.parse(await this.storage.getItem(key + '.manifest') || 'null'); } catch { /* Replace a corrupt manifest on the next successful save. */ }
      const pages: string[] = []; let page: string[] = [], size = 2;
      for (const row of value.rows) {
        const json = JSON.stringify(row);
        if (size + json.length + 1 > this.limits.chunkChars && page.length) { pages.push('[' + page.join(',') + ']'); page = []; size = 2; }
        page.push(json); size += json.length + 1;
      }
      if (page.length) pages.push('[' + page.join(',') + ']');
      const chunks = pages.map((_, index) => `${key}.chunk.${suffix}.${index}`);
      for (let index = 0; index < pages.length; index++) { if (ticket !== this.generation) return; await this.storage.setItem(chunks[index], pages[index]); }
      if (ticket !== this.generation) return;
      const { rows: _rows, ...metadata } = value;
      const manifest = JSON.stringify({ ...metadata, schema: 1, chunks });
      await this.storage.setItem(key + '.manifest', manifest);
      if (ticket !== this.generation) return;
      this.index[id] = { touched: value.touched, size: (pages.reduce((sum, json) => sum + json.length, 0) + manifest.length + JSON.stringify(value.position || {}).length) * 2 };
      const ordered = Object.keys(this.index).sort((a, b) => this.index[b].touched - this.index[a].touched);
      let bytes = 0;
      for (let index = 0; index < ordered.length; index++) {
        const candidate = ordered[index]; bytes += this.index[candidate].size;
        if (index >= this.limits.conversations || bytes > this.limits.bytes || this.index[candidate].touched < this.now() - this.limits.ageMs) { delete this.index[candidate]; this.memory.delete(candidate); await this.removeStored(prefix, candidate); }
      }
      if (ticket !== this.generation) return;
      await this.writeIndex(prefix);
      if (Array.isArray(old?.chunks)) for (const chunk of old.chunks) if (typeof chunk === 'string' && chunk.startsWith(key + '.chunk.')) await this.storage.removeItem(chunk);
      const stored = await this.storage.getAllKeys();
      for (const candidate of stored) if (ticket === this.generation && candidate.startsWith(key + '.chunk.') && !chunks.includes(candidate)) await this.storage.removeItem(candidate);
    }).catch(() => { /* Write failures preserve the visible in-memory history. */ });
  }
  private writeIndex(prefix: string) { return this.storage.setItem(prefix + 'index', JSON.stringify({ schema: 1, entries: this.index })); }
  private async removeStored(prefix: string, id: string) {
    const key = prefix + encodeURIComponent(id);
    const keys = await this.storage.getAllKeys();
    for (const stored of keys) if (stored === key + '.manifest' || stored === key + '.position' || stored.startsWith(key + '.chunk.')) await this.storage.removeItem(stored);
  }
}
