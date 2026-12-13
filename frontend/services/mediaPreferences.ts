export type MediaPreferences = { version: 1; autoLoadImages: boolean; cacheImages: boolean; voiceSpeed: 1 | 1.5 | 2 };
export const MEDIA_KEY = 'kirinet.media.preferences.v1';
export const defaultMediaPreferences: MediaPreferences = { version: 1, autoLoadImages: true, cacheImages: true, voiceSpeed: 1 };
export function normalizeMediaPreferences(input: unknown): MediaPreferences {
  const value = input as Partial<MediaPreferences> | null;
  return { version: 1, autoLoadImages: value?.autoLoadImages !== false, cacheImages: value?.cacheImages !== false,
    voiceSpeed: value?.voiceSpeed === 1.5 || value?.voiceSpeed === 2 ? value.voiceSpeed : 1 };
}
