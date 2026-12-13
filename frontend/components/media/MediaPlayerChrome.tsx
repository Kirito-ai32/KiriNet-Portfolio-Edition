import React from 'react';
import { useAccountNetwork } from '../../hooks/useAccountAccess';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { mediaAppearance, MediaAppearance } from '../../constants/theme';
import { PlaybackItem } from '../../services/playbackSessionCore';
import { PlaybackState } from '../../services/audioSession';
import { resolveMediaUrl } from '../../services/media';
import { mediaTime, playbackProgress } from '../../services/mediaPresentation';
import { useUserStore } from '../../stores/userStore';
import { GlassSurface } from '../ui/primitives';
import { SeekTrack } from '../chat/SeekTrack';
import { t } from '../../localization';

export function MediaButton({ icon, label, onPress, disabled, appearance = mediaAppearance }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress(): void; disabled?: boolean; appearance?: MediaAppearance }) {
  return <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: Boolean(disabled) }} disabled={disabled} onPress={onPress}
    style={{ width: Math.max(44, appearance.control), height: Math.max(44, appearance.control), alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.4 : 1 }}><Ionicons name={icon} size={appearance.icon} color={appearance.text} /></TouchableOpacity>;
}
export function MediaArtwork({ item, size, appearance = mediaAppearance }: { item: PlaybackItem; size: number; appearance?: MediaAppearance }) {
  const token = useUserStore(state => state.tokens?.access_token);
  const networkAllowed = useAccountNetwork();
  const uri = networkAllowed ? resolveMediaUrl(item.artwork || item.avatar) : undefined;
  return <View style={{ width: size, height: size, borderRadius: item.kind === 'music' ? appearance.radius : size / 2, backgroundColor: appearance.glass, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderColor: appearance.border, borderWidth: 1 }}>
    {uri ? <Image source={{ uri, headers: token ? { Authorization: `Bearer ${token}` } : undefined }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Ionicons name={item.kind === 'music' ? 'musical-notes' : 'person-outline'} size={Math.min(size / 2, appearance.icon * 2)} color={appearance.secondary} />}
  </View>;
}
export function MediaPlayerSurface({ children, appearance = mediaAppearance, variant = 'glass', style }: { children: React.ReactNode; appearance?: MediaAppearance; variant?: 'glass' | 'solid'; style?: React.ComponentProps<typeof View>['style'] }) {
  return <GlassSurface style={[{ borderRadius: appearance.miniRadius, borderColor: appearance.border, backgroundColor: variant === 'solid' ? appearance.background : appearance.glass }, style]}>{children}</GlassSurface>;
}
export function MediaStatus({ state, appearance = mediaAppearance }: { state: PlaybackState; appearance?: MediaAppearance }) {
  return <Text numberOfLines={1} accessibilityLiveRegion="polite" style={{ color: state.error ? appearance.error : appearance.muted, fontSize: appearance.playerDetailSize }}>{state.error ? t('media.failed') : state.buffering ? t('media.buffering') : `${mediaTime(state.time)} / ${state.duration > 0 ? mediaTime(state.duration) : '--:--'}`}</Text>;
}
export function MiniWaveform({ values, progress, appearance = mediaAppearance }: { values: number[]; progress: number; appearance?: MediaAppearance }) {
  const stride = Math.max(1, Math.ceil(values.length / 32)), bars = values.filter((_, index) => index % stride === 0);
  return <View pointerEvents="none" style={{ height: appearance.miniWaveformHeight, flexDirection: 'row', gap: 2, alignItems: 'center' }}>{bars.map((value, index) => <View key={index} style={{ flex: 1, borderRadius: 2, height: Math.max(2, Math.min(1, value || 0) * appearance.miniWaveformHeight), backgroundColor: index / bars.length < progress ? appearance.primary : appearance.secondary }} />)}</View>;
}
export function MediaProgress({ item, state, onSeek, appearance = mediaAppearance }: { item: PlaybackItem; state: PlaybackState; onSeek(fraction: number): void; appearance?: MediaAppearance }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: appearance.gap }}><SeekTrack label={t('media.seek')} progress={playbackProgress(state.time, state.duration)} disabled={!state.duration || state.error} waveform={item.kind === 'voice' ? item.waveform : undefined} onSeek={onSeek} appearance={appearance} />
    <View style={{ width: appearance.icon }} pointerEvents="none">{state.buffering && <ActivityIndicator color={appearance.primary} size="small" />}</View></View>;
}
export const mediaPlayerStyles = (appearance: MediaAppearance = mediaAppearance) => StyleSheet.create({
  mini: { height: appearance.miniHeight, flexDirection: 'row', alignItems: 'center', paddingLeft: appearance.inset, gap: appearance.gap },
  title: { color: appearance.text, fontSize: appearance.playerTitleSize, fontWeight: '600' },
  detail: { color: appearance.muted, fontSize: appearance.playerDetailSize },
  expanded: { padding: appearance.inset * 2, gap: appearance.inset, width: '100%', maxWidth: appearance.expandedMaxWidth, alignSelf: 'center' },
  queue: { minHeight: appearance.queueRow, flexDirection: 'row', alignItems: 'center', gap: appearance.inset, padding: appearance.inset, borderRadius: appearance.radius, borderWidth: 1, borderColor: appearance.border },
});
