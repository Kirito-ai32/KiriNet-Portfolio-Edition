import { create } from 'zustand';
import { createAudioPlayer, setAudioModeAsync, AudioStatus } from 'expo-audio';
import { getFreshAccessToken } from './api';
import { resolveMediaUrl } from './media';
import { mediaPlayback, sessionGuard } from './functionalChat';
import { useMediaSettingsStore } from '../stores/mediaSettingsStore';
import { PlaybackItem } from './playbackSessionCore';
import { activatePlayback, clearPlayback } from './playbackSessionState';
import { accountAccess } from './accountAccess';

export type AudioItem = { key: string; uri: string; title: string; artist?: string; duration?: number; source?: PlaybackItem };
export type PlaybackState = { playing: boolean; time: number; duration: number; buffering: boolean; error: boolean; speed: number };
export const idleAudio: PlaybackState = { playing: false, time: 0, duration: 0, buffering: false, error: false, speed: 1 };
export const useAudioSession = create<{ key: string; state: PlaybackState }>(() => ({ key: '', state: idleAudio }));

// The player belongs to the authenticated app session, never to a virtualized row or route.
let player: ReturnType<typeof createAudioPlayer> | undefined;
let listener: { remove: () => void } | undefined;
let generation = 0;
let item: AudioItem | undefined;
let loaded = false;
let preparing: number | undefined;
let sourceAssigned = false;
let watchdog: ReturnType<typeof setTimeout> | undefined;
let completed: ((item: AudioItem) => void) | undefined;
const speeds = new Map<string, number>();
const patch = (value: Partial<PlaybackState>) => useAudioSession.setState(previous => ({ state: { ...previous.state, ...value } }));
const clearWatchdog = () => { if (watchdog) clearTimeout(watchdog); watchdog = undefined; };
const cleanup = (operation: () => void) => { try { operation(); } catch { /* A failed native object must not retain JS ownership or block account cleanup. */ } };
const pausePlayer = () => {
  if (player) { cleanup(() => player!.pause()); cleanup(() => player!.setActiveForLockScreen(false)); }
  patch({ playing: false, buffering: false }); clearWatchdog();
};
const pause = () => { generation++; preparing = undefined; pausePlayer(); };
function ownedPlayer() {
  if (player) return player;
  player = createAudioPlayer(null, { updateInterval: 250, keepAudioSessionActive: false });
  const owned = player;
  listener = player.addListener('playbackStatusUpdate', (status: AudioStatus) => {
    if (!item || player !== owned || !sourceAssigned) return;
    loaded = status.isLoaded;
    if (loaded) clearWatchdog();
    patch({ playing: status.playing, time: status.currentTime, duration: status.duration || item.duration || 0,
      buffering: !status.error && (status.isBuffering || !status.isLoaded), error: Boolean(status.error) });
    if (status.error || status.didJustFinish) { clearWatchdog(); cleanup(() => player?.setActiveForLockScreen(false)); }
    if (status.didJustFinish && item) completed?.(item);
  });
  return player;
}
export const audioSession = {
  async toggle(next: AudioItem) {
    if (!accountAccess.allowed()) return;
    if (preparing !== undefined) { if (item?.key === next.key) { pause(); return; } generation++; preparing = undefined; }
    const ticket = ++generation, current = sessionGuard();
    preparing = ticket;
    try {
      const owned = ownedPlayer();
      if (item?.key === next.key && owned.playing) { pause(); return; }
      if (item?.key !== next.key || !sourceAssigned || useAudioSession.getState().state.error) {
        pausePlayer(); item = next; loaded = false; sourceAssigned = false;
        useAudioSession.setState({ key: next.key, state: { ...idleAudio, duration: next.duration || 0, buffering: true, speed: speeds.get(next.key) || useMediaSettingsStore.getState().value.voiceSpeed } });
        mediaPlayback.claim(pause);
        if (next.source) activatePlayback(next.source);
        const uri = resolveMediaUrl(next.uri);
        if (!uri) throw new Error('No media');
        const token = /^https?:/i.test(uri) ? await getFreshAccessToken() : undefined;
        if (ticket !== generation || !current()) return;
        sourceAssigned = true;
        owned.replace({ uri, headers: token ? { Authorization: `Bearer ${token}` } : undefined });
      } else if (loaded && owned.duration > 0 && owned.currentTime >= owned.duration - 0.1) await owned.seekTo(0);
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' });
      if (ticket !== generation || !current()) return;
      mediaPlayback.claim(pause);
      if (next.source) activatePlayback(next.source);
      owned.setPlaybackRate(useAudioSession.getState().state.speed);
      owned.setActiveForLockScreen(true, { title: next.title, artist: next.artist });
      owned.play();
      clearWatchdog();
      if (!loaded) watchdog = setTimeout(() => { if (ticket === generation && !loaded) { pause(); patch({ error: true }); } }, 30000);
    } catch { if (ticket === generation && current()) { pausePlayer(); patch({ error: true }); } }
    finally { if (preparing === ticket) preparing = undefined; }
  },
  async seek(key: string, fraction: number) {
    if (!player || item?.key !== key || !loaded || !Number.isFinite(fraction)) return;
    const ticket = generation;
    try { await player.seekTo(Math.max(0, Math.min(1, fraction)) * (player.duration || item.duration || 0)); }
    catch { if (ticket === generation) patch({ error: true }); }
  },
  speed(key: string, speed: number) {
    if (![1, 1.5, 2].includes(speed)) return;
    speeds.set(key, speed);
    while (speeds.size > 100) speeds.delete(speeds.keys().next().value!);
    if (item?.key === key && player) { try { player.setPlaybackRate(speed); patch({ speed }); } catch { pause(); patch({ error: true }); } }
  },
  preferredSpeed(key: string, fallback: number) { return speeds.get(key) || fallback; },
  pause,
  current() { return item; },
  onCompleted(callback: (item: AudioItem) => void) { completed = callback; },
  reset() {
    const previousKey = item?.key;
    pause(); sourceAssigned = false;
    if (listener) cleanup(() => listener!.remove()); listener = undefined;
    mediaPlayback.release(pause);
    const discarded = player; player = undefined; item = undefined; loaded = false; speeds.clear();
    useAudioSession.setState({ key: '', state: idleAudio }); if (previousKey) clearPlayback(previousKey);
    if (discarded) cleanup(() => discarded.release());
  },
};
accountAccess.subscribe(() => { if (!accountAccess.allowed()) audioSession.reset(); });
