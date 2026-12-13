import React, { forwardRef } from 'react';
import { Platform, StyleSheet, TextInput, TextInputProps, TouchableOpacity, TouchableOpacityProps, View, ViewProps } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, borderRadius, spacing, chatAppearance, ChatAppearance } from '../../constants/theme';
import { useAppearanceStore } from '../../stores/appearanceStore';

export function messageSurfaceStyles(appearance: ChatAppearance = chatAppearance) {
  return StyleSheet.create({
    bubble: { paddingHorizontal: appearance.bubble.horizontal, paddingVertical: appearance.bubble.vertical, borderRadius: appearance.bubble.radius, borderWidth: 1, borderColor: appearance.bubble.border },
    outgoing: { backgroundColor: appearance.bubble.outgoing, borderColor: appearance.bubble.outgoingBorder, borderBottomRightRadius: appearance.bubble.tailRadius },
    incoming: { backgroundColor: appearance.bubble.incoming, borderBottomLeftRadius: appearance.bubble.tailRadius },
  });
}
const defaultMessageSurface = messageSurfaceStyles();

export const ui = StyleSheet.create({
  input: { position: 'relative', zIndex: 1, minHeight: 48, color: colors.text, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md, paddingHorizontal: spacing.md, paddingVertical: 11, fontSize: 15 },
  title: { color: colors.text, fontSize: 24, fontWeight: '700', letterSpacing: -0.8 },
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.lg, backgroundColor: colors.glass },
  row: { minHeight: 48, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  ...defaultMessageSurface,
});

export const MessageSurface = forwardRef<React.ComponentRef<typeof TouchableOpacity>, TouchableOpacityProps & { own: boolean; appearance?: ChatAppearance }>(function MessageSurface({ own, appearance = chatAppearance, style, ...props }, ref) {
  const visual = appearance === chatAppearance ? defaultMessageSurface : messageSurfaceStyles(appearance);
  return <TouchableOpacity {...props} ref={ref} style={[visual.bubble, own ? visual.outgoing : visual.incoming, style]} />;
});

export function GlassSurface({ style, children, blurTarget, ...props }: ViewProps & { blurTarget?: React.RefObject<View | null> }) {
  const enabled = useAppearanceStore(state => state.appearance.glass);
  return <View {...props} style={[ui.card, styles.glass, style, !enabled && { backgroundColor: colors.surface }]}>
    {enabled && <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <BlurView style={StyleSheet.absoluteFill} tint="dark" intensity={28} blurTarget={blurTarget}
        blurMethod={Platform.OS === 'android' && blurTarget ? 'dimezisBlurViewSdk31Plus' : 'none'} />
      <LinearGradient colors={[colors.glassHighlight, 'rgba(255,255,255,0)']} style={StyleSheet.absoluteFill} />
    </View>}
    {children}
  </View>;
}

export const PrimaryButton = forwardRef<React.ComponentRef<typeof TouchableOpacity>, TouchableOpacityProps>(function PrimaryButton({ style, children, disabled, ...props }, ref) {
  return <TouchableOpacity ref={ref} accessibilityRole="button" activeOpacity={0.8} {...props} disabled={disabled}
    style={[styles.button, style, disabled && styles.disabled]}>
    <LinearGradient pointerEvents="none" colors={[colors.primaryDeep, '#5a288e']} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={StyleSheet.absoluteFill} />
    {children}
  </TouchableOpacity>;
});

export const GlassInput = forwardRef<TextInput, TextInputProps>(function GlassInput({ style, ...props }, ref) {
  return <TextInput ref={ref} placeholderTextColor={colors.textSecondary} selectionColor={colors.primary} {...props} style={[ui.input, style]} />;
});

const styles = StyleSheet.create({
  glass: { overflow: 'hidden' },
  button: { minHeight: 48, borderRadius: borderRadius.xl, borderWidth: 1, borderColor: '#9a5bdd', overflow: 'hidden', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
  disabled: { opacity: 0.45 },
});
