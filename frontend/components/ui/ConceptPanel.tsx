import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import type { GlassSurface } from './primitives';
import { useAppearanceStore } from '../../stores/appearanceStore';
import { colors } from '../../constants/theme';

// Scoped to the five consistency surfaces; shared application cards keep their existing styling.
export function ConceptPanel({ children, style, blurTarget, emphasis = 'quiet', ...props }: React.ComponentProps<typeof GlassSurface> & { emphasis?: 'quiet' | 'menu' }) {
  const glass = useAppearanceStore(state => state.appearance.glass);
  return <View {...props} style={[styles.panel, emphasis === 'menu' && styles.menu, style, !glass && { backgroundColor: colors.surface }]}>
    {glass && <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <BlurView style={StyleSheet.absoluteFill} tint="dark" intensity={emphasis === 'menu' ? 32 : 18} blurTarget={blurTarget}
        blurMethod={Platform.OS === 'android' && blurTarget ? 'dimezisBlurViewSdk31Plus' : 'none'} />
      <LinearGradient colors={emphasis === 'menu' ? ['rgba(147,92,211,0.14)', 'rgba(34,24,52,0.03)', 'rgba(112,55,160,0.07)'] : ['rgba(169,137,209,0.045)', 'rgba(13,11,22,0)', 'rgba(112,55,160,0.025)']}
        locations={[0, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
    </View>}
    {children}
  </View>;
}

export const conceptStyles = StyleSheet.create({
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
  separator: { height: StyleSheet.hairlineWidth, marginHorizontal: 14, backgroundColor: 'rgba(203,185,233,0.13)' },
});
const styles = StyleSheet.create({ panel: { overflow: 'hidden', borderWidth: 1, borderRadius: 20, borderColor: 'rgba(178,125,231,0.27)', backgroundColor: 'rgba(12,11,20,0.94)' }, menu: { borderColor: 'rgba(178,125,231,0.48)', backgroundColor: 'rgba(23,18,34,0.90)' } });
