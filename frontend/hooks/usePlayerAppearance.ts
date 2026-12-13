import { useMemo } from 'react';
import { useAppearanceStore } from '../stores/appearanceStore';
import { useUserStore } from '../stores/userStore';
import { playerStyleFor } from '../services/appearance';
import { resolvePlayerAppearance } from '../services/playerAppearance';

export function usePlayerAppearance() {
  const appearance = useAppearanceStore(s => s.appearance), owner = useUserStore(s => s.user?.id);
  return useMemo(() => resolvePlayerAppearance(playerStyleFor(appearance, owner)), [appearance, owner]);
}
