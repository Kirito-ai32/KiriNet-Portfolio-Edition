import AsyncStorage from '../portfolio/storage';
import { getLocales } from 'expo-localization';
import { create } from 'zustand';
import { Language, systemLanguage } from './core';

const STORAGE_KEY = 'kirinet.language.v1';
let revision = 0;
let writes: Promise<void> = Promise.resolve();
let hydration: Promise<void> | null = null;
let committed: Language | null = null;
const deviceLanguage = () => { try { return systemLanguage(getLocales()[0]?.languageCode); } catch { return 'en' as const; } };

type LocaleState = {
  locale: Language; preference: Language | null; ready: boolean;
  hydrate: () => Promise<void>; refreshSystem: () => void; setPreference: (value: Language | null) => Promise<void>;
};

export const useLanguageStore = create<LocaleState>((set, get) => ({
  locale: deviceLanguage(), preference: null, ready: false,
  hydrate: () => {
    if (hydration) return hydration;
    const started = revision;
    hydration = (async () => {
      let preference: Language | null = null;
      try { const value = await AsyncStorage.getItem(STORAGE_KEY); if (value === 'ru' || value === 'en') preference = value; }
      catch { /* A storage read failure keeps a usable system-language interface. */ }
      if (started === revision && started === 0) { committed = preference; set({ preference, locale: preference || deviceLanguage(), ready: true }); }
      else set({ ready: true });
    })();
    return hydration;
  },
  refreshSystem: () => { if (!get().preference) set({ locale: deviceLanguage() }); },
  setPreference: value => {
    const change = ++revision;
    set({ preference: value, locale: value || deviceLanguage() });
    const write = writes.catch(() => {}).then(async () => {
      if (value) await AsyncStorage.setItem(STORAGE_KEY, value); else await AsyncStorage.removeItem(STORAGE_KEY);
      committed = value;
    });
    writes = write;
    return write.catch(error => { if (change === revision) set({ preference: committed, locale: committed || deviceLanguage() }); throw error; });
  },
}));
