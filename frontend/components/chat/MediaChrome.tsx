import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { mediaAppearance, MediaAppearance } from '../../constants/theme';
import { mediaTime } from '../../services/mediaPresentation';
import { SeekTrack } from './SeekTrack';
import { t } from '../../localization';

export const edgeSegments = (size: number, progress: number, appearance: MediaAppearance = mediaAppearance) => {
  const count = Math.max(12, Math.round(appearance.ringSegments)), radius = (size - appearance.ringWidth) / 2;
  return Array.from({ length: count }, (_, index) => {
    const angle = index * 2 * Math.PI / count;
    return { left: size / 2 + radius * Math.sin(angle) - appearance.ringWidth / 2,
      top: size / 2 - radius * Math.cos(angle) - Math.PI * radius / count,
      width: appearance.ringWidth, height: 2 * Math.PI * radius / count + 0.5,
      transform: [{ rotate: `${90 + index * 360 / count}deg` }], borderRadius: appearance.ringWidth,
      backgroundColor: index / count < Math.max(0, Math.min(1, progress || 0)) ? appearance.primary : appearance.border };
  });
};

export const CircleProgress = React.memo(function CircleProgress({ size, progress, onSeek, disabled, appearance = mediaAppearance }: { size: number; progress: number; onSeek(fraction: number): void; disabled?: boolean; appearance?: MediaAppearance }) {
  return <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityRole="adjustable" accessibilityLabel={t('media.seek')}
    accessibilityState={{ disabled: Boolean(disabled) }} accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
    accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={event => { if (!disabled) onSeek(Math.max(0, Math.min(1, progress + (event.nativeEvent.actionName === 'increment' ? 0.1 : -0.1)))); }}>
    {edgeSegments(size, progress, appearance).map((style, index) => <View key={index} style={{ position: 'absolute', ...style }} />)}
  </View>;
});

export function PlaybackGlyph({ playing, ended, waiting, error, appearance = mediaAppearance }: { playing?: boolean; ended?: boolean; waiting?: boolean; error?: boolean; appearance?: MediaAppearance }) {
  return <View style={{ width: appearance.control, height: appearance.control, borderRadius: appearance.control / 2, backgroundColor: appearance.glass,
    borderWidth: 1, borderColor: error ? appearance.error : appearance.secondary, alignItems: 'center', justifyContent: 'center' }}>
    {waiting ? <ActivityIndicator color={appearance.primary} /> : <Ionicons name={error || ended ? 'refresh' : playing ? 'pause' : 'play'} color={appearance.text} size={appearance.icon} />}
  </View>;
}

export function VideoRail({ position, duration, shown, disabled, onSeek, scrub, onFullscreen, appearance = mediaAppearance }: { position: number; duration: number; shown: boolean; disabled: boolean; onSeek(fraction: number): void; scrub: NonNullable<React.ComponentProps<typeof SeekTrack>['scrub']>; onFullscreen(): void; appearance?: MediaAppearance }) {
  return <View pointerEvents={shown ? 'auto' : 'none'} style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: appearance.footer,
    paddingLeft: appearance.inset, flexDirection: 'row', alignItems: 'center', gap: appearance.gap, backgroundColor: appearance.glass, opacity: shown ? appearance.overlayOpacity : 0 }}>
    <Text style={mediaChromeStyles(appearance).time}>{mediaTime(position)}</Text>
    <SeekTrack label={t('media.seek')} progress={duration ? position / duration : 0} onSeek={onSeek} scrub={scrub} disabled={disabled || !duration} appearance={appearance} />
    <Text style={mediaChromeStyles(appearance).time}>{duration > 0 ? mediaTime(duration) : '--:--'}</Text>
    <TouchableOpacity style={{ width: appearance.control, height: appearance.control, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="button" accessibilityLabel={t('media.fullscreen')} disabled={disabled} onPress={onFullscreen}>
      <Ionicons name="expand-outline" size={appearance.icon - 4} color={appearance.text} />
    </TouchableOpacity>
  </View>;
}

export const mediaChromeStyles = (appearance: MediaAppearance = mediaAppearance) => StyleSheet.create({
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  time: { color: appearance.text, fontSize: appearance.timeSize, fontVariant: ['tabular-nums'] },
  initialTime: { position: 'absolute', bottom: appearance.inset, right: appearance.inset, color: appearance.text, fontSize: appearance.timeSize, backgroundColor: appearance.glass, borderRadius: appearance.radius, padding: appearance.gap },
  notice: { position: 'absolute', bottom: appearance.footer, height: 24, left: appearance.inset, right: appearance.inset, color: appearance.text, fontSize: appearance.noticeSize, textAlign: 'center', backgroundColor: appearance.glass, borderRadius: appearance.radius, paddingVertical: appearance.gap },
});
