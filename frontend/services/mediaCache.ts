import AsyncStorage from '../portfolio/storage';
import { Image } from 'expo-image';
import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { useUserStore } from '../stores/userStore';
import { t } from '../localization';
import { cacheLedgerKey, imageCacheKey, safeCacheFile } from './storagePolicy';
export { imageCacheKey } from './storagePolicy';

let writes: Promise<void> = Promise.resolve();
const leases = new Map<string, number>();
export function retainCachedImage(key: string) {
  leases.set(key, (leases.get(key) || 0) + 1);
  return () => { const count = (leases.get(key) || 1) - 1; if (count) leases.set(key, count); else leases.delete(key); };
}
const capture = () => { const state = useUserStore.getState(); return { id: state.user?.id, revision: state.sessionRevision }; };
const current = (owner: ReturnType<typeof capture>) => { const state = useUserStore.getState(); return Boolean(owner.id && state.user?.id === owner.id && state.sessionRevision === owner.revision); };
async function ledger(owner: string): Promise<string[]> {
  const rows = JSON.parse(await AsyncStorage.getItem(cacheLedgerKey(owner)) || '[]');
  if (!Array.isArray(rows) || rows.some(uri => typeof uri !== 'string' || !/^https?:\/\//.test(uri))) throw new Error(t('settings.cacheClearFailed'));
  return [...new Set<string>(rows)].slice(-1000);
}
export function rememberCachedImage(uri: string, ownerId?: string) {
  const owner = capture();
  if (!owner.id || owner.id !== ownerId || !/^https?:\/\//.test(uri)) return;
  writes = writes.catch(() => {}).then(async () => {
    if (!current(owner)) return;
    const rows = await ledger(owner.id!);
    if (!current(owner)) return;
    await AsyncStorage.setItem(cacheLedgerKey(owner.id!), JSON.stringify([...rows.filter(row => row !== uri), uri].slice(-1000)));
  });
  void writes.catch(() => {});
}
async function cacheFile(key: string) {
  const path = await Image.getCachePathAsync(key);
  if (!path) return null;
  const file = new File(path);
  return safeCacheFile(file.uri, Paths.cache.uri) && file.exists ? file : null;
}
export async function measuredImageCache() {
  if (Platform.OS === 'web') return null;
  const owner = capture(); if (!owner.id) return null;
  await writes.catch(() => {});
  let bytes = 0, files = 0, protectedBytes = 0; const paths = new Set<string>();
  const rows = await ledger(owner.id);
  if (!current(owner)) throw new Error(t('ui.accountChangedTryAgain'));
  for (const uri of rows) {
    const key = imageCacheKey(owner.id, uri), file = await cacheFile(key);
    if (!current(owner)) throw new Error(t('ui.accountChangedTryAgain'));
    if (file && !paths.has(file.uri)) { bytes += file.size; files++; paths.add(file.uri); if (leases.has(key)) protectedBytes += file.size; }
  }
  return { bytes, files, protectedBytes };
}
export async function clearImageCache() {
  if (Platform.OS === 'web') throw new Error(t('settings.cacheNativeOnly'));
  const owner = capture(); if (!owner.id) throw new Error(t('ui.accountChangedTryAgain'));
  const write = writes.catch(() => {}).then(async () => {
    if (!current(owner)) throw new Error(t('ui.accountChangedTryAgain'));
    const remaining: string[] = []; let failed = false;
    const rows = await ledger(owner.id!);
    if (!current(owner)) throw new Error(t('ui.accountChangedTryAgain'));
    for (const uri of rows) {
      const key = imageCacheKey(owner.id!, uri), file = await cacheFile(key);
      if (!current(owner)) throw new Error(t('ui.accountChangedTryAgain'));
      if (leases.has(key)) { remaining.push(uri); continue; }
      try { if (file) file.delete(); } catch { remaining.push(uri); failed = true; }
    }
    await AsyncStorage.setItem(cacheLedgerKey(owner.id!), JSON.stringify(remaining));
    if (failed) throw new Error(t('settings.cacheClearFailed'));
  });
  writes = write; await write;
}
export function formatCacheBytes(bytes: number, locale: string) {
  const unit = bytes >= 1024 * 1024 * 1024 ? 'GB' : bytes >= 1024 * 1024 ? 'MB' : bytes >= 1024 ? 'KB' : 'B';
  const value = bytes / ({ GB: 1073741824, MB: 1048576, KB: 1024, B: 1 }[unit]);
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value)} ${unit}`;
}
