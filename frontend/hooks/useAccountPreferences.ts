import { useCallback, useEffect, useReducer } from 'react';
import { useFocusEffect } from 'expo-router';
import { accountSettingsSession, useAccountSettingsStore } from '../stores/accountSettingsStore';
import { useUserStore } from '../stores/userStore';

export function useAccountPreferences() {
  const state = useAccountSettingsStore(), userId = useUserStore(s => s.user?.id);
  const session = state.ready && state.userId === userId ? accountSettingsSession() : undefined;
  const [, update] = useReducer(n => n + 1, 0);
  useEffect(() => {
    return session?.subscribe(update);
  }, [session]);
  useEffect(() => { void useAccountSettingsStore.getState().load(); }, [userId]);
  useFocusEffect(useCallback(() => () => { void session?.flushPending(); }, [session]));
  return { ...state, session, snapshot: session?.snapshot() };
}
