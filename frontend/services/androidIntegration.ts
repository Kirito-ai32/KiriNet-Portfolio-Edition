export function pollValidation(question: string, options: string[]) {
  const clean = options.map(value => value.normalize('NFKC').trim().replace(/\s+/g, ' '));
  const keys = clean.map(value => value.toLowerCase());
  const error = !question.trim() ? 'question' : clean.length < 2 || clean.length > 10 || clean.some(value => !value || value.length > 100) ? 'options' : new Set(keys).size !== keys.length ? 'duplicates' : null;
  return { options: clean, error };
}

// The owner, not a late async callback, releases the native shared object exactly once.
export class NativePlayerLease<T extends { pause(): void; release(): void }> {
  alive = true;
  private pending: Promise<unknown> | null = null;
  private operations = 0;
  private released = false;
  constructor(readonly player: T) {}
  pause = () => { if (this.alive) { try { this.player.pause(); } catch { /* Cleanup remains safe if a decoder has already failed. */ } } };
  async replace(work: () => Promise<void>) {
    if (!this.alive) return;
    ++this.operations;
    // Serialize native replacements. Disposing must wait for ALL outstanding operations.
    const pending = (this.pending || Promise.resolve()).catch(() => {}).then(() => { if (this.alive) return work(); });
    this.pending = pending;
    try { await pending; }
    finally { --this.operations; if (this.pending === pending) this.pending = null; if (!this.alive && !this.operations) this.release(); }
  }
  dispose() {
    if (!this.alive) return;
    this.pause(); this.alive = false;
    if (!this.operations) this.release();
  }
  private release() { if (!this.released) { this.released = true; this.player.release(); } }
}

export type RecordingPhase = 'idle' | 'preparing' | 'recording' | 'stopping' | 'error' | 'disposed';
export class CircleRecordingSession {
  phase: RecordingPhase = 'idle';
  private generation = 0;
  private deadline: ReturnType<typeof setTimeout> | undefined;
  private camera: { recordAsync(options: { maxDuration: number; maxFileSize: number }): Promise<{ uri: string } | undefined>; stopRecording(): void } | null = null;
  constructor(private readonly callbacks: { changed(phase: RecordingPhase): void; result(uri: string): void; discard(uri: string): void; error(): void }, private readonly timers = { set: setTimeout, clear: clearTimeout }) {}
  start(camera: NonNullable<CircleRecordingSession['camera']>) {
    if (this.phase !== 'idle') return;
    const generation = ++this.generation;
    this.camera = camera; this.change('recording');
    // SDK 57 resolves recordAsync only on Finalize, not Start. Bound the whole attempt.
    this.deadline = this.timers.set(() => this.stop(), 60000);
    void Promise.resolve().then(() => generation === this.generation ? camera.recordAsync({ maxDuration: 60, maxFileSize: 50 * 1024 * 1024 }) : undefined).then(result => {
      if (generation !== this.generation) { if (result?.uri) this.callbacks.discard(result.uri); return; }
      this.clear(); this.camera = null;
      if (!result?.uri) { this.fail(); return; }
      this.change('idle'); this.callbacks.result(result.uri);
    }, () => { if (generation === this.generation) this.fail(); });
  }
  stop() {
    if (this.phase !== 'recording') return;
    this.clear(); this.change('stopping');
    this.deadline = this.timers.set(() => this.fail(), 8000);
    try { this.camera?.stopRecording(); } catch { this.fail(); }
  }
  dispose() {
    if (this.phase === 'disposed') return;
    ++this.generation; this.clear();
    const camera = this.camera; this.camera = null;
    this.phase = 'disposed';
    try { camera?.stopRecording(); } catch { /* View destruction also closes the native recorder. */ }
  }
  private change(phase: RecordingPhase) { this.phase = phase; this.callbacks.changed(phase); }
  private clear() { if (this.deadline !== undefined) this.timers.clear(this.deadline); this.deadline = undefined; }
  private fail() {
    ++this.generation; this.clear(); const camera = this.camera; this.camera = null;
    try { camera?.stopRecording(); } catch { /* Recover by unmounting this camera session. */ }
    this.change('error'); this.callbacks.error();
  }
}

export const HISTORY_PAGE_SIZE = 50;
export function newestFirst<T>(messages: readonly T[]) { return [...messages].reverse(); }
export function distanceFromLatest(offset: number) { return Math.max(0, offset); }

type HistoryRow = { id: string; timestamp: string; status?: string; client_id?: string };
const historyTime = (value: string) => Date.parse(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value) ? value : `${value}Z`);
const micros = (value: string) => Number((value.match(/\.(\d+)(?:Z|[+-]\d{2}:?\d{2})?$/i)?.[1] || '').padEnd(6, '0').slice(0, 6));
const compareHistory = (a: HistoryRow, b: HistoryRow) => historyTime(a.timestamp) - historyTime(b.timestamp) || micros(a.timestamp) - micros(b.timestamp) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
export const historyPageIsOlder = (rows: HistoryRow[], cursor: HistoryRow) => rows.every(row => compareHistory(row, cursor) < 0);

export async function refreshHistoryWindow<T extends HistoryRow>(fetchPage: (page: { limit: number; before?: { timestamp: string; id: string } }) => Promise<T[]>, previous: T[], active: () => boolean, window?: { floor: HistoryRow | null }) {
  const persisted = previous.filter(row => !row.id.startsWith('local-') && row.status === 'sent').sort(compareHistory);
  // Only a REST-hydrated boundary defines the window. Replayed outbox ACKs are not history.
  let floor = window ? window.floor || undefined : persisted[0];
  const limit = floor && persisted.length > HISTORY_PAGE_SIZE ? 500 : HISTORY_PAGE_SIZE;
  let page = await fetchPage({ limit });
  if (!active()) return null;
  const rows = [...page];
  const canonicalFloor = () => {
    const match = floor && rows.find(row => row.id === floor!.id || Boolean(row.client_id && row.client_id === floor!.client_id));
    // POST/WS may contain microseconds; BSON history contains milliseconds. Identity wins.
    if (match) floor = match;
  };
  canonicalFloor();
  // Reconcile only the already hydrated window, never traverse history on initial open.
  while (floor && page.length === limit && compareHistory(page[0], floor) > 0) {
    const before = { timestamp: page[0].timestamp, id: page[0].id };
    page = await fetchPage({ limit, before });
    if (!active()) return null;
    if (page.length && compareHistory(page[page.length - 1], before) >= 0) throw new Error('History cursor did not advance');
    rows.unshift(...page);
    canonicalFloor();
  }
  const withinWindow = floor ? rows.filter(row => compareHistory(row, floor!) >= 0) : rows;
  // If the whole hydrated window was deleted, hydrate surviving older rows, not a false empty.
  const messages = withinWindow.length || !rows.length ? withinWindow : rows;
  return { messages, floor: messages[0] || null, hasOlder: page.length === limit || messages.length < rows.length, cursor: messages.length ? { timestamp: messages[0].timestamp, id: messages[0].id } : undefined };
}
