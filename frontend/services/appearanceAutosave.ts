import { createAutosave } from './autosave';
import { Appearance } from './appearance';
import { useAppearanceStore } from '../stores/appearanceStore';
import { removeReplacedWallpaper } from './wallpaperPhoto';

let session: ReturnType<typeof createAutosave<Appearance>> | undefined;
// The queue outlives the screen, including a pending debounce when Back is pressed.
export function appearanceAutosave() {
  if (!session) session = createAutosave(useAppearanceStore.getState().appearance, async draft => {
    const previous = useAppearanceStore.getState().appearance;
    // Wallpaper editor owns original fields, not subsequently saved bubble overrides.
    await useAppearanceStore.getState().update(current => ({ ...current, glass: draft.glass, wallpaper: draft.wallpaper, chats: draft.chats }));
    removeReplacedWallpaper(previous.wallpaper.uri, useAppearanceStore.getState().appearance);
  }, 300);
  return session;
}
