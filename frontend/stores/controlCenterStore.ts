import { useSyncExternalStore } from 'react';
import * as Crypto from 'expo-crypto';
import { useUserStore } from './userStore';
import { controlCenterApi } from '../services/controlCenter';
import { createControlCenterSession } from '../services/controlCenterSession';

export const controlCenter = createControlCenterSession({
  context: () => {
    const state = useUserStore.getState();
    return state.user?.id && state.tokens?.access_token ? { userId: state.user.id, token: state.tokens.access_token, revision: state.sessionRevision } : null;
  },
  api: controlCenterApi, uuid: () => Crypto.randomUUID(),
});
// Synchronous store notification invalidates grants before any new-account render.
useUserStore.subscribe(() => controlCenter.syncAuth());
export function useControlCenter() {
  return useSyncExternalStore(controlCenter.subscribe, controlCenter.getState, controlCenter.getState);
}
