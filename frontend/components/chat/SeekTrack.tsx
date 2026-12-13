import React, { useRef } from 'react';
import { View, StyleSheet } from 'react-native';
import { colors, mediaAppearance, MediaAppearance } from '../../constants/theme';
import { seekFraction } from '../../services/mediaPresentation';

export function SeekTrack({ progress, onSeek, waveform, disabled, label, scrub, appearance = mediaAppearance }: { progress: number; onSeek: (fraction: number) => void; waveform?: number[]; disabled?: boolean; label: string; scrub?: { start(fraction: number): void; move(fraction: number): void; end(fraction: number): void; cancel(): void }; appearance?: MediaAppearance }) {
  const width = useRef(0);
  const dragging = useRef(false);
  const fraction = Math.max(0, Math.min(1, progress || 0));
  const seek = (x: number) => { if (!disabled) onSeek(seekFraction(x, width.current)); };
  return <View accessibilityRole="adjustable" accessibilityLabel={label} accessibilityState={{ disabled: Boolean(disabled) }} accessibilityValue={{ min: 0, max: 100, now: Math.round(fraction * 100) }}
    accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
    onAccessibilityAction={event => { if (!disabled) onSeek(Math.max(0, Math.min(1, fraction + (event.nativeEvent.actionName === 'increment' ? 0.1 : -0.1)))); }}
    onLayout={event => { width.current = event.nativeEvent.layout.width; }} onStartShouldSetResponder={() => !disabled}
    onResponderGrant={event => { if (disabled) return; dragging.current = true; const value = seekFraction(event.nativeEvent.locationX, width.current); if (scrub) scrub.start(value); else seek(event.nativeEvent.locationX); }}
    onResponderMove={event => { if (!dragging.current || disabled) return; if (scrub) scrub.move(seekFraction(event.nativeEvent.locationX, width.current)); else seek(event.nativeEvent.locationX); }}
    onResponderRelease={event => { if (!dragging.current) return; dragging.current = false; if (disabled) scrub?.cancel(); else scrub?.end(seekFraction(event.nativeEvent.locationX, width.current)); }}
    onResponderTerminate={() => { dragging.current = false; scrub?.cancel(); }} onResponderTerminationRequest={() => false}
    style={styles.target}>
    {waveform ? <View pointerEvents="none" style={styles.wave}>{waveform.map((height, index) => <View key={index} style={{ flex: 1, height: 4 + Math.max(0, Math.min(1, height || 0)) * 24, borderRadius: 2, backgroundColor: index / waveform.length < fraction ? appearance.primary : appearance.secondary, opacity: index / waveform.length < fraction ? 1 : 0.5 }} />)}</View>
      : <View pointerEvents="none" style={[styles.rail, { height: appearance.railHeight, backgroundColor: appearance.border }]}><View style={{ width: `${fraction * 100}%`, height: appearance.railHeight, borderRadius: appearance.railHeight, backgroundColor: appearance.primary }} /><View style={[styles.thumb, { left: `${fraction * 100}%`, width: appearance.thumb, height: appearance.thumb, marginLeft: -appearance.thumb / 2, top: (appearance.railHeight - appearance.thumb) / 2, backgroundColor: appearance.text }]} /></View>}
  </View>;
}
const styles = StyleSheet.create({ target: { minHeight: 44, justifyContent: 'center', flex: 1 }, rail: { height: 3, borderRadius: 3, backgroundColor: colors.border }, thumb: { position: 'absolute', top: -3, marginLeft: -4, width: 9, height: 9, borderRadius: 5, backgroundColor: colors.text }, wave: { height: 32, flexDirection: 'row', gap: 2, alignItems: 'center' } });
