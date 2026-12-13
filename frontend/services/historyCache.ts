import AsyncStorage from '../portfolio/storage';
import { useUserStore } from '../stores/userStore';
import { socketService } from './socket';
import { HistoryCache } from './historyCacheCore';

export const historyCache = new HistoryCache(AsyncStorage);
let bound = '';
let ready: Promise<void> = Promise.resolve();
export function bindHistoryCache() {
  const session = useUserStore.getState();
  const identity = session.user && session.tokens ? `${session.user.id}:${session.sessionRevision}` : '';
  if (bound === identity) return ready;
  bound = identity;
  ready = historyCache.bind(identity ? session.user!.id : undefined);
  return ready;
}
useUserStore.subscribe((next, previous) => {
  if (next.user?.id !== previous.user?.id || next.sessionRevision !== previous.sessionRevision) {
    void bindHistoryCache();
    if (!next.user && previous.user) void historyCache.purge(previous.user.id).catch(() => {});
  }
});
socketService.onNewMessage(row => historyCache.upsert({ ...row, status: 'sent' }));
socketService.onMessageUpdated(row => historyCache.upsert({ ...row, status: 'sent' }, true));
socketService.onMessageDeleted(row => historyCache.remove(row.conversation_id, row));
socketService.onConversationChange(event => {
  if (event.event === 'conversation_deleted' || event.event === 'conversation_hidden' || event.event === 'history_cleared') historyCache.forget(event.conversation_id);
});
