import { useAppearanceStore } from '../stores/appearanceStore';
import { useUserStore } from '../stores/userStore';
import { IslandPosition, normalizeIslandPosition } from './appearance';

export function saveIslandPosition(position: IslandPosition, allowed: () => boolean) {
  const { user, sessionRevision } = useUserStore.getState();
  if (!user || !allowed()) return Promise.reject(new Error('Island interaction expired'));
  const current = () => allowed() && useUserStore.getState().user?.id === user.id && useUserStore.getState().sessionRevision === sessionRevision;
  return useAppearanceStore.getState().update(value => ({ ...value,
    accountIslandPositions: { ...value.accountIslandPositions, [encodeURIComponent(user.id)]: normalizeIslandPosition(position) },
  }), current);
}
