import { useLanguageStore } from './store';
import { errorText, Language, messagePreview, noticeText, translate, TranslationKey } from './core';
export { useLanguageStore } from './store';
export type { Language, TranslationKey } from './core';
export const getLocale = () => useLanguageStore.getState().locale;

export const t = (key: TranslationKey, params?: Record<string, string | number>) => translate(useLanguageStore.getState().locale, key, params);
export const userError = (error: unknown, fallback?: string) => errorText(useLanguageStore.getState().locale, error, fallback);
export const translateUiText = (value: string) => noticeText(useLanguageStore.getState().locale, value);
export const previewText = (message: Parameters<typeof messagePreview>[1], fallback = '') => messagePreview(useLanguageStore.getState().locale, message, fallback);
export function useTranslation() {
  const locale: Language = useLanguageStore(state => state.locale);
  return { locale, t };
}
