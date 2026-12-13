import { api } from './api';
import { createAutosave } from './autosave';
import { useUserStore } from '../stores/userStore';
import { t } from '../localization';

type Draft = { nickname: string; status: string; avatar: string; uploadUri?: string };
const sessions = new Map<string, ReturnType<typeof createAutosave<Draft>>>();
export function profileAutosave(user: { id: string; nickname: string; status?: string; avatar?: string }) {
  const revision = useUserStore.getState().sessionRevision || 0;
  const sessionKey = `${user.id}:${revision}`;
  const currentAccount = () => { const state = useUserStore.getState(); return state.user?.id === user.id && (state.sessionRevision || 0) === revision; };
  const existing = sessions.get(sessionKey);
  if (existing) return existing;
  const uploads = new Map<string, string>();
  const session = createAutosave<Draft>({ nickname: user.nickname, status: user.status || '', avatar: user.avatar || '' }, async draft => {
    if (draft.nickname.trim().length < 2) throw new Error(t('ui.nicknameMustContainAtLeast2Characters'));
    const current = useUserStore.getState();
    const token = current.getAccessToken();
    if (!token || !currentAccount()) throw new Error(t('ui.yourSessionExpiredSignInAgain'));
    let avatar = draft.avatar;
    if (draft.uploadUri) {
      if (!uploads.has(draft.uploadUri)) {
        const uploaded = await api.uploadAvatar(token, draft.uploadUri);
        uploads.set(draft.uploadUri, uploaded.avatar || '');
      }
      avatar = uploads.get(draft.uploadUri)!;
    }
    if (!currentAccount()) throw new Error(t('ui.accountChangedTryAgain'));
    const result = await api.updateProfile(token, { nickname: draft.nickname.trim(), status: draft.status.trim(), avatar });
    // A completion from an old account must never restore that account after logout.
    if (currentAccount()) await useUserStore.getState().setUser(result, user.id, revision);
  });
  sessions.set(sessionKey, session);
  return session;
}
