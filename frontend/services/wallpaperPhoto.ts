import { File, Directory, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { Appearance } from './appearance';

export async function persistWallpaperPhoto(uri: string): Promise<{ uri: string; rollback: () => void }> {
  if (Platform.OS === 'web') {
    const blob = await (await fetch(uri)).blob();
    const data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('wallpaper_read_failed'));
      reader.onload = () => resolve(String(reader.result));
      reader.readAsDataURL(blob);
    });
    return { uri: data, rollback: () => {} };
  }
  const directory = new Directory(Paths.document, 'wallpapers-v2');
  directory.create({ intermediates: true, idempotent: true });
  const target = new File(directory, `${randomUUID()}.jpg`);
  const rollback = () => { try { if (target.exists) target.delete(); } catch { /* Only this new file is eligible for rollback. */ } };
  try { new File(uri).copy(target); } catch (error) { rollback(); throw error; }
  return { uri: target.uri, rollback };
}

export function removeReplacedWallpaper(uri: string | undefined, current: Appearance) {
  if (!uri || Platform.OS === 'web' || [current.wallpaper, ...Object.values(current.chats), ...Object.values(current.scopedWallpapers || {})].some(item => item.uri === uri)) return;
  try {
    const directory = new Directory(Paths.document, 'wallpapers-v2');
    const file = new File(uri);
    // Never delete gallery originals, another module's files, or a per-chat wallpaper.
    if (file.parentDirectory.uri.replace(/\/$/, '') !== directory.uri.replace(/\/$/, '') || !/^[\da-f-]{36}\.jpg$/i.test(file.name)) return;
    if (file.exists) file.delete();
  } catch { /* Cleanup failure must not turn a committed preference into a failed save. */ }
}
