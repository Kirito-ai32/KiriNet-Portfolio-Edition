// Recognition thresholds are interaction policy, not customizable visual dimensions.
export const REPLY_ACTIVATION = 12, REPLY_COMMIT = 48, REPLY_TRAVEL = 64;
export type HorizontalThresholds = { activation: number; commit: number; travel: number; vertical: number; ratio: number };
export const replyThresholds: HorizontalThresholds = { activation: REPLY_ACTIVATION, commit: REPLY_COMMIT, travel: REPLY_TRAVEL, vertical: 10, ratio: 1.5 };
export const replyGesture = (dx: number, dy: number) => Math.abs(dx) >= REPLY_ACTIVATION && Math.abs(dx) > Math.abs(dy) * 1.5;
export class ReplyGestureState {
  private vertical = false;
  private horizontal = false;
  private capturedDx = 0;
  constructor(private thresholds: HorizontalThresholds = replyThresholds) {}
  reset() { this.vertical = false; this.horizontal = false; this.capturedDx = 0; }
  recognize(dx: number, dy: number, touches = 1) {
    if (touches !== 1 || !Number.isFinite(dx) || !Number.isFinite(dy)) { this.reset(); this.vertical = true; }
    if (this.vertical) return false;
    if (!this.horizontal && Math.abs(dy) >= this.thresholds.vertical && Math.abs(dy) >= Math.abs(dx)) this.vertical = true;
    if (!this.vertical && !this.horizontal && Math.abs(dx) >= this.thresholds.activation && Math.abs(dx) > Math.abs(dy) * this.thresholds.ratio) { this.horizontal = true; this.capturedDx = dx; }
    return this.horizontal;
  }
  // PanResponder resets dx to zero in onResponderGrant. Keep the distance used
  // to win capture, so a 48px touch gesture really has a 48px commit threshold.
  displacement(relativeDx: number) { return this.capturedDx + relativeDx; }
  commit(dx: number) { return this.horizontal && Number.isFinite(dx) && Math.abs(dx) >= this.thresholds.commit; }
}
