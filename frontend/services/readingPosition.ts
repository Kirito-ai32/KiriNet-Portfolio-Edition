// In an inverted list, increasing contentOffset moves a measured bubble DOWN.
export function restoredOffset(current: number, measuredTop: number, desiredTop: number, extent: number, viewport: number) {
  if (![current, measuredTop, desiredTop, extent, viewport].every(Number.isFinite)) return Math.max(0, Number.isFinite(current) ? current : 0);
  return Math.max(0, Math.min(Math.max(0, extent - viewport), current + desiredTop - measuredTop));
}

export class ReadingIntent {
  private generation = 0;
  restoring = false;
  latestPending = false;
  begin() { this.latestPending = false; this.restoring = true; const ticket = ++this.generation; return () => this.restoring && ticket === this.generation; }
  complete() { this.restoring = false; }
  explicit() { ++this.generation; this.restoring = false; this.latestPending = false; }
  latest() { this.explicit(); this.latestPending = true; }
  scrolled(distance: number) { if (distance < 2) this.latestPending = false; }
}
