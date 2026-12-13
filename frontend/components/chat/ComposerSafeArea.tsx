import React, { useCallback, useRef } from 'react';
import Reanimated, { useAnimatedStyle } from 'react-native-reanimated';
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../../constants/theme';
import { useFocusEffect, usePathname } from 'expo-router';
import { composerLayout } from '../../services/playbackLayout';

export function ComposerSafeArea({ children }: React.PropsWithChildren) {
  const { bottom } = useSafeAreaInsets();
  const { height } = useReanimatedKeyboardAnimation();
  const path = usePathname();
  const measured = useRef<number | undefined>(undefined), active = useRef<ReturnType<typeof composerLayout> | undefined>(undefined);
  useFocusEffect(useCallback(() => {
    const layout = composerLayout(path); active.current = layout;
    if (measured.current !== undefined) layout.measure(measured.current);
    return () => { if (active.current === layout) active.current = undefined; layout.dispose(); };
  }, [path]));
  const style = useAnimatedStyle(() => ({
    // Keyboard Controller reports negative height; avoid a second nav-bar gap above the IME.
    paddingBottom: Math.max(0, bottom + height.value),
    backgroundColor: colors.surface,
  }));
  return <Reanimated.View onLayout={event => { measured.current = event.nativeEvent.layout.height; active.current?.measure(measured.current); }} style={style}>{children}</Reanimated.View>;
}
