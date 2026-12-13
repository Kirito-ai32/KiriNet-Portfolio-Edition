import { useLayoutEffect, useMemo } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { IslandSwipe, islandSwipePolicy as policy, swipeSource } from '../services/islandSwipe';
import { usePlaybackSession } from '../services/playbackSessionState';
import { mediaSession } from '../services/mediaSession';
import { useUserStore } from '../stores/userStore';
import { interactionLocks } from '../stores/interactionStore';

export function useIslandSwipe(allowed: () => boolean, enabled: boolean) {
  const controller = useMemo(() => new IslandSwipe(() => {
    const user = useUserStore.getState();
    return { owner: `${user.user?.id || ''}:${user.sessionRevision}`, ...usePlaybackSession.getState() };
  }, allowed, () => interactionLocks.ticket(), direction => mediaSession.step(direction)), [allowed]);
  useLayoutEffect(() => {
    // A -> B -> A still cancels the old gesture, even before React renders again.
    const unsubscribe = usePlaybackSession.subscribe((next, previous) => {
      if (swipeSource(next.item) !== swipeSource(previous.item)) controller.cancel();
    });
    return () => { controller.cancel(); unsubscribe(); };
  }, [controller]);
  return useMemo(() => Gesture.Pan().enabled(enabled).runOnJS(true).maxPointers(1)
    .activeOffsetX([-policy.activate, policy.activate]).failOffsetY([-policy.vertical, policy.vertical])
    .onBegin(event => controller.begin(event))
    .onUpdate(event => controller.update(...controller.distance(event), event.numberOfPointers))
    .onEnd((event, success) => controller.end(...controller.distance(event), success))
    .onFinalize(() => controller.cancel()), [controller, enabled]);
}
