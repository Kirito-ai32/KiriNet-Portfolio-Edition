import { create } from 'zustand';
import { InteractionReason, InteractionRegistry } from '../services/gesturePolicy';
import { useUserStore } from './userStore';

export const useInteractionStore = create<{ reasons: InteractionReason[]; epoch: number }>(() => ({ reasons: [], epoch: 0 }));
export const interactionLocks = new InteractionRegistry(() => useInteractionStore.setState({ reasons: interactionLocks.reasons(), epoch: interactionLocks.epoch }));
useUserStore.subscribe((next, previous) => { if (next.user?.id !== previous.user?.id || next.sessionRevision !== previous.sessionRevision) interactionLocks.reset(); });
