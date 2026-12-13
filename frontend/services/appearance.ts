export type WallpaperId = 'night' | 'violet' | 'midnight' | 'custom';
export type Wallpaper = { id: WallpaperId; uri?: string; dim: number; blur: number };
export type BubbleStyle = { shape: 'default' | 'rounded' | 'sharp'; spacing: 'regular' | 'compact'; surface: 'default' | 'glass' | 'solid' | 'outline'; palette: 'purple' | 'violet' | 'plum'; opacity: number; senderLabels: boolean };
export const defaultBubbleStyle: BubbleStyle = { shape: 'default', spacing: 'regular', surface: 'default', palette: 'purple', opacity: 1, senderLabels: true };
export type PlayerStyle = { density: 'regular' | 'compact'; surface: 'glass' | 'solid'; palette: 'purple' | 'violet' | 'plum'; circle: 'regular' | 'compact' };
export const defaultPlayerStyle: PlayerStyle = { density: 'regular', surface: 'glass', palette: 'purple', circle: 'regular' };
export type ChatGestureAction = 'pin' | 'archive' | 'none';
export type GestureSettings = { enabled: boolean; haptics: boolean; sensitivity: 'low' | 'normal' | 'high'; chats: { enabled: boolean; right: ChatGestureAction; left: ChatGestureAction }; messages: { enabled: boolean; reply: 'both' | 'right' | 'left' | 'none' } };
export function normalizeGestureSettings(value: unknown): GestureSettings {
  const data = value as Partial<GestureSettings> | null;
  const action = (value: unknown, fallback: ChatGestureAction): ChatGestureAction => value === 'pin' || value === 'archive' || value === 'none' ? value : fallback;
  return { enabled: data?.enabled !== false, haptics: data?.haptics !== false,
    sensitivity: data?.sensitivity === 'low' || data?.sensitivity === 'high' ? data.sensitivity : 'normal',
    chats: { enabled: data?.chats?.enabled !== false, right: action(data?.chats?.right, 'pin'), left: action(data?.chats?.left, 'archive') },
    messages: { enabled: data?.messages?.enabled !== false, reply: ['both', 'right', 'left', 'none'].includes(data?.messages?.reply || '') ? data!.messages!.reply : 'both' } };
}
export type IslandPosition = { edge: 'left' | 'right'; y: number };
export const defaultIslandPosition: IslandPosition = { edge: 'right', y: 1 };
export function normalizeIslandPosition(value: unknown): IslandPosition {
  const data = value as Partial<IslandPosition> | null;
  return data && (data.edge === 'left' || data.edge === 'right') && typeof data.y === 'number' && Number.isFinite(data.y)
    ? { edge: data.edge, y: Math.max(0, Math.min(1, data.y)) } : { ...defaultIslandPosition };
}
export type Appearance = { version: 1; glass: boolean; wallpaper: Wallpaper; chats: Record<string, Wallpaper>; bubbleStyle?: BubbleStyle; accountBubbleStyles?: Record<string, BubbleStyle>; bubbleOverrides?: Record<string, BubbleStyle>; scopedWallpapers?: Record<string, Wallpaper>; accountPlayerStyles?: Record<string, PlayerStyle>; accountIslandPositions?: Record<string, IslandPosition>; accountGestureSettings?: Record<string, GestureSettings> };
export const gestureSettingsFor = (appearance: Appearance, owner?: string) => normalizeGestureSettings(owner ? appearance.accountGestureSettings?.[encodeURIComponent(owner)] : undefined);
export const islandPositionFor = (appearance: Appearance, owner?: string) => normalizeIslandPosition(owner ? appearance.accountIslandPositions?.[encodeURIComponent(owner)] : undefined);
export const APPEARANCE_KEY = 'kirinet.appearance.v2';
export const defaultWallpaper: Wallpaper = { id: 'night', dim: 0.3, blur: 0 };
export const defaultAppearance: Appearance = { version: 1, glass: true, wallpaper: defaultWallpaper, chats: {} };
const clamp = (value: unknown, fallback: number, max: number) => typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(0, value)) : fallback;
export const appearanceScope = (owner: string, chat: string) => encodeURIComponent(owner) + ':' + encodeURIComponent(chat);
export function normalizePlayerStyle(value: unknown): PlayerStyle {
  const data = value as Partial<PlayerStyle> | null;
  return { density: data?.density === 'compact' ? 'compact' : 'regular', surface: data?.surface === 'solid' ? 'solid' : 'glass',
    palette: data?.palette === 'violet' || data?.palette === 'plum' ? data.palette : 'purple', circle: data?.circle === 'compact' ? 'compact' : 'regular' };
}
export const playerStyleFor = (appearance: Appearance, owner?: string) => normalizePlayerStyle(owner ? appearance.accountPlayerStyles?.[encodeURIComponent(owner)] : undefined);
export function normalizeBubbleStyle(value: unknown): BubbleStyle {
  const data = value as Partial<BubbleStyle> | null;
  const pick = <T extends string>(values: readonly T[], item: unknown, fallback: T): T => values.includes(item as T) ? item as T : fallback;
  return { shape: pick(['default', 'rounded', 'sharp'], data?.shape, 'default'), spacing: pick(['regular', 'compact'], data?.spacing, 'regular'),
    surface: pick(['default', 'glass', 'solid', 'outline'], data?.surface, 'default'), palette: pick(['purple', 'violet', 'plum'], data?.palette, 'purple'),
    opacity: Math.max(0.8, clamp(data?.opacity, 1, 1)), senderLabels: data?.senderLabels !== false };
}
export function bubbleStyleFor(appearance: Appearance, chat?: string, owner?: string): BubbleStyle {
  return normalizeBubbleStyle(owner && chat && appearance.bubbleOverrides?.[appearanceScope(owner, chat)] || owner && appearance.accountBubbleStyles?.[encodeURIComponent(owner)] || appearance.bubbleStyle);
}

export function normalizeWallpaper(value: unknown): Wallpaper {
  const data = value as Partial<Wallpaper> | null;
  let id: WallpaperId = ['night', 'violet', 'midnight', 'custom'].includes(data?.id || '') ? data!.id! : 'night';
  const uri = typeof data?.uri === 'string' && /^(file:|data:image\/)/.test(data.uri) ? data.uri : undefined;
  if (id === 'custom' && !uri) id = 'night';
  return { id, ...(id === 'custom' ? { uri } : {}), dim: clamp(data?.dim, 0.3, 0.85), blur: clamp(data?.blur, 0, 24) };
}

export function normalizeAppearance(value: unknown): Appearance {
  const data = value as Partial<Appearance> | null;
  if (data?.version !== 1) return defaultAppearance;
  const chats: Record<string, Wallpaper> = {};
  if (data.chats && typeof data.chats === 'object') {
    for (const [id, wallpaper] of Object.entries(data.chats).slice(0, 200)) {
      if (/^[\w-]{1,128}$/.test(id) && !['__proto__', 'constructor', 'prototype'].includes(id)) chats[id] = normalizeWallpaper(wallpaper);
    }
  }
  const bubbleOverrides: Record<string, BubbleStyle> = {}, scopedWallpapers: Record<string, Wallpaper> = {};
  const accountBubbleStyles: Record<string, BubbleStyle> = {}, accountPlayerStyles: Record<string, PlayerStyle> = {};
  const accountIslandPositions: Record<string, IslandPosition> = {};
  const accountGestureSettings: Record<string, GestureSettings> = {};
  for (const [id, settings] of Object.entries(data.accountGestureSettings || {}).slice(0, 100)) if (/^[\w%.-]{1,256}$/.test(id) && !['__proto__', 'constructor', 'prototype'].includes(id)) accountGestureSettings[id] = normalizeGestureSettings(settings);
  for (const [id, position] of Object.entries(data.accountIslandPositions || {}).slice(0, 100)) if (/^[\w%.-]{1,256}$/.test(id) && !['__proto__', 'constructor', 'prototype'].includes(id)) accountIslandPositions[id] = normalizeIslandPosition(position);
  for (const [id, style] of Object.entries(data.accountPlayerStyles || {}).slice(0, 100)) if (/^[\w%.-]{1,256}$/.test(id) && !['__proto__', 'constructor', 'prototype'].includes(id)) accountPlayerStyles[id] = normalizePlayerStyle(style);
  for (const [id, style] of Object.entries(data.accountBubbleStyles || {})) if (/^[\w%.-]{1,256}$/.test(id) && !['__proto__', 'constructor', 'prototype'].includes(id)) accountBubbleStyles[id] = normalizeBubbleStyle(style);
  for (const [id, style] of Object.entries(data.bubbleOverrides || {}).slice(0, 200)) if (/^[\w%.-]{1,256}:[\w%.-]{1,256}$/.test(id)) bubbleOverrides[id] = normalizeBubbleStyle(style);
  for (const [id, wall] of Object.entries(data.scopedWallpapers || {}).slice(0, 200)) if (/^[\w%.-]{1,256}:[\w%.-]{1,256}$/.test(id)) scopedWallpapers[id] = normalizeWallpaper(wall);
  return { version: 1, glass: data.glass !== false, wallpaper: normalizeWallpaper(data.wallpaper), chats,
    ...(data.bubbleStyle ? { bubbleStyle: normalizeBubbleStyle(data.bubbleStyle) } : {}),
    ...(data.accountBubbleStyles ? { accountBubbleStyles } : {}),
    ...(data.accountPlayerStyles ? { accountPlayerStyles } : {}),
    ...(data.accountIslandPositions ? { accountIslandPositions } : {}),
    ...(data.accountGestureSettings ? { accountGestureSettings } : {}),
    ...(data.bubbleOverrides ? { bubbleOverrides } : {}), ...(data.scopedWallpapers ? { scopedWallpapers } : {}) };
}

export const wallpaperFor = (appearance: Appearance, chatId?: string, owner?: string) => owner && chatId && appearance.scopedWallpapers?.[appearanceScope(owner, chatId)] || chatId && appearance.chats[chatId] || appearance.wallpaper;
