import AsyncStorage from '../portfolio/storage';
import { useUserStore } from '../stores/userStore';
import { AccountAccess, AccessScope, AccessPhase } from './accountAccessCore';

let checker: (scope: AccessScope, signal: AbortSignal) => Promise<AccessPhase> = async () => 'unknown';
const key = (id: string) => 'kirinet.account-access.v1.' + encodeURIComponent(id);
export const accountAccess = new AccountAccess({
  read: id => AsyncStorage.getItem(key(id)),
  write: (id, value) => AsyncStorage.setItem(key(id), value),
  check: (scope, signal) => checker(scope, signal),
});
export const setAccountAccessChecker = (value: typeof checker) => { checker = value; };
export function bindAccountAccess() {
  const session = useUserStore.getState();
  return accountAccess.bind(session.user && session.tokens ? { userId: session.user.id, revision: session.sessionRevision } : undefined);
}
void bindAccountAccess();
useUserStore.subscribe((next, previous) => {
  if (next.user?.id !== previous.user?.id || next.sessionRevision !== previous.sessionRevision || Boolean(next.tokens) !== Boolean(previous.tokens)) void bindAccountAccess();
});
