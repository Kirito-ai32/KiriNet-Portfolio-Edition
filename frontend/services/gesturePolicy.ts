// Interaction policy is independent of visual themes and native recognizers.
export type InteractionReason = 'menu' | 'modal' | 'recording' | 'seek';
export const gesturePriority = { systemBack: 100, recording: 90, modal: 80, menu: 80, seek: 70, scroll: 60, reply: 50, island: 40 } as const;
export const islandGestureContract = { right: 'next', left: 'previous', move: 'hold-then-drag', snap: 'safe-boundaries', voice: 'separate-mode' } as const;
export const islandDragPolicy = { holdMs: 500, movement: 2 } as const;
export function islandStep(dx: number) { return Number.isFinite(dx) && dx !== 0 ? (dx > 0 ? 1 : -1) : 0; }
export class InteractionRegistry {
  private serial = 0;
  private locks = new Map<number, InteractionReason>();
  epoch = 0;
  constructor(private changed: () => void = () => {}) {}
  reasons() { return [...new Set(this.locks.values())]; }
  acquire(reason: InteractionReason) {
    const lease = ++this.serial; this.locks.set(lease, reason); ++this.epoch; this.changed();
    let released = false;
    return () => { if (!released && this.locks.delete(lease)) { ++this.epoch; this.changed(); } released = true; };
  }
  ticket() { const epoch = this.epoch; return () => epoch === this.epoch && this.locks.size === 0; }
  reset() { this.locks.clear(); ++this.epoch; this.changed(); }
}
