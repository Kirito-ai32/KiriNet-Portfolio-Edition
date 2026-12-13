import AsyncStorage from '../portfolio/storage';
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import * as Crypto from 'expo-crypto';
import { getFreshAccessToken } from './api';
import { API_URL } from './backend';
import { sessionGuard } from './functionalChat';
import { useUserStore } from '../stores/userStore';
import { t } from '../localization';
import { mediaName } from './mediaPresentation';
import { beginDownload } from './downloadActivity';
import { createDownloadResumable } from 'expo-file-system/legacy';
import { accountAccess } from './accountAccess';
import { AccountAccessError } from './accountAccessCore';
import type { DownloadMessage } from './downloadActivity';

const jobs = new Map<string, Promise<boolean>>();
const saved = new Set<string>();
export function saveChatMedia(message: DownloadMessage): Promise<boolean> {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return Promise.reject(new Error(t('functional.nativeOnly')));
  const actor = useUserStore.getState().user?.id;
  const key = `kirinet.saved.media.v1:${actor}:${message.media_url || message.id}`;
  const old = jobs.get(key); if (old) return old;
  const current = sessionGuard();
  const job = (async () => {
    if (saved.has(key) || await AsyncStorage.getItem(key)) return false;
    const gallery = ['image', 'video', 'video_circle'].includes(message.message_type || '');
    const library = gallery ? await import('expo-media-library') : undefined;
    if (library && !(await library.requestPermissionsAsync(true, [message.message_type === 'image' ? 'photo' : 'video'])).granted) throw new Error(t('functional.mediaPermission'));
    const token = await getFreshAccessToken();
    if (!current()) throw new Error(t('ui.accountChangedTryAgain'));
    const ext = message.release_id ? 'apk' : message.message_type === 'image' ? 'jpg' : (message.attachment?.file_name?.split('.').pop() || 'mp4');
    const folder = new Directory(Paths.cache, 'kirinet-downloads'); folder.create({ intermediates: true, idempotent: true });
    const target = new File(folder, `${Crypto.randomUUID()}.${String(ext).replace(/[^a-z0-9]/gi, '').slice(0, 8)}`);
    const activity = beginDownload(message);
    const operation = accountAccess.operation();
    const transfer = createDownloadResumable(`${API_URL}/messages/${encodeURIComponent(message.id)}/download`, target.uri, { headers: { Authorization: `Bearer ${token}` } });
    const pause = () => { void transfer.pauseAsync().catch(() => undefined); };
    operation.signal.addEventListener('abort', pause, { once: true });
    try {
      const result = await transfer.downloadAsync();
      if (!result || operation.signal.aborted || !accountAccess.allowed()) throw new AccountAccessError(accountAccess.getState().phase);
      if (result.status !== 200) {
        if (result.status === 401 || result.status === 403 || result.status === 503) { accountAccess.observe(operation.scope, 'unknown'); void accountAccess.recheck(); }
        throw new Error(t('functional.mediaError'));
      }
      if (!current()) throw new Error(t('ui.accountChangedTryAgain'));
      if (message.release_id && (!target.exists || target.size !== message.release?.size_bytes)) throw new Error(t('apk.verificationFailed'));
      activity.exporting();
      if (library) await library.Asset.create(target.uri);
      else {
        const destination = await Directory.pickDirectoryAsync();
        if (!current()) throw new Error(t('ui.accountChangedTryAgain'));
        const displayName = mediaName(message.attachment, message.release_id ? `KiriNet-${message.release?.version || 'release'}.apk` : `KiriNet_file.${ext}`).replace(/[\\/\x00-\x1f<>:"|?*]/g, '_').slice(0, 180);
        target.copy(new File(destination, displayName));
      }
      saved.add(key);
      await AsyncStorage.setItem(key, 'saved');
      activity.done();
      return true;
    } catch (error) { activity.fail(error); throw error; }
    finally {
      operation.signal.removeEventListener('abort', pause); operation.release();
      // A policy pause is not permission to erase retained local bytes.
      if (target.exists && !(operation.signal.aborted && accountAccess.current(operation.scope))) target.delete();
    }
  })().finally(() => jobs.delete(key));
  jobs.set(key, job); return job;
}
