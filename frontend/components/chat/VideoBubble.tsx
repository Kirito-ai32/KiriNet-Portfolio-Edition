import React, { useEffect, useRef, useState } from 'react';
import { useAccountNetwork } from '../../hooks/useAccountAccess';
import { accountAccess } from '../../services/accountAccess';
import { useInteractionBlocker } from '../../hooks/useInteractionBlocker';
import { ActivityIndicator, AppState, Modal, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { VideoView, createVideoPlayer } from 'expo-video';
import { Image } from 'expo-image';
import { useEvent } from 'expo';
import { useFocusEffect } from 'expo-router';
import { mediaPlayback, sessionGuard, PlaybackGate } from '../../services/functionalChat';
import { getFreshAccessToken } from '../../services/api';
import { resolveMediaUrl } from '../../services/media';
import { mediaAppearance, MediaAppearance } from '../../constants/theme';
import { motion } from '../../constants/motion';
import { t, useTranslation } from '../../localization';
import { fitImage, photoBubbleSize } from '../../services/imageMessages';
import { NativePlayerLease } from '../../services/androidIntegration';
import { useUserStore } from '../../stores/userStore';
import { mediaTime, mediaFailure } from '../../services/mediaPresentation';
import { VideoTimeline, TimelineState, VideoSurfaceTransfer, setVideoRate, videoControlPolicy, nativeVideoPort, seekVideo, waitForVideoReady } from '../../services/videoPlayback';
import { CircleProgress, PlaybackGlyph, VideoRail, mediaChromeStyles } from './MediaChrome';
import { CircleMessagePlayer } from './CircleMessagePlayer';
import { PlaybackItem } from '../../services/playbackSessionCore';

type Props = { uri: string; poster?: string; durationMs?: number; preview?: boolean; circle?: boolean; source?: PlaybackItem; width?: number; height?: number; visible?: boolean; visibilityEpoch?: number; onLongPress?: () => void; onSelect?: () => void; disabled?: boolean; appearance?: MediaAppearance };
// Controls tick independently. The owned surface must not resynchronize its source on those renders.
const OwnedVideoSurface = React.memo(React.forwardRef<VideoView, { player: ReturnType<typeof createVideoPlayer>; circle?: boolean; onFrame(): void }>(function OwnedVideoSurface({ player, circle, onFrame }, ref) {
  return <VideoView ref={ref} player={player} style={StyleSheet.absoluteFill} contentFit={circle ? 'cover' : 'contain'} nativeControls={false} surfaceType="textureView"
    fullscreenOptions={{ enable: false }} onFirstFrameRender={onFrame} />;
}));
export function VideoBubble(props: Props) {
  const networkAllowed = useAccountNetwork();
  const epoch = props.visibilityEpoch || 0;
  const account = useUserStore(state => `${state.user?.id || ''}:${state.sessionRevision}`);
  const generation = `${account}:${epoch}`;
  const [openedAt, setOpenedAt] = useState<string | null>(props.preview ? generation : null);
  const opened = networkAllowed && props.visible !== false && openedAt === generation;
  const viewport = useWindowDimensions();
  const appearance = props.appearance || mediaAppearance, styles = mediaChromeStyles(appearance);
  // Metadata/ACK may arrive later. They must not remeasure an already visible row.
  const [aspect] = useState(() => ({ width: props.width, height: props.height }));
  const size = props.circle ? { width: Math.min(appearance.circleSize, viewport.width - 80), height: Math.min(appearance.circleSize, viewport.width - 80) }
    : props.preview ? fitImage(aspect.width, aspect.height, viewport.width - 48, Math.min(320, viewport.height * 0.36)) : photoBubbleSize(aspect.width, aspect.height, viewport.width);
  const token = useUserStore(state => state.tokens?.access_token);
  useTranslation();
  if (props.circle && props.source && !props.preview) return <CircleMessagePlayer item={props.source} size={size.width} visible={props.visible} disabled={props.disabled} onLongPress={props.onLongPress} onSelect={props.onSelect} appearance={appearance} />;
  return <View style={{ ...size, overflow: 'hidden', borderRadius: props.circle ? size.width / 2 : appearance.radius, backgroundColor: appearance.background, borderWidth: props.circle ? 0 : 1, borderColor: appearance.border }}>
    {props.poster && networkAllowed && <Image source={{ uri: resolveMediaUrl(props.poster), headers: token ? { Authorization: `Bearer ${token}` } : undefined }} style={StyleSheet.absoluteFill} contentFit="cover" transition={0} />}
    {opened ? <VideoPlayback {...props} circleSize={size.width} /> : <TouchableOpacity style={styles.center} disabled={props.disabled || props.visible === false} onPress={() => props.onSelect ? props.onSelect() : setOpenedAt(generation)} onLongPress={props.onLongPress} accessibilityRole="button" accessibilityLabel={t('functional.play')}><PlaybackGlyph appearance={appearance} /><Text style={[styles.initialTime, props.circle && { right: size.width / 2 - 24, bottom: 12 }]}>{props.durationMs ? mediaTime(props.durationMs / 1000) : '--:--'}</Text></TouchableOpacity>}
  </View>;
}
function VideoPlayback(props: Props & { circleSize: number }) {
  const [lease, setLease] = useState<NativePlayerLease<ReturnType<typeof createVideoPlayer>> | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const owner = new NativePlayerLease(createVideoPlayer(null));
    owner.player.timeUpdateEventInterval = 0.25;
    void Promise.resolve().then(() => { if (owner.alive) setLease(owner); });
    const unsubscribe = accountAccess.subscribe(() => { if (!accountAccess.allowed()) owner.dispose(); });
    return () => { unsubscribe(); mediaPlayback.release(owner.pause); owner.dispose(); };
  }, [attempt]);
  const appearance = props.appearance || mediaAppearance;
  return lease ? <PlaybackSurface key={attempt} {...props} lease={lease} onReset={() => { setLease(null); setAttempt(value => value + 1); }} /> : <View style={mediaChromeStyles(appearance).center}><ActivityIndicator color={appearance.primary} /></View>;
}
function PlaybackSurface({ uri, circle, circleSize, durationMs, onLongPress, onSelect, disabled, appearance = mediaAppearance, lease, onReset }: Props & { circleSize: number; lease: NativePlayerLease<ReturnType<typeof createVideoPlayer>>; onReset: () => void }) {
  useTranslation();
  const styles = mediaChromeStyles(appearance);
  const [loaded, setLoaded] = useState(false), [failed, setFailed] = useState<'network' | 'server' | 'playback' | null>(null);
  const [frame, setFrame] = useState(false);
  const [controls, setControls] = useState(true);
  const controlsTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const player = lease.player;
  const [gate] = useState(() => new PlaybackGate());
  const lifecycle = useRef({ foreground: AppState.currentState === 'active' || AppState.currentState == null, focused: true, enabled: !disabled, mounted: true });
  const loadedUri = useRef(''), timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const video = useRef<VideoView>(null);
  const full = useRef(false);
  const [fullscreen, setFullscreen] = useState(false);
  useInteractionBlocker('modal', fullscreen);
  const [rate, setRate] = useState(1);
  const [transfer] = useState(() => new VideoSurfaceTransfer());
  const insets = useSafeAreaInsets();
  const readiness = useRef<AbortController | null>(null);
  const [timelineState, setTimelineState] = useState<TimelineState>({ position: 0, duration: 0, dragging: false, seeking: false, finished: false, seekFailed: false });
  const [timeline] = useState(() => new VideoTimeline(undefined, setTimelineState));
  useEffect(() => { timeline.bind(nativeVideoPort(player, () => lease.alive && lifecycle.current.mounted && lifecycle.current.foreground && lifecycle.current.focused && lifecycle.current.enabled)); }, [timeline, player, lease]);
  const pause = React.useCallback(() => { gate.invalidate(); readiness.current?.abort(); timeline.cancel(); lease.pause(); if (timer.current) clearTimeout(timer.current); timer.current = undefined; }, [gate, lease, timeline]);
  const statusEvent = useEvent(player, 'statusChange', { status: player.status });
  const { status } = statusEvent;
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  const { position: currentTime, duration: total, finished: ended } = timelineState;
  const clearTimer = () => { if (timer.current) clearTimeout(timer.current); timer.current = undefined; };
  useEffect(() => {
    const sample = () => { if (lease.alive) { try { timeline.observe((durationMs || 0) / 1000); } catch (error) { timeline.cancel(); setFailed(mediaFailure(error)); } } };
    const subscriptions = [player.addListener('timeUpdate', sample), player.addListener('statusChange', sample), player.addListener('sourceLoad', sample),
      player.addListener('playingChange', event => { if (lease.alive && event.isPlaying) { const life = lifecycle.current; if (!life.mounted || !life.foreground || !life.focused || !life.enabled) pause(); else mediaPlayback.claim(pause); } }),
      player.addListener('playToEnd', () => { if (lease.alive) { if (!timeline.state.dragging && !timeline.state.seeking) lease.pause(); timeline.ended(); } })];
    sample();
    return () => subscriptions.forEach(subscription => subscription.remove());
  }, [player, lease, timeline, durationMs, pause]);
  useEffect(() => {
    const life = lifecycle.current;
    const sub = AppState.addEventListener('change', state => { life.foreground = state === 'active'; gate.setAvailable(life.foreground && life.focused && life.enabled); if (!life.foreground) pause(); });
    life.mounted = true;
    return () => { life.mounted = false; sub.remove(); gate.setAvailable(false); clearTimer(); pause(); mediaPlayback.release(pause); if (controlsTimer.current) clearTimeout(controlsTimer.current); };
  }, [pause, gate]);
  useEffect(() => { const life = lifecycle.current; life.enabled = !disabled; gate.setAvailable(life.foreground && life.focused && life.enabled); if (disabled) pause(); }, [disabled, pause, gate]);
  useFocusEffect(React.useCallback(() => {
    const life = lifecycle.current; life.focused = true; gate.setAvailable(life.foreground && life.enabled);
    return () => { life.focused = false; gate.setAvailable(false); pause(); full.current = false; setFullscreen(false); };
  }, [pause, gate]));
  useEffect(() => {
    clearTimer();
    if (status === 'loading') timer.current = setTimeout(() => { if (lease.alive) { pause(); setFailed('network'); } }, 30000);
    return clearTimer;
  }, [status, lease, pause]);
  const toggle = async () => {
    transfer.cancel();
    if (onSelect) { onSelect(); return; }
    if (disabled || !lease.alive) return;
    const ticket = gate.begin(); if (ticket === null) return;
    const current = sessionGuard();
    try {
      setFailed(null);
      setControls(true);
      if (isPlaying && !ended) { pause(); return; }
      mediaPlayback.claim(pause);
      if (!loaded || status === 'error' || loadedUri.current !== uri) {
        const position = ended ? 0 : player.currentTime;
        const token = /^https?:/i.test(resolveMediaUrl(uri)) ? await getFreshAccessToken() : undefined;
        if (!current() || !gate.valid(ticket) || !lease.alive) return;
        timeline.cancel(); setFrame(false);
        await lease.replace(() => player.replaceAsync({ uri: resolveMediaUrl(uri), headers: token ? { Authorization: `Bearer ${token}` } : undefined, useCaching: false }));
        if (!current() || !gate.valid(ticket) || !lease.alive) { pause(); return; }
        loadedUri.current = uri; setLoaded(true);
        if (position > 0 && Number.isFinite(position)) seekVideo(player, Math.min(position, player.duration || position));
      }
      const ready = new AbortController(); readiness.current = ready;
      await waitForVideoReady(player, ready.signal);
      if (!current() || !gate.valid(ticket) || !lease.alive) return;
      if (ended || player.duration > 0 && player.currentTime >= player.duration - 0.1) player.replay();
      timeline.replaying(); timeline.observe((durationMs || 0) / 1000);
      mediaPlayback.claim(pause); player.play(); clearTimer();
      timer.current = setTimeout(() => { if (lease.alive && gate.valid(ticket) && player.status === 'loading') { pause(); setFailed('network'); } }, 30000);
    } catch (error) { if (lease.alive && current() && gate.valid(ticket)) { setLoaded(false); setFailed(mediaFailure(error)); } }
    finally { gate.finish(ticket); }
  };
  useEffect(() => { let active = true; void Promise.resolve().then(() => { if (active && lease.alive) void toggle(); });
    return () => { active = false; };
    // One initial Play per owned player, not on ACK/source/status/locale renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lease]);
  const error = failed || (status === 'error' ? mediaFailure(statusEvent.error) : null);
  const waiting = status === 'loading' && !error;
  const policy = videoControlPolicy({ circle, playing: isPlaying, revealed: controls, finished: ended, waiting, error: Boolean(error), scrubbing: timelineState.dragging || timelineState.seeking });
  const { shown } = policy;
  useEffect(() => {
    if (policy.hide) controlsTimer.current = setTimeout(() => setControls(false), motion.controlsHide);
    return () => { if (controlsTimer.current) clearTimeout(controlsTimer.current); };
  }, [policy.hide]);
  const reveal = () => {
    setControls(true); if (controlsTimer.current) clearTimeout(controlsTimer.current);
    if (policy.hide) controlsTimer.current = setTimeout(() => setControls(false), motion.controlsHide);
  };
  const seek = (fraction: number) => { if (!disabled && loaded && !onSelect && !error) { transfer.cancel(); reveal(); try { timeline.seek(fraction); } catch (failure) { timeline.cancel(); setFailed(mediaFailure(failure)); } } };
  const scrub = { start: (fraction: number) => { reveal(); timeline.begin(fraction); }, move: (fraction: number) => timeline.move(fraction), end: (fraction: number) => { try { timeline.end(fraction); } catch (failure) { timeline.cancel(); setFailed(mediaFailure(failure)); } }, cancel: () => { timeline.cancel(true); timeline.observe((durationMs || 0) / 1000); } };
  const enterFullscreen = async () => {
    if (!lease.alive || !loaded || disabled || onSelect || full.current) return;
    timeline.cancel(true); full.current = true;
    transfer.capture(player); setFrame(false);
    setFullscreen(true); setControls(true);
  };
  const onExit = React.useCallback(() => { full.current = false; if (lease.alive && lifecycle.current.mounted) { transfer.capture(lease.player); setFrame(false); setFullscreen(false); timeline.cancel(true); timeline.observe(); setControls(true); } }, [lease, timeline, transfer]);
  const onFrame = React.useCallback(() => { if (lease.alive && lifecycle.current.mounted) { transfer.restore(lease.player); setFrame(true); } }, [lease, transfer]);
  const content = <View style={{ flex: 1 }}>
    <View style={[StyleSheet.absoluteFill, { opacity: frame ? 1 : 0 }]}><OwnedVideoSurface ref={video} player={player} circle={circle && !fullscreen} onFrame={onFrame} /></View>
    <TouchableOpacity accessibilityRole="button" disabled={disabled} onPress={() => { if (onSelect) onSelect(); else if (policy.tap === 'reveal') reveal(); else if (policy.tap === 'retry') onReset(); else { reveal(); void toggle(); } }} onLongPress={onLongPress} accessibilityLabel={t(policy.tap === 'reveal' ? 'pass3.showControls' : error ? 'functional.retry' : ended ? 'media.replay' : isPlaying ? 'functional.pause' : 'functional.play')} style={[styles.center, !circle && { bottom: appearance.footer }]}>
      <View testID="media-playback-controls" pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center, { opacity: shown ? 1 : 0 }]}>
      <PlaybackGlyph playing={isPlaying} ended={ended} waiting={waiting} error={Boolean(error)} appearance={appearance} />
      </View>
    </TouchableOpacity>
    {circle && !fullscreen ? <><CircleProgress size={circleSize} progress={total ? currentTime / total : 0} onSeek={seek} disabled={disabled || !loaded || Boolean(error) || Boolean(onSelect)} appearance={appearance} /><Text pointerEvents="none" style={[styles.initialTime, { right: circleSize / 2 - 24, bottom: 12 }]}>{mediaTime(currentTime)}{!isPlaying && total > 0 ? ` / ${mediaTime(total)}` : ''}</Text></>
      : <VideoRail position={currentTime} duration={total} shown={shown || fullscreen} disabled={Boolean(disabled || !loaded || error || onSelect)} onSeek={seek} scrub={scrub} onFullscreen={() => { if (fullscreen) onExit(); else void enterFullscreen(); }} appearance={appearance} />}
    {fullscreen && <View style={{ position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-between' }}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('ui.close')} onPress={onExit} style={{ width: appearance.control, height: appearance.control, alignItems: 'center', justifyContent: 'center', backgroundColor: appearance.glass }}><Ionicons name="close" color={appearance.text} size={appearance.icon} /></TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('media.speed')} onPress={() => { const next = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1; if (lease.alive) { setVideoRate(player, next); setRate(next); } }} style={{ minWidth: appearance.control, height: appearance.control, alignItems: 'center', justifyContent: 'center', backgroundColor: appearance.glass }}><Text style={{ color: appearance.text }}>{t('media.rate', { value: rate })}</Text></TouchableOpacity>
    </View>}
    {(error || waiting || timelineState.seekFailed) && <Text pointerEvents="none" accessibilityLiveRegion="polite" numberOfLines={1} style={[styles.notice, circle && { bottom: 35, fontSize: appearance.timeSize }]}>{error ? t(error === 'server' ? 'media.serverError' : error === 'network' ? 'media.networkError' : 'media.playbackError') : timelineState.seekFailed ? t('media.seekFailed') : t(frame ? 'media.buffering' : 'media.loading')}</Text>}
  </View>;
  // Exactly one surface is mounted. The decoder, timeline and source survive the transfer.
  return fullscreen ? <Modal visible animationType="none" onRequestClose={onExit} supportedOrientations={['portrait', 'landscape']}>
    <View testID="fullscreen-video" style={{ flex: 1, backgroundColor: appearance.background, paddingTop: insets.top, paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }}>{content}</View>
  </Modal> : content;
}
