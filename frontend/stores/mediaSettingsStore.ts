import { create } from 'zustand';
import AsyncStorage from '../portfolio/storage';
import { createAutosave } from '../services/autosave';
import { defaultMediaPreferences, MediaPreferences, MEDIA_KEY, normalizeMediaPreferences } from '../services/mediaPreferences';

let hydration: Promise<void> | null = null;
export const useMediaSettingsStore = create<{ value: MediaPreferences; ready: boolean; hydrate: () => Promise<void> }>(set => ({
  value: defaultMediaPreferences, ready: false,
  hydrate: () => {
    if (hydration) return hydration;
    hydration = (async () => {
      let value = defaultMediaPreferences;
      try { const cached = await AsyncStorage.getItem(MEDIA_KEY); if (cached) value = normalizeMediaPreferences(JSON.parse(cached)); }
      catch { /* Invalid local preferences must not prevent launching the messenger. */ }
      mediaSettingsSession.rebase(value); set({ value, ready: true });
    })();
    return hydration;
  },
}));
export const mediaSettingsSession = createAutosave(defaultMediaPreferences, async draft => {
  const value = normalizeMediaPreferences(draft);
  await AsyncStorage.setItem(MEDIA_KEY, JSON.stringify(value));
  useMediaSettingsStore.setState({ value });
});
