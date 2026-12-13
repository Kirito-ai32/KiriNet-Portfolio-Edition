import { create } from 'zustand';
import AsyncStorage from '../portfolio/storage';
import * as Crypto from 'expo-crypto';
import { api } from '../services/api';
import { createAutosave } from '../services/autosave';
import { AccountPreferences, defaultAccountPreferences, normalizeAccountPreferences, preferenceChanges } from '../services/accountPreferences';
import { useUserStore } from './userStore';
import { t } from '../localization';

const keyFor = (id: string) => `kirinet.account.settings.v1.${encodeURIComponent(id)}`;
const sessions = new Map<string, { queue: ReturnType<typeof createAutosave<AccountPreferences>>; base: AccountPreferences }>();
let loading: { key: string; promise: Promise<void> } | null = null;
const identity = () => { const state = useUserStore.getState(); return { id: state.user?.id, revision: state.sessionRevision || 0, token: state.getAccessToken() }; };
const same = (id: string, revision: number) => { const state = identity(); return state.id === id && state.revision === revision; };

export const useAccountSettingsStore = create<{
  userId: string | null; value: AccountPreferences; ready: boolean; loading: boolean; error: unknown;
  load: () => Promise<void>; reset: () => void;
}>((set) => ({
  userId: null, value: defaultAccountPreferences, ready: false, loading: false, error: null,
  reset: () => set({ userId: null, value: defaultAccountPreferences, ready: false, loading: false, error: null }),
  load: () => {
    const { id, revision, token } = identity();
    if (!id || !token) { useAccountSettingsStore.getState().reset(); return Promise.resolve(); }
    const key = `${id}:${revision}`;
    if (loading?.key === key) return loading.promise;
    if (useAccountSettingsStore.getState().userId !== id) useAccountSettingsStore.getState().reset();
    set({ userId: id, loading: true, error: null });
    const promise = (async () => {
      try {
        try {
          const cached = await AsyncStorage.getItem(keyFor(id));
          if (cached && same(id, revision) && !useAccountSettingsStore.getState().ready) set({ value: normalizeAccountPreferences(JSON.parse(cached)) });
        } catch { /* A damaged cache must not prevent loading authoritative server preferences. */ }
        const value = normalizeAccountPreferences(await api.getAccountSettings(token));
        if (!same(id, revision)) return;
        await AsyncStorage.setItem(keyFor(id), JSON.stringify(value));
        if (!same(id, revision)) return;
        set({ userId: id, value, ready: true, error: null });
        if (sessions.has(key)) {
          const existing = sessions.get(key)!;
          if (!existing.queue.snapshot().dirty) { existing.base = value; existing.queue.rebase(value); }
        }
        else {
          let attempt: { signature: string; request: object } | null = null;
          const uncertain = { notifications: new Set<string>(), privacy: new Set<string>() };
          const entry = { base: value, queue: null as unknown as ReturnType<typeof createAutosave<AccountPreferences>> };
          const queue = createAutosave(value, async draft => {
            if (!same(id, revision)) throw new Error(t('ui.accountChangedTryAgain'));
            const patch = preferenceChanges(entry.base, draft);
            // A lost ACK may already have applied the previous values, including after a local revert.
            for (const category of ['notifications', 'privacy'] as const) for (const field of uncertain[category]) (patch[category] as Record<string, boolean>)[field] = (draft[category] as Record<string, boolean>)[field];
            const signature = JSON.stringify(patch);
            if (!attempt || attempt.signature !== signature) {
              const current = normalizeAccountPreferences(await api.getAccountSettings(identity().token!));
              if (!same(id, revision)) throw new Error(t('ui.accountChangedTryAgain'));
              attempt = { signature, request: { ...patch, expected_version: current.version, operation_id: Crypto.randomUUID() } };
            }
            for (const category of ['notifications', 'privacy'] as const) for (const field of Object.keys(patch[category])) uncertain[category].add(field);
            let saved: AccountPreferences;
            try { saved = normalizeAccountPreferences(await api.updateAccountSettings(identity().token!, attempt.request)); }
            catch (error) { if ((error as { status?: number }).status === 409) attempt = null; throw error; }
            if (!same(id, revision)) return;
            await AsyncStorage.setItem(keyFor(id), JSON.stringify(saved));
            if (!same(id, revision)) return;
            entry.base = draft; attempt = null; uncertain.notifications.clear(); uncertain.privacy.clear(); set({ value: saved });
          });
          entry.queue = queue; sessions.set(key, entry);
          queue.subscribe(() => {
            if (same(id, revision) && queue.snapshot().phase === 'saved' && !queue.snapshot().dirty) {
              entry.base = useAccountSettingsStore.getState().value;
              queue.rebase(entry.base, true);
            }
          });
        }
      } catch (error) { if (same(id, revision)) set({ error }); }
      finally { if (same(id, revision)) set({ loading: false }); if (loading?.key === key) loading = null; }
    })();
    loading = { key, promise }; return promise;
  },
}));

export function accountSettingsSession() {
  const { id, revision } = identity();
  return id ? sessions.get(`${id}:${revision}`)?.queue : undefined;
}
