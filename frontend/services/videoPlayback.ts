export const safeDuration = (value: number | undefined) => Number.isFinite(value) && Number(value) > 0 ? Number(value) : 0;
const bounded = (value: number, max: number) => Number.isFinite(value) ? Math.max(0, Math.min(max, value)) : 0;
export type TimelineState = { position: number; duration: number; dragging: boolean; seeking: boolean; finished: boolean; seekFailed: boolean };
type Port = { read(): { position: number; duration: number; playing: boolean; ready: boolean }; pause(): void; seek(seconds: number): void; play(): void; available(): boolean };
type NativeVideo = { currentTime: number; duration: number; playing: boolean; status: string; pause(): void; play(): void };
export const seekVideo = (player: NativeVideo, seconds: number) => { player.currentTime = seconds; };
export const setVideoRate = (player: { playbackRate: number }, rate: number) => { player.playbackRate = rate; };
export class VideoSurfaceTransfer {
  private snapshot: { position: number; playing: boolean; rate: number } | undefined;
  capture(player: NativeVideo & { playbackRate: number }) { this.snapshot ||= { position: player.currentTime, playing: player.playing, rate: player.playbackRate }; player.pause(); }
  restore(player: NativeVideo & { playbackRate: number }) {
    if (!this.snapshot || player.status !== 'readyToPlay') return false;
    const snapshot = this.snapshot; this.snapshot = undefined;
    player.playbackRate = snapshot.rate;
    if (Math.abs(player.currentTime - snapshot.position) > 0.1) player.currentTime = snapshot.position;
    if (snapshot.playing) player.play(); else player.pause();
    return true;
  }
  cancel() { this.snapshot = undefined; }
}
export const nativeVideoPort = (player: NativeVideo, available: () => boolean): Port => ({
  read: () => ({ position: player.currentTime, duration: player.duration, playing: player.playing, ready: player.status === 'readyToPlay' }),
  pause: () => player.pause(), seek: seconds => seekVideo(player, seconds), play: () => player.play(), available,
});
const inactive: Port = { read: () => ({ position: 0, duration: 0, playing: false, ready: false }), pause() {}, seek() {}, play() {}, available: () => false };

// Native events cannot overwrite a user's drag or an unconfirmed absolute seek.
export class VideoTimeline {
  state: TimelineState = { position: 0, duration: 0, dragging: false, seeking: false, finished: false, seekFailed: false };
  private resume = false;
  private pending: { fraction: number; applied: boolean; at: number } | null = null;
  constructor(private port: Port = inactive, private readonly changed: (state: TimelineState) => void, private readonly now = Date.now) {}
  bind(port: Port) { this.port = port; }
  observe(fallbackDuration = 0) {
    if (!this.port.available()) return;
    const native = this.port.read(), duration = safeDuration(native.duration) || safeDuration(fallbackDuration);
    if (this.state.dragging) { this.update({ duration }); return; }
    if (this.pending) {
      if (!this.pending.applied && native.ready && safeDuration(native.duration)) {
        const target = bounded(this.pending.fraction, 1) * native.duration;
        this.pending.applied = true; this.pending.at = this.now();
        this.port.seek(target);
        this.update({ position: target, duration: native.duration });
        if (this.resume && target < native.duration) this.port.play();
        return;
      }
      if (!this.pending.applied) { this.update({ duration }); return; }
      const target = this.pending.fraction * duration, expired = this.now() - this.pending.at >= 3000;
      if (!native.ready || Math.abs(native.position - target) > 0.6 && !expired) return;
      this.pending = null; this.resume = false;
      this.update({ seeking: false, seekFailed: expired && Math.abs(native.position - target) > 0.6,
        position: bounded(native.position, duration), duration, finished: duration > 0 && native.position >= duration - 0.05 && !native.playing });
      return;
    }
    this.update({ position: bounded(native.position, duration || Number.MAX_SAFE_INTEGER), duration,
      finished: duration > 0 && native.position >= duration - 0.05 && !native.playing });
  }
  begin(fraction: number) {
    if (!this.port.available() || !this.state.duration || !Number.isFinite(fraction)) return;
    this.resume = this.port.read().playing || this.resume;
    this.pending = null; this.port.pause();
    this.update({ dragging: true, seeking: false, finished: false, seekFailed: false, position: bounded(fraction, 1) * this.state.duration });
  }
  move(fraction: number) { if (this.state.dragging && Number.isFinite(fraction)) this.update({ position: bounded(fraction, 1) * this.state.duration }); }
  end(fraction: number) {
    if (!this.state.dragging || !this.port.available()) return;
    this.pending = { fraction: Number.isFinite(fraction) ? bounded(fraction, 1) : this.state.position / this.state.duration, applied: false, at: this.now() };
    this.update({ dragging: false, seeking: true }); this.observe(this.state.duration);
  }
  seek(fraction: number) { this.begin(fraction); this.end(fraction); }
  cancel(resume = false) {
    const shouldPlay = resume && this.resume;
    this.pending = null; this.resume = false;
    this.update({ dragging: false, seeking: false });
    if (shouldPlay && this.port.available()) this.port.play();
  }
  ended() {
    if (!this.state.dragging && !this.pending) this.update({ position: this.state.duration, finished: true });
  }
  replaying() { this.pending = null; this.resume = false; this.update({ position: 0, finished: false, seeking: false, seekFailed: false }); }
  private update(patch: Partial<TimelineState>) {
    const next = { ...this.state, ...patch };
    if (Object.keys(next).some(key => next[key as keyof TimelineState] !== this.state[key as keyof TimelineState])) { this.state = next; if (this.port.available()) this.changed(next); }
  }
}

export function videoControlPolicy({ circle, playing, revealed, finished, waiting, error, scrubbing }: { circle?: boolean; playing: boolean; revealed: boolean; finished: boolean; waiting: boolean; error: boolean; scrubbing: boolean }) {
  const shown = revealed || !playing || finished || waiting || error || scrubbing;
  // A paused/ended circle resumes on tap; a playing circle toggles without a reveal-only first tap.
  return { shown, tap: error ? 'retry' : circle ? 'toggle' : shown ? 'toggle' : 'reveal', hide: playing && !finished && !waiting && !error && !scrubbing } as const;
}

// replaceAsync assigns a source; it is not a cross-platform guarantee of decodable readiness.
export function waitForVideoReady(player: { status: string; addListener(event: 'statusChange', callback: (event: { status: string; error?: { message: string } }) => void): { remove(): void } }, signal: AbortSignal, deadline = 30000) {
  return new Promise<void>((resolve, reject) => {
    let settled = false, subscription: { remove(): void } | undefined, timer: ReturnType<typeof setTimeout> | undefined;
    const finish = (error?: Error) => { if (settled) return; settled = true; subscription?.remove(); if (timer) clearTimeout(timer); signal.removeEventListener('abort', abort); if (error) reject(error); else resolve(); };
    const abort = () => finish(new Error('Playback cancelled'));
    const status = (event: { status: string; error?: { message: string } }) => { if (event.status === 'readyToPlay') finish(); else if (event.status === 'error') finish(new Error(event.error?.message || 'Video playback error')); };
    if (signal.aborted) { abort(); return; }
    signal.addEventListener('abort', abort, { once: true });
    subscription = player.addListener('statusChange', status);
    timer = setTimeout(() => finish(new Error('Video loading timed out')), deadline);
    status({ status: player.status });
  });
}
