import { useSyncExternalStore } from 'react';
import * as Crypto from 'expo-crypto';
import { useUserStore } from './userStore';
import { createUserReports, reportApi } from '../services/userReports';
export const userReports = createUserReports({ context: () => {
  const s = useUserStore.getState(); return s.user?.id && s.tokens?.access_token ? { userId: s.user.id, revision: s.sessionRevision, token: s.tokens.access_token } : null;
}, api: reportApi, uuid: () => Crypto.randomUUID() });
useUserStore.subscribe(() => userReports.sync());
export const useUserReports = () => useSyncExternalStore(userReports.subscribe, userReports.getState, userReports.getState);
