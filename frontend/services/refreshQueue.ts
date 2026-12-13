export class RefreshQueue {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running: Promise<void> | null = null;
  private dirty = false;
  private closed = false;
  constructor(private load: () => Promise<void>, private delay = 100) {}
  setLoad(load: () => Promise<void>) { this.load = load; }
  schedule() {
    if (this.closed) return;
    this.dirty = true;
    if (this.running || this.timer) return;
    this.timer = setTimeout(() => { this.timer = null; void this.flush(); }, this.delay);
  }
  async flush(): Promise<void> {
    if (this.closed) return;
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    if (this.running) { await this.running; if (this.dirty) return this.flush(); return; }
    this.dirty = false;
    this.running = this.load().catch(() => {}).finally(() => { this.running = null; if (this.dirty) this.schedule(); });
    await this.running;
  }
  activate() { this.closed = false; }
  dispose() { this.closed = true; this.dirty = false; if (this.timer) clearTimeout(this.timer); this.timer = null; }
}
