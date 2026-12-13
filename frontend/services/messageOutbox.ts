import AsyncStorage from '../portfolio/storage';
import { Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import { copyAsync } from 'expo-file-system/legacy';
import { api, ApiTimeoutError, getFreshAccessToken } from './api';
import { Outbox, OutboxJob } from './outboxCore';
import { useUserStore } from '../stores/userStore';
import { socketService } from './socket';
import { t, userError } from '../localization';
import { stickerRef, stickerUrl } from './stickers';
import { accountAccess } from './accountAccess';

const key = (userId: string) => 'kirinet.outbox.v1.' + encodeURIComponent(userId);
const folder = (userId: string) => new Directory(Paths.document, 'kirinet-outbox', encodeURIComponent(userId));
const root = () => new Directory(Paths.document, 'kirinet-outbox').uri + '/';
const local = (uri?: string) => Boolean(uri && /^(file:|content:|blob:|data:)/i.test(uri));

export const messageOutbox = new Outbox({
  current: owner => { const session = useUserStore.getState(); return session.user?.id === owner.userId && session.sessionRevision === owner.revision && Boolean(session.tokens?.access_token); },
  token: getFreshAccessToken,
  async load(userId) {
    const rows = JSON.parse(await AsyncStorage.getItem(key(userId)) || '[]');
    if (!Array.isArray(rows)) return [];
    return rows.slice(0, 50).filter(row => row?.message?.sender_id === userId).map((row: OutboxJob) => {
      const staged = Platform.OS !== 'web' && row.staged?.startsWith(folder(userId).uri + '/') ? row.staged : undefined;
      // Picker/cache grants and web blob URLs are not restart-safe. Do not silently reuse them.
      const mediaUrl = row.uploaded?.media_url || (staged ? staged : local(row.message.media_url) ? '' : row.message.media_url);
      const ref = row.message.message_type === 'sticker' ? stickerRef(row.message.attachment) : undefined;
      const catalogSticker = Boolean(ref && mediaUrl === stickerUrl(ref));
      if (mediaUrl && !local(mediaUrl) && !catalogSticker && !/^\/(?:api\/media-assets\/|uploads\/(?:images|voices)\/)/.test(mediaUrl)) return null;
      return { ...row, staged, message: { ...row.message, media_url: mediaUrl } };
    }).filter(Boolean) as OutboxJob[];
  },
  save: (userId, rows) => rows.length ? AsyncStorage.setItem(key(userId), JSON.stringify(rows)) : AsyncStorage.removeItem(key(userId)),
  async stage(message, signal) {
    if (Platform.OS === 'web') return undefined;
    if (!message.media_url || !/^(file:|content:)/i.test(message.media_url)) throw new Error(t('pass3.sourceMissing'));
    if (signal.aborted) throw new Error(t('pass3.cancelled'));
    if (message.media_url.startsWith(folder(message.sender_id).uri + '/')) {
      const existing = new File(message.media_url);
      if (!existing.exists || existing.size <= 0) throw new Error(t('pass3.sourceMissing'));
      return existing.uri;
    }
    const directory = folder(message.sender_id); directory.create({ intermediates: true, idempotent: true });
    if (!/^[a-zA-Z0-9-]{8,100}$/.test(message.client_id)) throw new Error(t('functional.mediaError'));
    const extension = String(message.attachment?.file_name || (message.message_type === 'voice' ? 'voice.m4a' : 'image.jpg')).split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'bin';
    const target = new File(directory, message.client_id + '.' + extension);
    try {
      await copyAsync({ from: message.media_url, to: target.uri });
      if (signal.aborted && (accountAccess.allowed() || useUserStore.getState().user?.id !== message.sender_id)) throw new Error(t('pass3.cancelled'));
      if (!target.exists || target.size <= 0 || target.size > 50 * 1024 * 1024) throw new Error(t('functional.mediaError'));
      return target.uri;
    } catch (error) { if (target.exists) target.delete(); throw error; }
  },
  async cleanup(uri) {
    if (Platform.OS === 'web' || !uri.startsWith(root()) || uri.includes('/../')) return;
    const file = new File(uri); if (file.exists) file.delete();
  },
  upload(token, message, signal, progress) {
    const control = { signal }, uri = message.media_url!;
    if (message.message_type === 'image') return api.uploadImage(token, uri, message.client_id, progress, control);
    if (message.message_type === 'voice') return api.uploadVoice(token, uri, message.duration_ms || 0, message.client_id, progress, control);
    return api.uploadMedia(token, uri, message.client_id, message.message_type, message.attachment?.original_filename || message.attachment?.file_name || 'video.mp4', message.attachment?.mime_type, progress, control);
  },
  create(token, message, signal) {
    if (['voice', 'image', 'video', 'video_circle', 'file', 'music'].includes(message.message_type) && !message.media_url) throw new Error(t('pass3.sourceMissing'));
    return api.createMessage(token, {
      client_id: message.client_id, conversation_id: message.conversation_id, sender_id: message.sender_id, sender_nickname: message.sender_nickname,
      content: message.content, message_type: message.message_type, attachment: message.attachment, media_url: message.media_url,
      duration_ms: message.duration_ms, image_width: message.image_width, image_height: message.image_height, reply_to_id: message.reply_to_id,
      ...(message.release_id ? { release_id: message.release_id } : {}),
    }, { signal });
  },
  failure: error => error instanceof ApiTimeoutError ? error.message : userError(error, t('ui.couldNotSendTheMessage')),
});

const pauseForAccess = () => messageOutbox.setPaused(!accountAccess.allowed());
pauseForAccess();
accountAccess.subscribe(pauseForAccess);

export function bindMessageOutbox() {
  const session = useUserStore.getState();
  return messageOutbox.bind(session.user && session.tokens ? { userId: session.user.id, revision: session.sessionRevision } : undefined);
}
// Logout/account switches abort synchronously, not after a screen's next effect cleanup.
useUserStore.subscribe((next, previous) => {
  if (next.isLoaded && (next.user?.id !== previous.user?.id || next.sessionRevision !== previous.sessionRevision)) void bindMessageOutbox();
});
socketService.onNewMessage(message => messageOutbox.acknowledge(message));
socketService.onConversationChange(event => {
  if (event.event === 'conversation_hidden' || event.event === 'conversation_deleted') messageOutbox.forgetConversation(event.conversation_id);
});
socketService.onMessageDeleted(event => messageOutbox.forgetMessage(event));
