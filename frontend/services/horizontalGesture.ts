import { HorizontalThresholds, ReplyGestureState, replyThresholds } from './replyGesture';
import type { ChatGestureAction, GestureSettings } from './appearance';

export type SwipeDirection = 'right' | 'left';
export const horizontalGesturePolicy = { systemEdge: 24, chatCommit: 64, chatTravel: 88 } as const;
export function gestureThresholds(settings: GestureSettings, kind: 'reply' | 'chat'): HorizontalThresholds {
  const scale = settings.sensitivity === 'low' ? 1.25 : settings.sensitivity === 'high' ? .85 : 1;
  return { ...replyThresholds, activation: replyThresholds.activation * scale,
    commit: (kind === 'chat' ? horizontalGesturePolicy.chatCommit : replyThresholds.commit) * scale,
    travel: kind === 'chat' ? horizontalGesturePolicy.chatTravel : replyThresholds.travel };
}
export function chatSwipeChange(action: ChatGestureAction, chat: { pinned?: boolean; archived?: boolean; official?: boolean }): Record<string, boolean> | null {
  if (chat.official) return null;
  if (action === 'pin') return { pinned: !chat.pinned };
  if (action === 'archive' && !chat.archived) return { archived: true };
  return null;
}

// One touch stream owns one guarded action. PanResponder's grant resets dx;
// ReplyGestureState preserves the recognition distance without a second recognizer.
export class HorizontalGestureAttempt {
  private gesture: ReplyGestureState;
  private valid: () => boolean = () => false;
  private side: SwipeDirection | null = null;
  private consumed = false;
  constructor(readonly thresholds: HorizontalThresholds, private permits: (side: SwipeDirection) => boolean) { this.gesture = new ReplyGestureState(thresholds); }
  start(valid: () => boolean) { this.cancel(); this.valid = valid; this.consumed = false; }
  recognize(dx: number, dy: number, touches = 1) {
    if (!this.valid() || this.consumed) return false;
    if (touches !== 1 || !Number.isFinite(dx) || !Number.isFinite(dy)) { this.cancel(); return false; }
    const side = dx > 0 ? 'right' : 'left';
    if (!this.gesture.recognize(dx, dy, touches)) return false;
    if (!this.side && !this.permits(side)) { this.cancel(); return false; }
    this.side ||= side;
    return true;
  }
  move(relativeDx: number, touches = 1) {
    if (!this.valid() || touches !== 1 || !Number.isFinite(relativeDx)) { this.cancel(); return 0; }
    if (!this.side) return 0;
    const dx = this.gesture.displacement(relativeDx);
    if ((dx > 0 ? 'right' : 'left') !== this.side) return 0;
    return Math.max(-this.thresholds.travel, Math.min(this.thresholds.travel, dx));
  }
  finish(relativeDx: number, touches = 1): SwipeDirection | null {
    const dx = this.move(relativeDx, touches);
    const side = !this.consumed && this.valid() && this.side && this.permits(this.side) && this.gesture.commit(dx) ? this.side : null;
    this.consumed = true;
    return side;
  }
  cancel() { this.gesture.reset(); this.side = null; this.consumed = true; this.valid = () => false; }
}
