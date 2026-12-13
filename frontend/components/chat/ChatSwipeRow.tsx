import React from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { gestureAppearance as appearance } from '../../constants/theme';
import { t } from '../../localization';
import { ChatGestureAction } from '../../services/appearance';
import { useGestureSettings } from '../../services/gesturePreferences';
import { chatSwipeChange, gestureThresholds, SwipeDirection } from '../../services/horizontalGesture';
import { useHorizontalGesture } from '../../hooks/useHorizontalGesture';

type Props = { id: string; pinned?: boolean; archived?: boolean; official?: boolean; enabled: boolean;
  allowed: () => boolean; onControl: (changes: Record<string, boolean>) => void; children: (pressAllowed: () => boolean) => React.ReactNode };
export function ChatSwipeRow({ id, pinned, archived, official, enabled, allowed, onControl, children }: Props) {
  const settings = useGestureSettings(), thresholds = gestureThresholds(settings, 'chat');
  const changes = (side: SwipeDirection) => chatSwipeChange(settings.chats[side], { pinned, archived, official });
  const { shift, panHandlers, pressAllowed } = useHorizontalGesture({ enabled: enabled && !official && settings.enabled && settings.chats.enabled,
    target: `${id}:${pinned}:${archived}:${settings.chats.right}:${settings.chats.left}`, thresholds, haptics: settings.haptics,
    allowed, afterReturn: true, permits: side => changes(side) !== null, onCommit: side => { const value = changes(side); if (value) onControl(value); } });
  const label = (action: ChatGestureAction) => action === 'pin' ? t(pinned ? 'functional.unpin' : 'consistency.pinChat') : t('functional.archive');
  const indicator = (side: SwipeDirection) => {
    const action = settings.chats[side];
    if (!changes(side)) return null;
    const range = side === 'right' ? [0, thresholds.commit] : [-thresholds.commit, 0];
    return <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.action, side === 'right' ? styles.right : styles.left,
      { opacity: shift.interpolate({ inputRange: range, outputRange: side === 'right' ? [0, 1] : [1, 0], extrapolate: 'clamp' }) }]}>
      <Ionicons name={action === 'pin' ? 'pin-outline' : 'archive-outline'} size={appearance.icon} color={appearance.accent} />
      <Text numberOfLines={1} style={styles.label}>{label(action)}</Text>
    </Animated.View>;
  };
  return <View testID={`chat-swipe-${id}`} style={styles.row} {...panHandlers}>
    {indicator('right')}{indicator('left')}
    <Animated.View style={{ transform: [{ translateX: shift }] }}>{children(pressAllowed)}</Animated.View>
  </View>;
}
const styles = StyleSheet.create({
  row: { overflow: 'hidden' },
  action: { position: 'absolute', top: 0, bottom: 0, width: appearance.actionWidth, alignItems: 'center', justifyContent: 'center', gap: appearance.gap,
    backgroundColor: appearance.surface, borderRadius: appearance.radius },
  right: { left: appearance.inset }, left: { right: appearance.inset },
  label: { color: appearance.accent, fontSize: appearance.label, maxWidth: '100%' },
});
