import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { Animated, AppState, Dimensions, PanResponder } from 'react-native';
import * as Haptics from 'expo-haptics';
import { motion } from '../constants/motion';
import { HorizontalGestureAttempt, SwipeDirection, horizontalGesturePolicy } from '../services/horizontalGesture';
import { HorizontalThresholds } from '../services/replyGesture';
import { interactionLocks, useInteractionStore } from '../stores/interactionStore';
import { useUserStore } from '../stores/userStore';
import { useAppearanceStore } from '../stores/appearanceStore';
import { useReducedMotion } from './useReducedMotion';

type Options = { enabled: boolean; target: string; thresholds: HorizontalThresholds; haptics: boolean;
  permits: (side: SwipeDirection) => boolean; onCommit: (side: SwipeDirection) => void; allowed?: () => boolean; afterReturn?: boolean };

export function useHorizontalGesture(options: Options) {
  const owner = useUserStore(state => state.user?.id);
  const revision = useUserStore(state => state.sessionRevision);
  const epoch = useInteractionStore(state => state.epoch);
  const reduced = useReducedMotion();
  const [shift] = useState(() => new Animated.Value(0));
  const live = useRef({ ...options, owner, revision, reduced });
  const attempt = useRef<HorizontalGestureAttempt | null>(null);
  const generation = useRef(0), crossed = useRef(false), captured = useRef(false);
  const focused = useRef(false);
  useFocusEffect(useCallback(() => {
    focused.current = true;
    return () => { focused.current = false; ++generation.current; attempt.current?.cancel(); shift.stopAnimation(); shift.setValue(0); };
  }, [shift]));
  const signature = JSON.stringify([options.target, options.enabled, options.thresholds, options.haptics]);
  useLayoutEffect(() => { live.current = { ...options, owner, revision, reduced }; });
  useLayoutEffect(() => {
    const serial = generation;
    ++generation.current; attempt.current?.cancel(); shift.stopAnimation(); shift.setValue(0);
    return () => { ++serial.current; attempt.current?.cancel(); shift.stopAnimation(); };
  }, [owner, revision, epoch, signature, shift]);
  useLayoutEffect(() => {
    const subscription = AppState.addEventListener('change', () => {
      ++generation.current; attempt.current?.cancel(); shift.stopAnimation(); shift.setValue(0);
    });
    return () => subscription.remove();
  }, [shift]);

  const reset = (done?: () => void) => {
    shift.stopAnimation();
    if (live.current.reduced) { shift.setValue(0); done?.(); }
    else Animated.spring(shift, { toValue: 0, ...motion.replySpring, useNativeDriver: true }).start(result => { if (result.finished) done?.(); });
  };
  const recognize = (dx: number, dy: number, touches: number) => {
    // A rejected/no-op swipe is still movement, not a tap on the underlying row.
    if (touches > 1 || Math.abs(dx) >= live.current.thresholds.activation || Math.abs(dy) >= live.current.thresholds.vertical) captured.current = true;
    return !!attempt.current?.recognize(dx, dy, touches);
  };
  // Native responders read refs only during events, never during render.
  // eslint-disable-next-line react-hooks/refs
  const [responder] = useState(() => PanResponder.create({
    onStartShouldSetPanResponderCapture: event => {
      const current = live.current, serial = ++generation.current;
      captured.current = false; crossed.current = false; shift.stopAnimation(); shift.setValue(0);
      const ticket = interactionLocks.ticket(), appearance = useAppearanceStore.getState().appearance;
      const pageX = event?.nativeEvent?.pageX, width = Dimensions.get('window').width;
      const edge = typeof pageX === 'number' && (pageX < horizontalGesturePolicy.systemEdge || pageX > width - horizontalGesturePolicy.systemEdge);
      const valid = () => focused.current && !edge && serial === generation.current && current.enabled && live.current.enabled && current.owner !== undefined &&
        current.owner === useUserStore.getState().user?.id && current.revision === useUserStore.getState().sessionRevision &&
        appearance === useAppearanceStore.getState().appearance && ticket() && AppState.currentState !== 'background' && AppState.currentState !== 'inactive' && (live.current.allowed?.() ?? true);
      attempt.current?.cancel();
      attempt.current = new HorizontalGestureAttempt(current.thresholds, side => live.current.permits(side));
      attempt.current.start(valid);
      return false;
    },
    onMoveShouldSetPanResponder: (_, state) => recognize(state.dx, state.dy, state.numberActiveTouches),
    onMoveShouldSetPanResponderCapture: (_, state) => recognize(state.dx, state.dy, state.numberActiveTouches),
    // SeekTrack keeps its existing non-terminating native responder; no global handler.
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { captured.current = true; shift.stopAnimation(); shift.setValue(attempt.current?.move(0) || 0); },
    onPanResponderMove: (_, state) => {
      const dx = attempt.current?.move(state.dx, state.numberActiveTouches) || 0;
      shift.setValue(dx);
      if (Math.abs(dx) >= live.current.thresholds.commit && !crossed.current) {
        crossed.current = true;
        if (live.current.haptics) void Haptics.selectionAsync().catch(() => {});
      }
    },
    onPanResponderRelease: (_, state) => {
      const side = attempt.current?.finish(state.dx) || null;
      const serial = generation.current, current = live.current, ticket = interactionLocks.ticket(), appearance = useAppearanceStore.getState().appearance;
      const commit = () => {
        if (side && focused.current && serial === generation.current && ticket() && live.current.enabled && appearance === useAppearanceStore.getState().appearance && current.owner === useUserStore.getState().user?.id &&
          current.revision === useUserStore.getState().sessionRevision && (live.current.allowed?.() ?? true)) live.current.onCommit(side);
      };
      if (current.afterReturn) reset(commit);
      else { reset(); commit(); }
    },
    onPanResponderTerminate: () => { ++generation.current; attempt.current?.cancel(); reset(); },
  }));
  return { shift, panHandlers: responder.panHandlers, pressAllowed: () => !captured.current };
}
