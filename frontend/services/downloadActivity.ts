import { useSyncExternalStore } from 'react';
import { useUserStore } from '../stores/userStore';

export type DownloadMessage = { id: string; media_url?: string; message_type?: string; attachment?: Record<string, any>; release_id?: string | null; release?: { version: string; size_bytes?: number } | null };
type Download = { key: string; owner: string; revision: number; message: DownloadMessage; phase: 'downloading' | 'exporting' | 'failed'; error?: unknown };
let rows: Download[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(listener => listener());
export function beginDownload(message: DownloadMessage) {
  const session = useUserStore.getState(), owner = session.user?.id;
  if (!owner) throw new Error('No current account');
  const item: Download = { key: owner + ':' + message.id, owner, revision: session.sessionRevision, message, phase: 'downloading' };
  rows = [...rows.filter(row => row.key !== item.key), item]; emit();
  const update = (phase?: Download['phase'], error?: unknown) => {
    const now = useUserStore.getState();
    if (now.user?.id !== owner || now.sessionRevision !== item.revision) return;
    rows = rows.filter(row => row.key !== item.key);
    if (phase) rows = [...rows, { ...item, phase, error }];
    emit();
  };
  return { exporting: () => update('exporting'), done: () => update(), fail: (error: unknown) => update('failed', error) };
}
useUserStore.subscribe((next, previous) => {
  if (next.user?.id !== previous.user?.id || next.sessionRevision !== previous.sessionRevision) { rows = []; emit(); }
});
export const downloadSnapshot = () => rows;
export const useDownloads = () => useSyncExternalStore(callback => { listeners.add(callback); return () => { listeners.delete(callback); }; }, downloadSnapshot, downloadSnapshot);
