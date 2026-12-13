import { create } from 'zustand';
import type { TranslationKey } from '../localization/core';
export type Notice = { message?: string; messageKey?: TranslationKey; titleKey?: TranslationKey; title?: string; confirmKey?: TranslationKey; onConfirm?: () => void;
  actions?: { text?: string; style?: string; onPress?: () => void }[] };
export const useNoticeStore = create<{ notice: Notice | null; show: (notice: Notice) => void; close: () => void }>(set => ({
  notice: null, show: notice => set({ notice }), close: () => set({ notice: null }),
}));
export const showNotice = (notice: Notice) => useNoticeStore.getState().show(notice);
export const showDevelopmentNotice = () => showNotice({ titleKey: 'refine.comingSoon', messageKey: 'refine.inDevelopment' });
