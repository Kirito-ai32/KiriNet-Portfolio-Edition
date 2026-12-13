import { create } from 'zustand';
import { bindIsland, initialIslandUI, IslandMode, IslandUI } from '../services/islandCore';

// Ephemeral presentation only. Media ownership and account appearance remain in their existing stores.
export const useIslandUI = create<IslandUI>(() => initialIslandUI);
export const islandUI = {
  bind(owner: string, source: string) { useIslandUI.setState(state => bindIsland(state, owner, source)); },
  mode(owner: string, source: string, mode: IslandMode) {
    const state = useIslandUI.getState();
    if (state.owner === owner && state.source === source) useIslandUI.setState({ mode });
  },
  reset() { useIslandUI.setState(initialIslandUI); },
};
