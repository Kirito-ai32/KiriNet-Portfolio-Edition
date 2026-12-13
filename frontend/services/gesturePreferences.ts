import { useAppearanceStore } from '../stores/appearanceStore';
import { useUserStore } from '../stores/userStore';
import { GestureSettings, gestureSettingsFor, normalizeGestureSettings } from './appearance';

export function useGestureSettings() {
  const owner = useUserStore(state => state.user?.id);
  const appearance = useAppearanceStore(state => state.appearance);
  return gestureSettingsFor(appearance, owner);
}

// A future settings/preset editor uses this same serialized appearance storage.
export async function saveGestureSettings(settings: GestureSettings) {
  const { user, sessionRevision } = useUserStore.getState();
  if (!user) return Promise.reject(new Error('Account required'));
  const current = () => useUserStore.getState().user?.id === user.id && useUserStore.getState().sessionRevision === sessionRevision;
  await useAppearanceStore.getState().hydrate();
  return useAppearanceStore.getState().update(value => ({ ...value,
    accountGestureSettings: { ...value.accountGestureSettings, [encodeURIComponent(user.id)]: normalizeGestureSettings(settings) },
  }), current);
}
