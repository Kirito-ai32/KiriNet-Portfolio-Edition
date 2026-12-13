import { useSyncExternalStore } from 'react';
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { useUserStore } from '../stores/userStore';
import { api, getFreshAccessToken } from './api';
import { releaseLink, ReleaseMetadata } from './officialUpdates';
import { t } from '../localization';

type Draft = { id: string; owner: string; revision: number; uri: string; name: string; maxBytes: number; phase: 'uploading' | 'processing' | 'ready' | 'failed'; progress?: number; error?: unknown; verified?: { release_id: string; metadata: ReleaseMetadata; package: string; version_code: number } };
let value: Draft | null = null, request: AbortController | undefined, running: Promise<void> | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(listener => listener());
const valid = (draft: Draft) => { const actor = useUserStore.getState(); return value?.id === draft.id && actor.user?.id === draft.owner && actor.sessionRevision === draft.revision; };
const cleanup = (draft: Draft | null) => {
  if (!draft || Platform.OS === 'web') return;
  const folder = new Directory(Paths.document, 'kirinet-apk-drafts', encodeURIComponent(draft.owner));
  if (draft.uri !== new File(folder, draft.id + '.apk').uri) return;
  try { const file = new File(draft.uri); if (file.exists) file.delete(); } catch { /* Never delete any picker original or Outbox source. */ }
};
export function clearAPKDraft() { request?.abort(); cleanup(value); value = null; running = undefined; emit(); }
export function startAPKDraft(uri: string, name: string, maxBytes: number) {
  if (Platform.OS === 'web') throw new Error(t('functional.nativeOnly'));
  const actor = useUserStore.getState(); if (!actor.user) throw new Error(t('ui.accountChangedTryAgain'));
  if (!name.toLowerCase().endsWith('.apk') || !Number.isSafeInteger(maxBytes) || maxBytes <= 0) throw new Error(t('apk.selectFile'));
  clearAPKDraft();
  const id = randomUUID(), source = new File(uri);
  if (!source.exists || source.size <= 0 || source.size > maxBytes) throw new Error(t('apk.fileTooLarge'));
  const folder = new Directory(Paths.document, 'kirinet-apk-drafts', encodeURIComponent(actor.user.id)); folder.create({ intermediates: true, idempotent: true });
  const target = new File(folder, id + '.apk');
  try { source.copy(target); } catch (error) { if (target.exists) target.delete(); throw error; }
  value = { id, owner: actor.user.id, revision: actor.sessionRevision, uri: target.uri, name, maxBytes, phase: 'uploading' }; emit();
  void retryAPKDraft();
}
export function retryAPKDraft(): Promise<void> {
  const draft = value;
  if (!draft || !valid(draft) || draft.phase === 'ready') return Promise.resolve();
  if (running) return running;
  const controller = new AbortController(); request = controller;
  const update = (patch: Partial<Draft>) => { if (valid(draft)) { value = { ...value!, ...patch }; emit(); } };
  update({ phase: 'uploading', error: undefined, progress: undefined });
  const job = (async () => {
    try {
      const token = await getFreshAccessToken(); if (!valid(draft)) return;
      const verified = await api.uploadAPK(token, draft.uri, draft.id, draft.maxBytes, (sent, total) => { if (total > 0) update({ progress: Math.min(1, sent / total), phase: sent >= total ? 'processing' : 'uploading' }); }, { signal: controller.signal });
      if (verified.release_id !== draft.id || verified.package !== 'com.kirinet.messenger' || !releaseLink(verified.metadata) || !Number.isSafeInteger(verified.version_code)) throw new Error(t('apk.verificationFailed'));
      update({ phase: 'ready', verified, progress: undefined });
      if (valid(draft)) cleanup(draft);
    } catch (error) { update({ phase: 'failed', error, progress: undefined }); }
    finally { if (request === controller) { request = undefined; running = undefined; } }
  })();
  running = job; return job;
}
export const apkDraftSnapshot = () => value;
export const useAPKDraft = () => useSyncExternalStore(callback => { listeners.add(callback); return () => { listeners.delete(callback); }; }, apkDraftSnapshot, apkDraftSnapshot);
useUserStore.subscribe((next, previous) => { if (next.user?.id !== previous.user?.id || next.sessionRevision !== previous.sessionRevision) clearAPKDraft(); });
