import { useCallback, useLayoutEffect, useMemo } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { cancelAnimation, makeMutable, SharedValue, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { IslandPosition } from '../services/appearance';
import { clampIsland, IslandBounds, IslandPoint, projectIsland, snapIsland } from '../services/islandGeometry';
import { islandDragPolicy } from '../services/gesturePolicy';
import { saveIslandPosition } from '../services/islandPositionPreferences';
import { swipeSource } from '../services/islandSwipe';
import { usePlaybackSession } from '../services/playbackSessionState';
import { showNotice } from '../stores/noticeStore';
import { motion } from '../constants/motion';

function moveTo(x: SharedValue<number>, y: SharedValue<number>, point: IslandPoint, reduced: boolean) {
  'worklet';
  cancelAnimation(x); cancelAnimation(y);
  x.set(reduced ? point.x : withTiming(point.x, { duration: motion.enter }));
  y.set(reduced ? point.y : withTiming(point.y, { duration: motion.enter }));
}

export function useIslandDrag(current: () => boolean, enabled: boolean, source: string, geometry: IslandBounds, position: IslandPosition, reduced: boolean) {
  const initial = projectIsland(position, geometry);
  const x = useSharedValue(initial.x), y = useSharedValue(initial.y);
  const bounds = useSharedValue(geometry), home = useSharedValue(initial), edge = useSharedValue(position.edge);
  const scope = useSharedValue(0), available = useSharedValue(false), dragging = useSharedValue(false);
  const origin = useSharedValue({ x: 0, y: 0, fingerX: 0, fingerY: 0 });
  const sequence = useSharedValue(0), pending = useSharedValue(0), layoutKey = useSharedValue('');
  const { left, right, top, bottom, fits } = geometry;
  const { edge: positionEdge, y: positionY } = position;
  useLayoutEffect(() => {
    const next = { left, right, top, bottom, fits }, key = JSON.stringify(next);
    if (layoutKey.get() !== key) { scope.set(scope.get() + 1); dragging.set(false); pending.set(0); layoutKey.set(key); }
    bounds.set(next); edge.set(positionEdge); home.set(projectIsland({ edge: positionEdge, y: positionY }, next));
    // A previous save may complete during the next drag. Update its rollback home, not the finger anchor.
    if (!dragging.get() && !pending.get()) moveTo(x, y, home.get(), reduced);
  }, [left, right, top, bottom, fits, positionEdge, positionY, reduced, bounds, edge, home, layoutKey, scope, dragging, pending, x, y]);
  useLayoutEffect(() => {
    const reset = () => { scope.set(scope.get() + 1); dragging.set(false); pending.set(0); moveTo(x, y, home.get(), reduced); };
    reset(); available.set(enabled);
    const unsubscribe = usePlaybackSession.subscribe((next, previous) => {
      if (swipeSource(next.item) !== swipeSource(previous.item)) {
        reset(); available.set(enabled && current() && swipeSource(next.item) === source);
      }
    });
    return () => { scope.set(scope.get() + 1); available.set(false); dragging.set(false); pending.set(0); cancelAnimation(x); cancelAnimation(y); unsubscribe(); };
  }, [current, enabled, source, reduced, scope, available, dragging, pending, x, y, home]);
  const commit = useCallback(async (next: IslandPosition, token: number, id: number) => {
    const valid = () => current() && scope.get() === token && sequence.get() === id;
    if (!valid()) return;
    try { await saveIslandPosition(next, valid); }
    catch {
      if (valid()) {
        pending.set(0);
        if (!dragging.get()) moveTo(x, y, home.get(), reduced);
        showNotice({ messageKey: 'v2.saveFailed' });
      }
    } finally { if (valid()) pending.set(0); }
  }, [current, scope, sequence, pending, dragging, x, y, home, reduced]);
  const gesture = useMemo(() => {
    // Each native recognizer owns its lease; late callbacks cannot finish a newer recognizer's drag.
    const lease = makeMutable({ token: -1, source });
    return Gesture.Pan().enabled(enabled).maxPointers(1).activateAfterLongPress(islandDragPolicy.holdMs)
    .onBegin(() => { 'worklet'; lease.set({ token: scope.get(), source }); })
    .onStart(event => {
      'worklet';
      if (!available.get() || lease.get().token !== scope.get() || !Number.isFinite(event.absoluteX) || !Number.isFinite(event.absoluteY)) return;
      cancelAnimation(x); cancelAnimation(y);
      const safe = clampIsland({ x: x.get(), y: y.get() }, bounds.get()); x.set(safe.x); y.set(safe.y);
      origin.set({ ...safe, fingerX: event.absoluteX, fingerY: event.absoluteY }); dragging.set(true);
    })
    .onUpdate(event => {
      'worklet';
      if (!dragging.get() || lease.get().token !== scope.get() || !available.get()) return;
      if (event.numberOfPointers !== 1 || !Number.isFinite(event.absoluteX) || !Number.isFinite(event.absoluteY)) {
        dragging.set(false); moveTo(x, y, home.get(), reduced); return;
      }
      const point = clampIsland({ x: origin.get().x + event.absoluteX - origin.get().fingerX, y: origin.get().y + event.absoluteY - origin.get().fingerY }, bounds.get());
      x.set(point.x); y.set(point.y);
    })
    .onEnd((_event, success) => {
      'worklet';
      if (!dragging.get() || lease.get().token !== scope.get() || !available.get()) return;
      dragging.set(false);
      if (!success || Math.hypot(x.get() - origin.get().x, y.get() - origin.get().y) < islandDragPolicy.movement) { moveTo(x, y, home.get(), reduced); return; }
      const next = snapIsland({ x: x.get(), y: y.get() }, bounds.get(), edge.get());
      moveTo(x, y, projectIsland(next, bounds.get()), reduced);
      sequence.set(sequence.get() + 1); pending.set(sequence.get());
      scheduleOnRN(commit, next, scope.get(), sequence.get());
    })
    .onFinalize(() => {
      'worklet';
      if (lease.get().token === scope.get() && dragging.get()) { dragging.set(false); moveTo(x, y, home.get(), reduced); }
    });
  }, [enabled, source, scope, available, x, y, bounds, origin, dragging, home, reduced, edge, pending, sequence, commit]);
  const style = useAnimatedStyle(() => {
    // Clamp every frame, including a resize/IME interruption of a snap animation.
    const point = clampIsland({ x: x.get(), y: y.get() }, bounds.get());
    return { transform: [{ translateX: point.x }, { translateY: point.y }] };
  });
  return { gesture, style };
}
