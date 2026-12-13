export type IslandMode = 'compact' | 'expanded' | 'hidden';
export type IslandUI = { owner: string; source: string; mode: IslandMode };
export const initialIslandUI: IslandUI = { owner: '', source: '', mode: 'compact' };
export const bindIsland = (state: IslandUI, owner: string, source: string): IslandUI => state.owner === owner && state.source === source ? state : { owner, source, mode: 'compact' };
export function islandVisible({ audio, sourceChat, blocked, fits, owner }: { audio: boolean; sourceChat: boolean; blocked: boolean; fits: boolean; owner: boolean }) {
  return audio && !sourceChat && !blocked && fits && owner;
}
export function canIslandStep(keys: string[], current: string, direction: number) {
  const index = keys.indexOf(current); return index >= 0 && (direction === 1 || direction === -1) && Boolean(keys[index + direction]);
}
