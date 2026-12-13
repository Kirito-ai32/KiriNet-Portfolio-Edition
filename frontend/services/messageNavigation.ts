type Row = { id: string };
type NavigationList = { rows(): Row[]; scroll(index: number): void; estimate(offset: number): void; failed(id: string): void };
export async function ensureTargetHistory(id: string, source: {
  current(): boolean; contains(id: string): boolean; authorize(id: string): Promise<void>;
  refresh(): Promise<void>; hasOlder(): boolean; page(): Promise<Row[] | null>;
}) {
  if (!source.current()) return false;
  if (source.contains(id)) return true;
  await source.authorize(id);
  if (!source.current()) return false;
  await source.refresh();
  if (!source.current()) return false;
  if (source.contains(id)) return true;
  while (source.current() && source.hasOlder()) {
    const rows = await source.page();
    if (!source.current()) return false;
    if (!rows) throw new Error('History cursor did not advance');
    if (rows.some(row => row.id === id) || source.contains(id)) return true;
  }
  if (!source.current()) return false;
  throw new Error('Message unavailable');
}

// Retry only in response to actual list layout/viewability/scroll events, never a delay.
// IDs, not captured indexes, survive date dividers, ACKs and concurrent incoming rows.
export class MessageNavigator {
  private lastVisible: string[] = [];
  private extent = 0;
  private target: { id: string; current(): boolean; confirmed(): void; failures: number; waiting: boolean; ready: boolean; measured: number; index?: number } | null = null;
  constructor(private list: NavigationList = { rows: () => [], scroll() {}, estimate() {}, failed() {} }) {}
  bind(list: NavigationList) { this.list = list; }
  start(id: string, current: () => boolean, confirmed: () => void) { this.target = { id, current, confirmed, failures: 0, waiting: true, ready: true, measured: -1 }; this.layout(); this.visible(this.lastVisible); }
  cancel() { this.target = null; }
  layout() {
    const target = this.target;
    if (!target) return;
    if (!target.current()) { this.cancel(); return; }
    const index = this.list.rows().findIndex(row => row.id === target.id);
    if (index < 0) { if (target.index !== undefined) { this.cancel(); this.list.failed(target.id); } return; }
    if (target.waiting && !target.ready) return;
    if (!target.waiting && target.index === index) return;
    target.index = index;
    target.waiting = false;
    this.list.scroll(index);
  }
  unmeasured(info: { averageItemLength: number; highestMeasuredFrameIndex?: number }) {
    const target = this.target;
    if (!target || !target.current()) { this.cancel(); return; }
    // RN constrains its tail spacer to measured cells. Reaching a distant target
    // can take many batches; only repeated attempts WITHOUT progress are failures.
    const highest = info.highestMeasuredFrameIndex ?? target.measured;
    target.failures = highest > target.measured ? 0 : target.failures + 1;
    if (target.failures > 12) { this.cancel(); this.list.failed(target.id); return; }
    const index = this.list.rows().findIndex(row => row.id === target.id);
    if (index < 0) { this.cancel(); this.list.failed(target.id); return; }
    target.waiting = true;
    target.ready = false;
    target.measured = highest;
    this.list.estimate(Math.max(0, info.averageItemLength * index));
  }
  measured(id: string) {
    const target = this.target;
    if (target && this.list.rows().findIndex(row => row.id === id) > target.measured) target.ready = true;
  }
  contentSize(height: number) {
    if (height !== this.extent && this.target) this.target.ready = true;
    this.extent = height;
  }
  visible(ids: string[]) {
    const changed = ids.join('\n') !== this.lastVisible.join('\n');
    this.lastVisible = ids;
    const target = this.target;
    if (!target) return;
    if (!target.current()) { this.cancel(); return; }
    if (changed) target.ready = true;
    this.layout();
    if (this.target === target && !target.waiting && ids.includes(target.id)) { this.cancel(); target.confirmed(); }
  }
}
