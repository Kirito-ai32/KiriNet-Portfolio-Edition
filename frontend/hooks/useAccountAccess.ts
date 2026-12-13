import { useSyncExternalStore } from 'react';
import { accountAccess } from '../services/accountAccess';
export const useAccountAccess = () => useSyncExternalStore(accountAccess.subscribe, accountAccess.getState, accountAccess.getState);
export const useAccountNetwork = () => useAccountAccess().phase === 'allowed';
