import { mediaAppearance, MediaAppearance, customizationAppearance } from '../constants/theme';
import { PlayerStyle } from './appearance';

// Preferences resolve presentation only; no player, queue, gesture or source ownership here.
export function resolvePlayerAppearance(style: PlayerStyle, base: MediaAppearance = mediaAppearance): MediaAppearance {
  const tokens = customizationAppearance.player;
  return { ...base, primary: tokens.palettes[style.palette], glass: style.surface === 'solid' ? base.background : base.glass,
    miniHeight: style.density === 'compact' ? tokens.compactHeight : base.miniHeight,
    miniArtwork: style.density === 'compact' ? tokens.compactArtwork : base.miniArtwork,
    floatingCircle: style.circle === 'compact' ? tokens.compactCircle : base.floatingCircle };
}
