import { useSyncExternalStore } from 'react';
import * as Crypto from 'expo-crypto';
import { api } from './api';
import { FolderController } from './chatFoldersCore';
import { useUserStore } from '../stores/userStore';
import { socketService } from './socket';
import { t } from '../localization';

function token() {
  const value = useUserStore.getState().getAccessToken();
  if (!value) throw new Error(t('ui.yourSessionExpiredSignInAgain'));
  return value;
}
export const chatFolders = new FolderController({ read: () => api.getChatFolders(token()), write: value => api.setChatFolders(token(), value) }, Crypto.randomUUID);
function bindAccount() {
  const state = useUserStore.getState();
  chatFolders.bind(state.user ? `${state.user.id}:${state.sessionRevision}` : null);
}
bindAccount();
useUserStore.subscribe(bindAccount);
socketService.onFoldersChanged(() => { void chatFolders.invalidate(); });
socketService.onConnectionChange(connected => { if (connected) void chatFolders.invalidate(); });
export function useChatFolders() { return useSyncExternalStore(chatFolders.subscribe, chatFolders.getSnapshot, chatFolders.getSnapshot); }
