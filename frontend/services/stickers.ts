import { t } from '../localization';

export type StickerRef = { schema_version: 1; pack_id: string; sticker_id: string; format: 'static' };
export type Sticker = StickerRef & { label: Record<'ru' | 'en', string>; media_url: string; width: number; height: number };
export type StickerPack = { id: string; title: Record<'ru' | 'en', string>; cover_sticker_id: string; stickers: Sticker[] };
const id = (value: unknown): value is string => typeof value === 'string' && /^[a-z0-9-]{1,64}$/.test(value);
export const stickerKey = (ref: StickerRef) => `${ref.pack_id}:${ref.sticker_id}`;
export const stickerUrl = (ref: StickerRef) => `/api/stickers/media/${ref.pack_id}/${ref.sticker_id}`;
export function stickerRef(value: unknown): StickerRef | undefined {
  if (!value || typeof value !== 'object') return;
  const row = value as Partial<StickerRef>;
  if (row.schema_version === 1 && row.format === 'static' && id(row.pack_id) && id(row.sticker_id))
    return { schema_version: 1, format: 'static', pack_id: row.pack_id, sticker_id: row.sticker_id };
}
function label(value: any): value is Record<'ru' | 'en', string> {
  return value && ['ru', 'en'].every(key => typeof value[key] === 'string' && value[key].trim() && value[key].length <= 100);
}
export function parseStickerCatalog(value: any): StickerPack[] {
  const invalid = () => { throw new Error(t('stickers.catalogInvalid')); };
  if (value?.schema_version !== 1 || !Array.isArray(value.packs) || value.packs.length > 32) return invalid();
  const packs = new Set<string>();
  return value.packs.map((pack: any) => {
    if (!id(pack?.id) || packs.has(pack.id) || !label(pack.title) || !Array.isArray(pack.stickers) || !pack.stickers.length || pack.stickers.length > 100) return invalid();
    packs.add(pack.id); const seen = new Set<string>();
    const stickers = pack.stickers.map((row: any) => {
      const ref = stickerRef(row);
      if (!ref || ref.pack_id !== pack.id || seen.has(ref.sticker_id) || !label(row.label) || row.media_url !== stickerUrl(ref) ||
        !Number.isInteger(row.width) || !Number.isInteger(row.height) || row.width < 1 || row.height < 1 || row.width > 512 || row.height > 512) return invalid();
      seen.add(ref.sticker_id);
      return { ...ref, label: { en: row.label.en, ru: row.label.ru }, media_url: stickerUrl(ref), width: row.width, height: row.height };
    });
    if (!seen.has(pack.cover_sticker_id)) return invalid();
    return { id: pack.id, title: { en: pack.title.en, ru: pack.title.ru }, cover_sticker_id: pack.cover_sticker_id, stickers };
  });
}
export type StickerPreferences = { installed: string[]; favorites: StickerRef[]; recent: StickerRef[] };
export const defaultStickerPreferences: StickerPreferences = { installed: ['kirinet-pulse'], favorites: [], recent: [] };
const references = (value: unknown, limit: number) => {
  const seen = new Set<string>();
  return (Array.isArray(value) ? value : []).flatMap(row => { const ref = stickerRef(row); if (!ref || seen.has(stickerKey(ref))) return []; seen.add(stickerKey(ref)); return [ref]; }).slice(0, limit);
};
export function normalizeStickerPreferences(value: any): StickerPreferences {
  return { installed: Array.isArray(value?.installed) ? [...new Set<string>(value.installed.filter(id))].slice(0, 32) : [...defaultStickerPreferences.installed],
    favorites: references(value?.favorites, 128), recent: references(value?.recent, 32) };
}
export const stickerPreferenceKey = (owner: string) => 'kirinet.stickers.v1.' + encodeURIComponent(owner);
export class StickerPreferenceSession {
  value = normalizeStickerPreferences(undefined);
  private ready = false;
  private writes: Promise<void> = Promise.resolve();
  constructor(private owner: string, private current: () => boolean, private storage: { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<void> }) {}
  async load() {
    const raw = await this.storage.getItem(stickerPreferenceKey(this.owner));
    if (!this.current()) throw new Error(t('ui.accountChangedTryAgain'));
    this.value = normalizeStickerPreferences(raw ? JSON.parse(raw) : undefined); this.ready = true;
    return this.value;
  }
  update(change: (value: StickerPreferences) => StickerPreferences) {
    const write = this.writes.catch(() => {}).then(async () => {
      if (!this.ready || !this.current()) throw new Error(t('ui.accountChangedTryAgain'));
      const next = normalizeStickerPreferences(change(this.value));
      await this.storage.setItem(stickerPreferenceKey(this.owner), JSON.stringify(next));
      if (!this.current()) throw new Error(t('ui.accountChangedTryAgain'));
      this.value = next; return next;
    });
    this.writes = write.then(() => {}, () => {}); return write;
  }
}
export const toggleStickerFavorite = (prefs: StickerPreferences, ref: StickerRef): StickerPreferences => {
  const key = stickerKey(ref), found = prefs.favorites.some(item => stickerKey(item) === key);
  return { ...prefs, favorites: found ? prefs.favorites.filter(item => stickerKey(item) !== key) : [ref, ...prefs.favorites].slice(0, 128) };
};
export const rememberSticker = (prefs: StickerPreferences, ref: StickerRef): StickerPreferences => ({ ...prefs, recent: [ref, ...prefs.recent.filter(item => stickerKey(item) !== stickerKey(ref))].slice(0, 32) });
export function stickerDraft(row: Sticker): { client_id?: string; message_type: 'sticker'; content: string; attachment: StickerRef; media_url: string; image_width: number; image_height: number } {
  return { message_type: 'sticker' as const, content: `[Sticker: ${row.label.en}]`, attachment: stickerRef(row)!, media_url: stickerUrl(row), image_width: row.width, image_height: row.height };
}
