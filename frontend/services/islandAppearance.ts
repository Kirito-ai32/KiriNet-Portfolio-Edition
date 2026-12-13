import { islandAppearance, mediaAppearance, MediaAppearance } from '../constants/theme';

// Existing account player density changes presentation, never source/gesture state.
export function resolveIslandAppearance(appearance: MediaAppearance) {
  const dense = appearance.miniHeight < mediaAppearance.miniHeight;
  return { ...islandAppearance, compactWidth: dense ? islandAppearance.denseWidth : islandAppearance.compactWidth,
    compactHeight: dense ? islandAppearance.denseHeight : islandAppearance.compactHeight };
}
// Reserve once per active audio source, not on every compact/expanded/hidden transition.
export const islandReservedInset = (appearance: MediaAppearance) => islandAppearance.expandedHeight + appearance.inset;
