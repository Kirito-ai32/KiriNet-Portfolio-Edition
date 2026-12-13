import { create } from 'zustand';
import storage from './storage';
import { demoSession } from './session';
import { initializeDemo, worldSnapshot } from './provider';
type Tokens = { access_token: string; refresh_token: string };
type Store = { user: any; tokens: Tokens | null; isLoaded: boolean; sessionRevision: number;
  setUser(user: any, expectedUserId?: string, expectedRevision?: number): Promise<void>;
  setTokens(tokens: Tokens): Promise<void>; setUserAndTokens(user: any, tokens: Tokens): Promise<void>;
  loadUser(): Promise<void>; clearUser(): Promise<void>; getAccessToken(): string | null };
export const useUserStore = create<Store>((set, get) => ({
  user: null, tokens: null, isLoaded: false, sessionRevision: 0,
  async setUser(user, expected, revision) {
    if (expected && expected !== get().user?.id || revision != null && revision !== get().sessionRevision) return;
    if (get().user?.id === user.id) set({ user });
  },
  async setTokens() { /* Demo identity has no refresh token or production credential. */ },
  async setUserAndTokens(user) {
    const world = await worldSnapshot(), actual = world.users.find(row => row.id === user.id);
    if (!actual) throw new Error('Choose an existing fictional demo identity.');
    const revision = get().sessionRevision + 1;
    demoSession.bind({ userId: actual.id, revision });
    set({ user: actual, tokens: { access_token: demoSession.token(actual.id), refresh_token: 'not-a-production-credential' }, sessionRevision: revision });
    await storage.setItem('portfolio.active-account', actual.id);
  },
  async loadUser() {
    await initializeDemo(); const id = await storage.getItem('portfolio.active-account');
    const user = id ? (await worldSnapshot()).users.find(row => row.id === id) : null;
    if (user) await get().setUserAndTokens(user, { access_token: '', refresh_token: '' });
    set({ isLoaded: true });
  },
  async clearUser() {
    demoSession.bind(null); set({ user: null, tokens: null, sessionRevision: get().sessionRevision + 1 });
    await storage.removeItem('portfolio.active-account');
  },
  getAccessToken: () => get().tokens?.access_token || null,
}));
