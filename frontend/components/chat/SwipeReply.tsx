import React from 'react';
import { Animated, StyleProp, View, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { gestureAppearance } from '../../constants/theme';
import { gestureThresholds } from '../../services/horizontalGesture';
import { useGestureSettings } from '../../services/gesturePreferences';
import { useHorizontalGesture } from '../../hooks/useHorizontalGesture';
export { replyGesture } from '../../services/replyGesture';

export function SwipeReply({ children, enabled, onReply, style, testID }: { children: React.ReactNode; enabled: boolean; onReply: () => void; style?: StyleProp<ViewStyle>; testID?: string }) {
  const settings = useGestureSettings(), direction = settings.messages.reply;
  const thresholds = gestureThresholds(settings, 'reply');
  const { shift, panHandlers } = useHorizontalGesture({ enabled: enabled && settings.enabled && settings.messages.enabled && direction !== 'none',
    target: `${testID || 'reply'}:${direction}`, thresholds, haptics: settings.haptics,
    permits: side => direction === 'both' || direction === side, onCommit: onReply });
  return <View testID={testID} style={style} {...panHandlers}>
    <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', alignSelf: 'center', top: gestureAppearance.replyTop,
      opacity: shift.interpolate({ inputRange: [-thresholds.commit, 0, thresholds.commit], outputRange: [1, 0, 1], extrapolate: 'clamp' }) }}>
      <Ionicons name="return-up-back-outline" size={gestureAppearance.icon} color={gestureAppearance.accent} />
    </Animated.View>
    <Animated.View style={{ maxWidth: '100%', transform: [{ translateX: shift }] }}>{children}</Animated.View>
  </View>;
}
