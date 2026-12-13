import React, { useCallback, useEffect, useRef } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { circleSession, useCircleSession } from '../../services/circleSession';
import { PlaybackItem } from '../../services/playbackSessionCore';
import { idleAudio } from '../../services/audioSession';
import { mediaSession } from '../../services/mediaSession';
import { mediaAppearance, MediaAppearance } from '../../constants/theme';
import { mediaTime } from '../../services/mediaPresentation';
import { resolveMediaUrl } from '../../services/media';
import { useUserStore } from '../../stores/userStore';
import { CircleProgress, PlaybackGlyph, mediaChromeStyles } from './MediaChrome';
import { t, useTranslation } from '../../localization';
import { useAccountNetwork } from '../../hooks/useAccountAccess';

export function CircleMessagePlayer({ item, size, visible, disabled, onSelect, onLongPress, appearance = mediaAppearance }: { item: PlaybackItem; size: number; visible?: boolean; disabled?: boolean; onSelect?: () => void; onLongPress?: () => void; appearance?: MediaAppearance }) {
  useTranslation();
  const networkAllowed = useAccountNetwork();
  const root = useRef<View>(null), live = useRef(false);
  const active = useCircleSession(state => state.key === item.key), state = useCircleSession(state => state.key === item.key ? state.state : idleAudio);
  const token = useUserStore(state => state.tokens?.access_token);
  const enabled = useRef({ active, visible });
  const measure = useCallback(() => {
    if (!live.current || !enabled.current.active) return;
    if (enabled.current.visible === false) { circleSession.inline(); return; }
    root.current?.measureInWindow((x, y, width, height) => { if (live.current && enabled.current.active && enabled.current.visible !== false && width && height) circleSession.inline({ key: item.key, x, y, size: width }); });
  }, [item.key]);
  useEffect(() => { live.current = true; const unsubscribe = circleSession.registerInline(item.key, measure); return () => { live.current = false; unsubscribe(); }; }, [item.key, measure]);
  useEffect(() => { enabled.current = { active, visible }; measure(); }, [active, visible, size, measure]);
  const total = state.duration || item.duration || 0, styles = mediaChromeStyles(appearance);
  return <View ref={root} onLayout={measure} style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }}>
    {item.artwork && networkAllowed && <Image source={{ uri: resolveMediaUrl(item.artwork), headers: token ? { Authorization: `Bearer ${token}` } : undefined }} style={StyleSheet.absoluteFill} contentFit="cover" transition={0} />}
    <TouchableOpacity style={styles.center} disabled={disabled || visible === false} onLongPress={onLongPress} accessibilityRole="button" accessibilityLabel={t(state.error ? 'functional.retry' : state.playing ? 'functional.pause' : 'functional.play')} onPress={() => { if (onSelect) onSelect(); else void mediaSession.toggle(item); }}>
      <PlaybackGlyph playing={state.playing} waiting={state.buffering} error={state.error} appearance={appearance} />
    </TouchableOpacity>
    <CircleProgress size={size} progress={total ? state.time / total : 0} onSeek={fraction => circleSession.seek(fraction)} disabled={!active || disabled} appearance={appearance} />
    <Text style={[styles.initialTime, { right: size / 2 - 24, bottom: appearance.inset }]}>{mediaTime(active ? state.time : total)}</Text>
  </View>;
}
