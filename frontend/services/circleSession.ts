import { create } from 'zustand';
import { createVideoPlayer } from 'expo-video';
import { NativePlayerLease } from './androidIntegration';
import { getFreshAccessToken } from './api';
import { resolveMediaUrl } from './media';
import { mediaPlayback, sessionGuard } from './functionalChat';
import { PlaybackItem } from './playbackSessionCore';
import { activatePlayback, clearPlayback } from './playbackSessionState';
import { VideoSurfaceTransfer, waitForVideoReady } from './videoPlayback';
import { PlaybackState, idleAudio } from './audioSession';
import { accountAccess } from './accountAccess';

export type CircleRect = { key: string; x: number; y: number; size: number };
export const useCircleSession = create<{ key: string; lease?: NativePlayerLease<ReturnType<typeof createVideoPlayer>>; state: PlaybackState; inline?: CircleRect }>(() => ({ key: '', state: idleAudio }));
let item: PlaybackItem | undefined, generation = 0, foreground = true;
let subscriptions: { remove(): void }[] = [], readiness: AbortController | undefined, watchdog: ReturnType<typeof setTimeout> | undefined;
const anchors = new Map<string, () => void>();
const transfer = new VideoSurfaceTransfer();
const patch = (values: Partial<PlaybackState>) => useCircleSession.setState(previous => ({ state: { ...previous.state, ...values } }));
const clearWatchdog = () => { if (watchdog) clearTimeout(watchdog); watchdog = undefined; };
const fail = () => {
  ++generation; readiness?.abort(); readiness = undefined; clearWatchdog();
  const previous = useCircleSession.getState();
  patch({ playing: false, buffering: false, error: true });
  if (!previous.state.error) previous.lease?.pause();
};
function stop() {
  ++generation; readiness?.abort(); readiness = undefined; clearWatchdog();
  transfer.cancel();
  const key = item?.key; item = undefined;
  const discarded = subscriptions; subscriptions = [];
  const lease = useCircleSession.getState().lease;
  mediaPlayback.release(stop);
  useCircleSession.setState({ key: '', lease: undefined, state: idleAudio, inline: undefined });
  if (key) clearPlayback(key);
  discarded.forEach(sub => { try { sub.remove(); } catch { /* Remove the remaining listeners even after a native failure. */ } });
  try { lease?.dispose(); } catch { /* Ownership is cleared before releasing a failed decoder. */ }
}
export const circleSession = {
  async toggle(next: PlaybackItem) {
    if (!accountAccess.allowed()) return;
    transfer.cancel();
    const old = useCircleSession.getState();
    if (old.key === next.key && old.lease?.alive && !old.state.error) {
      try {
        if (old.state.playing) { this.pause(); return; }
        if (!foreground || old.lease.player.status !== 'readyToPlay') return;
        mediaPlayback.claim(stop); activatePlayback(next);
        if (old.lease.player.currentTime >= old.lease.player.duration - 0.1) old.lease.player.replay();
        old.lease.player.play();
      } catch { fail(); }
      return;
    }
    stop(); if (!foreground) return;
    const ticket = ++generation, current = sessionGuard(); item = next;
    let lease: NativePlayerLease<ReturnType<typeof createVideoPlayer>> | undefined;
    useCircleSession.setState({ key: next.key, state: { ...idleAudio, duration: next.duration || 0, buffering: true } });
    mediaPlayback.claim(stop); activatePlayback(next);
    const active = () => ticket === generation && current();
    const owned = () => current() && lease?.alive && useCircleSession.getState().lease === lease;
    try {
      lease = new NativePlayerLease(createVideoPlayer(null)); const player = lease.player;
      useCircleSession.setState({ lease });
      player.timeUpdateEventInterval = 0.25; player.audioMixingMode = 'doNotMix';
      const sample = () => {
        if (!owned()) return;
        if (useCircleSession.getState().state.error) return 'error';
        try {
          const status = player.status;
          if (status === 'error') { fail(); return status; }
          patch({ time: player.currentTime, duration: player.duration || next.duration || 0, playing: player.playing,
            buffering: status === 'loading' || status === 'idle', error: false });
          return status;
        } catch { fail(); return 'error'; }
      };
      subscriptions.push(player.addListener('timeUpdate', sample));
      subscriptions.push(player.addListener('playingChange', sample));
      subscriptions.push(player.addListener('sourceLoad', sample));
      subscriptions.push(player.addListener('statusChange', () => {
        const status = sample(); clearWatchdog();
        if (owned() && status === 'loading') watchdog = setTimeout(() => { if (owned()) fail(); }, 30000);
      }));
      subscriptions.push(player.addListener('playToEnd', () => { if (owned()) { try { lease?.pause(); patch({ playing: false, time: player.duration, buffering: false }); } catch { fail(); } } }));
      const uri = resolveMediaUrl(next.uri);
      if (!uri) throw new Error('No media');
      const token = /^https?:/i.test(uri) ? await getFreshAccessToken() : undefined;
      if (!active()) return;
      await lease.replace(() => player.replaceAsync({ uri, headers: token ? { Authorization: `Bearer ${token}` } : undefined, useCaching: false }));
      if (!active()) return;
      readiness = new AbortController(); await waitForVideoReady(player, readiness.signal);
      if (!active() || !foreground) return;
      mediaPlayback.claim(stop); player.play(); sample();
    } catch { if (active()) fail(); }
  },
  pause() { transfer.cancel(); ++generation; readiness?.abort(); readiness = undefined; clearWatchdog(); useCircleSession.getState().lease?.pause(); patch({ playing: false, buffering: false }); },
  seek(fraction: number) {
    transfer.cancel();
    const { lease, state } = useCircleSession.getState(); if (!lease?.alive || state.error || !Number.isFinite(fraction)) return;
    try {
      if (lease.player.status !== 'readyToPlay') return;
      lease.player.currentTime = Math.max(0, Math.min(1, fraction)) * (lease.player.duration || state.duration); patch({ time: lease.player.currentTime });
    } catch { fail(); }
  },
  speed(speed: number) { const lease = useCircleSession.getState().lease; if (lease?.alive && [1, 1.5, 2].includes(speed)) { try { lease.player.playbackRate = speed; patch({ speed }); } catch { fail(); } } },
  inline(rect?: CircleRect) { const old = useCircleSession.getState().inline; if (!rect || old?.key !== rect.key || Math.abs(old.x - rect.x) > 0.5 || Math.abs(old.y - rect.y) > 0.5 || old.size !== rect.size) useCircleSession.setState({ inline: rect }); },
  registerInline(key: string, measure: () => void) { anchors.set(key, measure); return () => { if (anchors.get(key) === measure) { anchors.delete(key); if (useCircleSession.getState().inline?.key === key) this.inline(); } }; },
  updateInline() { const key = useCircleSession.getState().key; if (key) anchors.get(key)?.(); },
  captureSurface(player: ReturnType<typeof createVideoPlayer>) { if (useCircleSession.getState().lease?.player !== player) return; try { if (player.status === 'readyToPlay') transfer.capture(player); } catch { fail(); } },
  restoreSurface() { const { lease, state } = useCircleSession.getState(); if (lease?.alive && foreground && !state.error) { try { transfer.restore(lease.player); } catch { fail(); } } },
  setForeground(value: boolean) { foreground = value; if (!value) this.pause(); },
  current() { return item; }, stop,
};

accountAccess.subscribe(() => { if (!accountAccess.allowed()) stop(); });
