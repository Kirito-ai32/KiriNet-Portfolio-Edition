import AsyncStorage from '../portfolio/storage';
import { create } from 'zustand';
import { APPEARANCE_KEY, Appearance, defaultAppearance, normalizeAppearance } from '../services/appearance';

let revision = 0;
let writes: Promise<void> = Promise.resolve();
let hydration: Promise<void> | null = null;
type State = { appearance: Appearance; ready: boolean; hydrate: () => Promise<void>; save: (value: Appearance) => Promise<void>; update: (change: (value: Appearance) => Appearance, allowed?: () => boolean) => Promise<void> };
export const useAppearanceStore = create<State>((set, get) => ({
  appearance: defaultAppearance, ready: false,
  hydrate: () => {
    if (hydration) return hydration;
    const started = revision;
    hydration = (async () => {
      let value = defaultAppearance;
      try { const stored = await AsyncStorage.getItem(APPEARANCE_KEY); if (stored) value = normalizeAppearance(JSON.parse(stored)); }
      catch { /* Corrupt or unavailable local preferences must not block sign-in. */ }
      if (started === revision && revision === 0) set({ appearance: value, ready: true });
      else set({ ready: true });
    })();
    return hydration;
  },
  save: value => {
    ++revision;
    const appearance = normalizeAppearance(value);
    // Commit UI only after storage succeeds, serializing rapid saves.
    const write = writes.catch(() => {}).then(async () => {
      await AsyncStorage.setItem(APPEARANCE_KEY, JSON.stringify(appearance));
      set({ appearance });
    });
    writes = write;
    return write;
  },
  update: (change, allowed = () => true) => {
    ++revision;
    const write = writes.catch(() => {}).then(async () => {
      if (!allowed()) throw new Error('Account changed');
      const appearance = normalizeAppearance(change(get().appearance));
      await AsyncStorage.setItem(APPEARANCE_KEY, JSON.stringify(appearance));
      set({ appearance });
    });
    writes = write; return write;
  },
}));
