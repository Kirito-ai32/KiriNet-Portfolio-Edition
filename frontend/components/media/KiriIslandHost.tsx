import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { BackHandler, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { PlaybackItem } from '../../services/playbackSessionCore';
import { PlaybackState } from '../../services/audioSession';
import { usePlaybackSession } from '../../services/playbackSessionState';
import { mediaSession } from '../../services/mediaSession';
import { islandBounds } from '../../services/islandGeometry';
import { islandPositionFor } from '../../services/appearance';
import { useAppearanceStore } from '../../stores/appearanceStore';
import { islandVisible } from '../../services/islandCore';
import { resolveIslandAppearance } from '../../services/islandAppearance';
import { useIslandUI, islandUI } from '../../stores/islandStore';
import { interactionLocks, useInteractionStore } from '../../stores/interactionStore';
import { useUserStore } from '../../stores/userStore';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useIslandSwipe } from '../../hooks/useIslandSwipe';
import { useIslandDrag } from '../../hooks/useIslandDrag';
import { islandSwipePolicy, swipeSource } from '../../services/islandSwipe';
import { islandAppearance as tokens, MediaAppearance } from '../../constants/theme';
import { motion } from '../../constants/motion';
import { mediaTime } from '../../services/mediaPresentation';
import { MediaArtwork, MediaButton, MediaPlayerSurface, MiniWaveform } from './MediaPlayerChrome';
import { SeekTrack } from '../chat/SeekTrack';
import { t } from '../../localization';

type Props = { item: PlaybackItem; state: PlaybackState; appearance: MediaAppearance; sourceChat: boolean;
  viewport: { width: number; height: number }; insets: { top: number; bottom: number; left: number; right: number };
  keyboardTop?: number; composer?: number; inTabs: boolean; onFull(): void };

export function KiriIslandHost({ item, state, appearance, sourceChat, viewport, insets, keyboardTop, composer, inTabs, onFull }: Props) {
  const owner = useUserStore(s => `${s.user?.id || ''}:${s.sessionRevision}`), userId = useUserStore(s => s.user?.id);
  const ui = useIslandUI(), blocked = useInteractionStore(s => s.reasons.length > 0);
  const epoch = useInteractionStore(s => s.epoch), active = useRef(false);
  const mode = ui.owner === owner && ui.source === item.key ? ui.mode : 'compact';
  const reduced = useReducedMotion(), opacity = useSharedValue(1), ticket = useRef<(() => boolean) | undefined>(undefined);
  const visual = resolveIslandAppearance(appearance);
  const savedAppearance = useAppearanceStore(s => s.appearance), position = islandPositionFor(savedAppearance, userId);
  useEffect(() => { islandUI.bind(owner, item.key); }, [owner, item.key]);
  useEffect(() => { opacity.value = reduced ? 1 : 0.85; opacity.value = reduced ? 1 : withTiming(1, { duration: motion.enter }); }, [mode, reduced, opacity]);
  const animated = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const height = mode === 'expanded' ? tokens.expandedHeight : tokens.target;
  const margin = Math.max(appearance.miniMargin, tokens.edgeClearance);
  const width = Math.min(mode === 'expanded' ? tokens.expandedWidth : mode === 'hidden' ? tokens.target : visual.compactWidth, viewport.width - insets.left - insets.right - margin * 2);
  const placement = islandBounds({ width: viewport.width, height: viewport.height, top: insets.top, bottom: insets.bottom, left: insets.left, right: insets.right, islandWidth: width, edgeClearance: margin, keyboardTop, composer, inTabs, appearance: { ...appearance, miniHeight: height } });
  const minimumWidth = mode === 'expanded' ? tokens.target * 5 + tokens.inset * 2 : mode === 'compact' ? tokens.target * 2 : tokens.target;
  const visible = islandVisible({ audio: item.kind !== 'circle', sourceChat, blocked, fits: placement.fits && width >= minimumWidth, owner: Boolean(userId) });
  useLayoutEffect(() => { active.current = visible; return () => { active.current = false; }; }, [visible]);
  const current = useCallback(() => {
    const session = useUserStore.getState();
    return active.current && epoch === interactionLocks.epoch && `${session.user?.id || ''}:${session.sessionRevision}` === owner && usePlaybackSession.getState().item?.key === item.key && interactionLocks.reasons().length === 0;
  }, [epoch, owner, item.key]);
  const act = (callback: () => void) => { if (current()) callback(); };
  const setMode = (next: 'compact' | 'expanded' | 'hidden') => act(() => islandUI.mode(owner, item.key, next));
  useEffect(() => {
    if (!visible || mode !== 'expanded') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!current()) return false;
      islandUI.mode(owner, item.key, 'compact'); return true;
    });
    return () => sub.remove();
  }, [visible, mode, current, owner, item.key]);
  /* eslint-disable react-hooks/refs -- Gesture builder registers native event callbacks; no ref is read while rendering. */
  const tap = useMemo(() => Gesture.Tap().enabled(visible).runOnJS(true).maxDistance(islandSwipePolicy.tap).maxDuration(islandSwipePolicy.maximumMs)
    .onBegin(() => { ticket.current = interactionLocks.ticket(); })
    .onEnd((_event, success) => { if (success && ticket.current?.() && current()) islandUI.mode(owner, item.key, 'expanded'); ticket.current = undefined; })
    .onFinalize(() => { ticket.current = undefined; }), [visible, current, owner, item.key]);
  /* eslint-enable react-hooks/refs */
  const swipe = useIslandSwipe(current, visible && item.kind === 'music');
  const drag = useIslandDrag(current, visible && mode !== 'hidden', swipeSource(item), placement, position, reduced);
  const compactGesture = useMemo(() => Gesture.Race(drag.gesture, item.kind === 'music' ? Gesture.Exclusive(swipe, tap) : tap), [drag.gesture, swipe, tap, item.kind]);
  const expandedGesture = useMemo(() => item.kind === 'music' ? Gesture.Race(drag.gesture, swipe) : drag.gesture, [drag.gesture, swipe, item.kind]);
  if (!visible) return null;
  const toggle = () => act(() => { void mediaSession.toggle(); });
  const playLabel = t(state.error ? 'functional.retry' : state.playing ? 'functional.pause' : 'functional.play');
  const button = (icon: React.ComponentProps<typeof MediaButton>['icon'], label: string, action: () => void) => <MediaButton icon={icon} label={label} onPress={() => act(action)} appearance={appearance} />;
  const progress = state.duration > 0 ? state.time / state.duration : 0;
  const detail = state.error ? t('media.failed') : state.buffering ? t('media.buffering') : `${mediaTime(state.time)} / ${state.duration ? mediaTime(state.duration) : '--:--'}`;
  return <Animated.View pointerEvents="box-none" testID="kiri-island" style={[{ position: 'absolute', zIndex: tokens.layer, top: 0, left: 0, width, height }, drag.style]}>
    {mode === 'hidden' ? button('play-circle-outline', t('island.restore'), () => islandUI.mode(owner, item.key, 'compact')) : <Animated.View style={[{ flex: 1 }, animated]}>
      <MediaPlayerSurface appearance={appearance} style={{ position: 'absolute', left: 0, right: 0, top: mode === 'compact' ? (tokens.target - visual.compactHeight) / 2 : 0, height: mode === 'compact' ? visual.compactHeight : tokens.expandedHeight, borderRadius: tokens.radius }}><View /></MediaPlayerSurface>
      {mode === 'compact' ? <View style={{ flexDirection: 'row', alignItems: 'center', height: tokens.target }}>
        <GestureDetector gesture={compactGesture}><Animated.View accessible accessibilityRole="button" accessibilityLabel={t('island.expand', { title: item.title })} accessibilityHint={t(item.kind === 'voice' ? 'island.voice' : 'island.music')} onAccessibilityTap={() => setMode('expanded')} accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={event => { if (event.nativeEvent.actionName === 'activate') setMode('expanded'); }} style={{ flex: 1, height: tokens.target, flexDirection: 'row', alignItems: 'center', gap: tokens.gap, paddingLeft: tokens.inset }}>
          <MediaArtwork item={item} size={tokens.artwork} appearance={appearance} />
          <View pointerEvents="none" style={{ flex: 1 }}>{item.kind === 'voice' && item.waveform?.length && !state.error && !state.buffering ? <MiniWaveform values={item.waveform} progress={progress} appearance={appearance} /> : <Text numberOfLines={1} style={{ fontSize: tokens.detail, color: state.error ? appearance.error : appearance.text }}>{state.error ? '!' : state.buffering ? '...' : mediaTime(state.time)}</Text>}</View>
        </Animated.View></GestureDetector>
        <MediaButton icon={state.error ? 'refresh' : state.playing ? 'pause' : 'play'} label={playLabel} onPress={toggle} appearance={appearance} />
      </View> : <View style={{ padding: tokens.inset }}>
        <GestureDetector gesture={expandedGesture}><Animated.View style={{ height: tokens.headerHeight, flexDirection: 'row', alignItems: 'center', gap: tokens.gap }}><MediaArtwork item={item} size={tokens.artwork} appearance={appearance} /><View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={{ fontSize: tokens.title, color: appearance.text }}>{item.title}</Text><Text accessibilityLiveRegion="polite" numberOfLines={1} style={{ fontSize: tokens.detail, color: state.error ? appearance.error : appearance.muted }}>{detail}</Text></View></Animated.View></GestureDetector>
        <View style={{ height: tokens.target, flexDirection: 'row' }}><SeekTrack label={t('media.seek')} waveform={item.kind === 'voice' ? item.waveform : undefined} progress={progress} disabled={!state.duration || state.error} appearance={appearance} onSeek={fraction => act(() => mediaSession.seek(fraction))} /></View>
        <View style={{ height: tokens.target, flexDirection: 'row', justifyContent: 'space-between' }}>
          {button(state.error ? 'refresh' : state.playing ? 'pause' : 'play', playLabel, () => { void mediaSession.toggle(); })}
          {button('chevron-down', t('island.collapse'), () => islandUI.mode(owner, item.key, 'compact'))}
          {button('eye-off-outline', t('island.hide'), () => islandUI.mode(owner, item.key, 'hidden'))}
          {button('expand-outline', t('island.full'), onFull)}
          {button('stop', t('pass5.stopPlayer'), () => mediaSession.stop())}
        </View>
      </View>}
    </Animated.View>}
  </Animated.View>;
}
