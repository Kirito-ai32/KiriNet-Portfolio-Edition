import { audioSession } from './audioSession';
import { circleSession } from './circleSession';
import { PlaybackItem, playbackItem, playbackQueue } from './playbackSessionCore';
import { utcTime } from './conversationState';
import { activatePlayback, clearPlayback, playbackLibrary, usePlaybackSession } from './playbackSessionState';
import { socketService } from './socket';
import { useUserStore } from '../stores/userStore';
import { t } from '../localization';

export const playableMessage = (row: Parameters<typeof playbackItem>[0]) => playbackItem(row, { music: t('functional.music'), voice: t('ui.voiceMessage'), circle: t('functional.circle') });
export const mediaSession = {
  toggle(item = usePlaybackSession.getState().item) { if (!item) return; if (item.expiresAt && utcTime(item.expiresAt) <= Date.now()) { this.invalidate(item.conversationId, item.messageId); return; } if (item.kind === 'circle') return circleSession.toggle(item); return audioSession.toggle({ ...item, source: item }); },
  stop() { circleSession.stop(); audioSession.reset(); clearPlayback(); },
  seek(fraction: number) { const item = usePlaybackSession.getState().item; if (!item) return; if (item.kind === 'circle') circleSession.seek(fraction); else void audioSession.seek(item.key, fraction); },
  speed(value: number) { const item = usePlaybackSession.getState().item; if (!item) return; if (item.kind === 'circle') circleSession.speed(value); else audioSession.speed(item.key, value); },
  expand(value = true) { usePlaybackSession.setState({ expanded: value }); },
  select(key: string) { const item = usePlaybackSession.getState().queue.find(item => item.key === key); if (item) void this.toggle(item); },
  step(direction: number) { const { item, queue } = usePlaybackSession.getState(); if (!item) return; const target = queue[queue.findIndex(row => row.key === item.key) + direction]; if (target) void this.toggle(target); },
  register(conversationId: string, messages: Parameters<typeof playbackItem>[0][], authoritative = false) {
    const items = messages.map(playableMessage).filter((value): value is PlaybackItem => Boolean(value));
    playbackLibrary.register(conversationId, items);
    const current = usePlaybackSession.getState().item;
    if (current?.conversationId !== conversationId) return;
    const fresh = items.find(item => item.key === current.key);
    const sent = messages.filter(row => row.status === 'sent'), floor = sent.length ? Math.min(...sent.map(row => utcTime(row.timestamp))) : Infinity;
    const previous = usePlaybackSession.getState().queue;
    if (fresh) activatePlayback({ ...current, ...fresh });
    const covered = (item: PlaybackItem) => authoritative && utcTime(item.timestamp) >= floor;
    usePlaybackSession.setState({ queue: playbackQueue(fresh || current, [...previous.filter(item => !covered(item) || items.some(row => row.key === item.key)), ...items]) });
    if (authoritative && covered(current) && !messages.some(row => row.id === current.messageId || row.client_id === current.key)) this.invalidate(conversationId, current.messageId);
  },
  invalidate(conversationId: string, messageId?: string) {
    playbackLibrary.remove(conversationId, messageId);
    const current = usePlaybackSession.getState().item;
    if (current?.conversationId === conversationId && (!messageId || current.messageId === messageId)) this.stop();
    else usePlaybackSession.setState(previous => ({ queue: previous.queue.filter(item => item.conversationId !== conversationId || messageId && item.messageId !== messageId) }));
  },
  reset() { this.stop(); playbackLibrary.clear(); },
};
useUserStore.subscribe((next, previous) => { if (next.user?.id !== previous.user?.id || next.sessionRevision !== previous.sessionRevision) mediaSession.reset(); });
socketService.onMessageDeleted(row => mediaSession.invalidate(row.conversation_id, row.id));
socketService.onNewMessage(row => {
  const current = usePlaybackSession.getState().item;
  const updated = playableMessage(row);
  if (current && updated && current.conversationId === updated.conversationId && current.key === updated.key) activatePlayback({ ...current, ...updated });
});
socketService.onMessageUpdated(row => {
  const current = usePlaybackSession.getState().item;
  if (current?.messageId === row.id) { const updated = playableMessage(row); if (updated) activatePlayback(updated); else mediaSession.invalidate(row.conversation_id, row.id); }
});
socketService.onConversationChange(event => { if (event.event === 'conversation_deleted' || event.event === 'conversation_hidden' || event.event === 'history_cleared') mediaSession.invalidate(event.conversation_id); });
audioSession.onCompleted(ended => { const { item, queue } = usePlaybackSession.getState(); if (item?.kind === 'music' && item.key === ended.key) { const next = queue.slice(queue.findIndex(row => row.key === item.key) + 1).find(row => !row.expiresAt || utcTime(row.expiresAt) > Date.now()); if (next) void mediaSession.toggle(next); } });
