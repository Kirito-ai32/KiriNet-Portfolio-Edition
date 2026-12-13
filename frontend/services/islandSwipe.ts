import { PlaybackItem } from './playbackSessionCore';
import { islandStep } from './gesturePolicy';

// Interaction policy, not appearance: presets must not change navigation semantics.
export const islandSwipePolicy = { activate: 12, commit: 28, vertical: 10, ratio: 1.6, maximumMs: 450, tap: 8 } as const;
export type SwipeContext = { owner: string; item?: PlaybackItem; queue: PlaybackItem[] };
type Position = { absoluteX?: number; absoluteY?: number; translationX: number; translationY: number };
export const swipeSource = (item?: PlaybackItem) => item ? JSON.stringify([item.key, item.uri, item.kind, item.conversationId]) : '';

export class IslandSwipe {
  private pending?: { context: SwipeContext; started: number; ticket: () => boolean; x?: number; y?: number };
  constructor(private context: () => SwipeContext, private allowed: () => boolean,
    private ticket: () => () => boolean, private step: (direction: number) => void, private now = Date.now) {}
  begin(position?: Pick<Position, 'absoluteX' | 'absoluteY'>) {
    this.cancel();
    const context = this.context();
    if (this.allowed() && context.owner && context.item?.kind === 'music') {
      this.pending = { context: { ...context, item: { ...context.item }, queue: context.queue.map(row => ({ ...row })) }, started: this.now(), ticket: this.ticket(), x: position?.absoluteX, y: position?.absoluteY };
    }
  }
  cancel() { this.pending = undefined; }
  distance(event: Position): [number, number] {
    // RNGH web resets translation on activation; absolute displacement has the same contract on Android/web.
    return Number.isFinite(this.pending?.x) && Number.isFinite(this.pending?.y) && Number.isFinite(event.absoluteX) && Number.isFinite(event.absoluteY)
      ? [event.absoluteX! - this.pending!.x!, event.absoluteY! - this.pending!.y!]
      : [event.translationX, event.translationY];
  }
  update(dx: number, dy: number, pointers: number) {
    if (pointers !== 1 || !Number.isFinite(dx) || !Number.isFinite(dy) || Math.abs(dy) > islandSwipePolicy.vertical) this.cancel();
  }
  end(dx: number, dy: number, success: boolean) {
    const pending = this.pending; this.cancel();
    if (!pending || !success || !this.allowed() || !pending.ticket()) return;
    const elapsed = this.now() - pending.started, direction = islandStep(dx), live = this.context();
    if (!direction || !Number.isFinite(dy) || elapsed < 0 || elapsed > islandSwipePolicy.maximumMs ||
      Math.abs(dx) < islandSwipePolicy.commit || Math.abs(dy) > islandSwipePolicy.vertical ||
      Math.abs(dx) <= Math.abs(dy) * islandSwipePolicy.ratio || live.owner !== pending.context.owner ||
      swipeSource(live.item) !== swipeSource(pending.context.item)) return;
    const before = pending.context.queue.findIndex(row => row.key === pending.context.item?.key);
    const current = live.queue.findIndex(row => row.key === live.item?.key);
    const expected = before >= 0 ? pending.context.queue[before + direction] : undefined;
    const target = current >= 0 ? live.queue[current + direction] : undefined;
    if (!expected || !target || swipeSource(expected) !== swipeSource(target) || target.kind !== 'music' || target.conversationId !== live.item?.conversationId) return;
    this.step(direction);
  }
}
