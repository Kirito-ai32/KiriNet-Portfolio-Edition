import React, { useEffect, useLayoutEffect, useState } from 'react';
import { AppState, Keyboard, Modal, PanResponder, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { VideoView } from 'expo-video';
import { useGlobalSearchParams, usePathname, useRouter, useSegments } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MediaAppearance } from '../../constants/theme';
import { useAudioSession } from '../../services/audioSession';
import { circleSession, useCircleSession } from '../../services/circleSession';
import { usePlaybackSession } from '../../services/playbackSessionState';
import { mediaSession } from '../../services/mediaSession';
import { mediaTime, nextPlaybackSpeed } from '../../services/mediaPresentation';
import { CircleProgress, PlaybackGlyph } from '../chat/MediaChrome';
import { MediaArtwork, MediaButton, MediaProgress, MediaStatus, mediaPlayerStyles } from './MediaPlayerChrome';
import { Backdrop } from '../ui/Backdrop';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { t, useTranslation } from '../../localization';
import { motion } from '../../constants/motion';
import { utcTime } from '../../services/conversationState';
import { miniPlayerLayout } from '../../services/miniPlayerLayout';
import { usePlaybackLayout } from '../../services/playbackLayout';
import { usePlayerAppearance } from '../../hooks/usePlayerAppearance';
import { MiniPlayerCard } from './MiniPlayerCard';
import { KiriIslandHost } from './KiriIslandHost';
import { islandReservedInset } from '../../services/islandAppearance';
import { useInteractionBlocker } from '../../hooks/useInteractionBlocker';

const CircleVideoSurface = React.memo(function CircleVideoSurface({ player }: { player: NonNullable<React.ComponentProps<typeof VideoView>['player']> }) {
  useLayoutEffect(() => () => circleSession.captureSurface(player), [player]);
  return <VideoView player={player} onFirstFrameRender={circleSession.restoreSurface} nativeControls={false} fullscreenOptions={{ enable: false }} surfaceType="textureView" contentFit="cover" pointerEvents="none" style={StyleSheet.absoluteFill} />;
});

export function useMiniPlayerInset() { const appearance = usePlayerAppearance(); return usePlaybackSession(state => state.item ? state.item.kind === 'circle' ? appearance.miniHeight + appearance.inset + appearance.floatingCircle + appearance.inset : islandReservedInset(appearance) : 0); }

export function MediaSessionHost({ appearance: override }: { appearance?: MediaAppearance }) {
  const preference = usePlayerAppearance(), appearance = override || preference;
  useTranslation();
  const { item, queue, expanded } = usePlaybackSession(), audio = useAudioSession(), circle = useCircleSession();
  useInteractionBlocker('modal', expanded);
  const insets = useSafeAreaInsets(), viewport = useWindowDimensions(), router = useRouter(), segments = useSegments(), params = useGlobalSearchParams(), path = usePathname();
  const composer = usePlaybackLayout(s => s.composer?.path === path ? s.composer.height : undefined);
  const reduced = useReducedMotion(), styles = mediaPlayerStyles(appearance);
  const [queueOpen, setQueueOpen] = useState(false), [keyboard, setKeyboard] = useState<number>(), [revealed, setRevealed] = useState(true);
  const isCircle = item?.kind === 'circle', state = isCircle ? circle.state : audio.state;
  const inTabs = segments[0] === '(tabs)', sourceChat = segments[0] === 'chat' && String(params.id) === item?.conversationId;
  const inline = isCircle && sourceChat && !expanded && keyboard === undefined && circle.inline?.key === item.key ? circle.inline : undefined;
  useEffect(() => { const show = Keyboard.addListener('keyboardDidShow', e => setKeyboard(e.endCoordinates.screenY)), hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(undefined)); return () => { show.remove(); hide.remove(); }; }, []);
  useEffect(() => { circleSession.setForeground(AppState.currentState === 'active' || AppState.currentState == null); const sub = AppState.addEventListener('change', value => circleSession.setForeground(value === 'active')); return () => sub.remove(); }, []);
  useEffect(() => { let active = true; void Promise.resolve().then(() => { if (active) setRevealed(true); }); const timer = state.playing ? setTimeout(() => setRevealed(false), motion.controlsHide) : undefined; return () => { active = false; if (timer) clearTimeout(timer); }; }, [state.playing, item?.key]);
  useEffect(() => {
    if (!item?.expiresAt) return;
    const timer = setInterval(() => { if (item.expiresAt && utcTime(item.expiresAt) <= Date.now()) mediaSession.invalidate(item.conversationId, item.messageId); }, 1000);
    return () => clearInterval(timer);
  }, [item]);
  const [swipe] = useState(() => PanResponder.create({ onMoveShouldSetPanResponder: (_event, gesture) => Boolean(usePlaybackSession.getState().item?.kind === 'circle' && Math.abs(gesture.dx) > 24 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5),
    onPanResponderRelease: (_event, gesture) => { if (Math.abs(gesture.dx) > 40) mediaSession.step(gesture.dx < 0 ? 1 : -1); } }));
  if (!item) return null;
  const returnToMessage = () => { mediaSession.expand(false); router.push({ pathname: '/chat/[id]', params: { id: item.conversationId, focusMessage: item.messageId } }); };
  const play = () => { void mediaSession.toggle(); }, stop = () => { setQueueOpen(false); mediaSession.stop(); };
  const label = t(state.error ? 'functional.retry' : state.playing ? 'functional.pause' : 'functional.play');
  const placement = miniPlayerLayout({ height: viewport.height, top: insets.top, bottom: insets.bottom, keyboardTop: keyboard, inTabs, circle: isCircle, composer: composer ?? (segments[0] === 'chat' ? appearance.composerClearance : undefined), appearance });
  const circleSize = expanded ? Math.min(appearance.expandedArtwork, viewport.width - appearance.inset * 4, viewport.height * 0.4) : inline?.size || placement.circleSize;
  // This is the ONLY VideoView for the shared circle decoder, including inline chat.
  const circleSurface = isCircle && circle.lease?.alive ? <View testID="circle-player" {...(!inline ? swipe.panHandlers : {})} style={{ width: circleSize, height: circleSize, borderRadius: circleSize / 2, overflow: 'hidden', backgroundColor: appearance.background }}>
    <CircleVideoSurface player={circle.lease.player} />
    <TouchableOpacity style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]} accessibilityRole="button" accessibilityLabel={label} onPress={play}>
      <View pointerEvents="none" style={{ opacity: revealed || !state.playing || state.buffering || state.error ? 1 : 0 }}><PlaybackGlyph playing={state.playing} waiting={state.buffering} error={state.error} appearance={appearance} /></View>
    </TouchableOpacity>
    <CircleProgress size={circleSize} progress={state.duration ? state.time / state.duration : 0} onSeek={fraction => mediaSession.seek(fraction)} disabled={state.error} appearance={appearance} />
  </View> : null;
  const compact = <MiniPlayerCard item={item} state={state} onSource={returnToMessage} onExpand={() => { setQueueOpen(false); mediaSession.expand(); }} onToggle={play} onStop={stop} appearance={appearance} />;
  const queueIndex = queue.findIndex(row => row.key === item.key);
  const expandedContent = <View style={{ flex: 1, backgroundColor: appearance.background, paddingTop: insets.top, paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }}><Backdrop subtle />
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: appearance.inset }}><MediaButton icon="chevron-down" label={t('pass5.minimizePlayer')} onPress={() => { setQueueOpen(false); mediaSession.expand(false); }} appearance={appearance} /><Text style={[styles.title, { alignSelf: 'center' }]}>{t(queueOpen ? 'pass5.queue' : 'pass5.player')}</Text><MediaButton icon="close" label={t('pass5.stopPlayer')} onPress={stop} appearance={appearance} /></View>
    <ScrollView contentContainerStyle={styles.expanded}>
      {queueOpen ? queue.map(track => <TouchableOpacity key={track.key} accessibilityRole="button" accessibilityState={{ selected: track.key === item.key }} onPress={() => { mediaSession.select(track.key); setQueueOpen(false); }} style={[styles.queue, track.key === item.key && { borderColor: appearance.primary, backgroundColor: appearance.glass }]}>
        <MediaArtwork item={track} size={appearance.miniArtwork} appearance={appearance} /><View style={{ flex: 1 }}><Text style={styles.title} numberOfLines={1}>{track.title}</Text>{track.artist && <Text style={styles.detail} numberOfLines={1}>{track.artist}</Text>}</View><Text style={styles.detail}>{mediaTime(track.duration)}</Text>
      </TouchableOpacity>) : <>
        <View style={{ alignItems: 'center', paddingVertical: appearance.inset }}>{isCircle ? circleSurface : <MediaArtwork item={item} size={Math.min(appearance.expandedArtwork, viewport.width - appearance.inset * 4, viewport.height * 0.38)} appearance={appearance} />}</View>
        <Text style={[styles.title, { fontSize: appearance.playerTitleSize + 6 }]}>{item.title}</Text>{item.artist && <Text style={styles.detail}>{item.artist}</Text>}
        <MediaProgress item={item} state={state} onSeek={fraction => mediaSession.seek(fraction)} appearance={appearance} /><MediaStatus state={state} appearance={appearance} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly' }}>
          {queue.length > 1 && <MediaButton icon="play-skip-back" label={t('pass5.previous')} disabled={queueIndex <= 0} onPress={() => mediaSession.step(-1)} appearance={appearance} />}
          <MediaButton icon="play-back" label={t('pass5.backward')} disabled={!state.duration} onPress={() => mediaSession.seek((state.time - 15) / state.duration)} appearance={appearance} />
          <MediaButton icon={state.error ? 'refresh' : state.playing ? 'pause' : 'play'} label={label} onPress={play} appearance={appearance} />
          <MediaButton icon="play-forward" label={t('pass5.forward')} disabled={!state.duration} onPress={() => mediaSession.seek((state.time + 15) / state.duration)} appearance={appearance} />
          {queue.length > 1 && <MediaButton icon="play-skip-forward" label={t('pass5.next')} disabled={queueIndex >= queue.length - 1} onPress={() => mediaSession.step(1)} appearance={appearance} />}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><TouchableOpacity accessibilityRole="button" accessibilityLabel={t('media.speed')} onPress={() => mediaSession.speed(nextPlaybackSpeed(state.speed))} style={{ minWidth: appearance.control, minHeight: appearance.control, justifyContent: 'center' }}><Text style={styles.title}>{t('media.rate', { value: state.speed })}</Text></TouchableOpacity>
          {queue.length > 1 && <MediaButton icon="list" label={t('pass5.queue')} onPress={() => setQueueOpen(true)} appearance={appearance} />}
          <MediaButton icon="chatbubble-outline" label={t('pass5.sourceMessage')} onPress={returnToMessage} appearance={appearance} />
        </View>
        {isCircle && queue.length > 1 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: appearance.inset }}>{queue.map(track => <TouchableOpacity key={track.key} accessibilityRole="button" accessibilityLabel={track.title} accessibilityState={{ selected: track.key === item.key }} onPress={() => mediaSession.select(track.key)}><MediaArtwork item={track} size={appearance.control} appearance={appearance} /></TouchableOpacity>)}</View>}
      </>}
    </ScrollView>
  </View>;
  if (expanded) return <Modal visible animationType={reduced ? 'none' : 'fade'} onRequestClose={() => { if (queueOpen) setQueueOpen(false); else mediaSession.expand(false); }} supportedOrientations={['portrait', 'landscape']}>{expandedContent}</Modal>;
  if (!isCircle) return <KiriIslandHost item={item} state={state} appearance={appearance} sourceChat={sourceChat} viewport={viewport} insets={insets}
    keyboardTop={keyboard} composer={composer ?? (segments[0] === 'chat' ? appearance.composerClearance : undefined)} inTabs={inTabs} onFull={() => mediaSession.expand()} />;
  if (inline) return <View pointerEvents="none" style={{ position: 'absolute', zIndex: 50, left: inline.x, top: inline.y }}>{circleSurface}</View>;
  if (sourceChat && !isCircle) return null;
  if (!placement.fits) return null;
  return <View pointerEvents="box-none" testID="global-mini-player" style={{ position: 'absolute', zIndex: 50, bottom: placement.bottom, left: appearance.miniMargin + insets.left, right: appearance.miniMargin + insets.right }}>
    {isCircle && <View style={{ alignItems: 'flex-end', paddingBottom: appearance.inset }}>{circleSurface}</View>}{compact}
  </View>;
}
