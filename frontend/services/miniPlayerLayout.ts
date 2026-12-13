import type { MediaAppearance } from '../constants/theme';

export function miniPlayerLayout({ height, top, bottom, keyboardTop, inTabs, composer, circle, appearance }: {
  height: number; top: number; bottom: number; keyboardTop?: number; inTabs: boolean; composer?: number; circle?: boolean; appearance: MediaAppearance;
}) {
  // screenY, unlike keyboard height, does not count the IME twice under adjustResize.
  const keyboard = keyboardTop === undefined ? 0 : Math.max(0, height - keyboardTop);
  const obstruction = composer !== undefined ? keyboard + Math.max(0, composer) : keyboard > 0 ? keyboard + appearance.composerClearance : inTabs ? Math.max(bottom, appearance.miniMargin) + appearance.navigationClearance : Math.max(bottom, appearance.miniMargin);
  const offset = obstruction + appearance.inset;
  const room = height - top - offset - appearance.miniHeight - appearance.inset;
  return { bottom: offset, circleSize: Math.min(appearance.floatingCircle, Math.max(appearance.control, room)), fits: room >= (circle ? appearance.control : 0) };
}
