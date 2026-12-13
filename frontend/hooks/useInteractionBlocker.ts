import { useLayoutEffect } from 'react';
import { InteractionReason } from '../services/gesturePolicy';
import { interactionLocks } from '../stores/interactionStore';
import { useUserStore } from '../stores/userStore';

// Leases allow nested modals and make late cleanup harmless after an account reset.
export function useInteractionBlocker(reason: InteractionReason, active = true) {
  const owner = useUserStore(s => `${s.user?.id || ''}:${s.sessionRevision}`);
  useLayoutEffect(() => active ? interactionLocks.acquire(reason) : undefined, [reason, active, owner]);
}
