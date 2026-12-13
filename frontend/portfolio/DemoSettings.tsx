import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { GlassSurface } from '../components/ui/primitives';
import { SettingsRow } from '../components/ui/SettingsRow';
import { useTranslation } from '../localization';
import { showNotice } from '../stores/noticeStore';
import { useUserStore } from '../stores/userStore';
import { resetDemo } from './provider';
import { colors } from '../constants/theme';
import { bindMessageOutbox } from '../services/messageOutbox';
export function DemoSettings() {
  const { locale } = useTranslation(), ru = locale === 'ru', router = useRouter(); const [busy, setBusy] = useState(false);
  const reset = () => showNotice({ titleKey: 'portfolio.resetTitle', messageKey: 'portfolio.resetBody', confirmKey: 'portfolio.resetAction', onConfirm: () => {
    setBusy(true);
    // Invalidate pending sends/uploads before clearing their durable local state.
    void useUserStore.getState().clearUser().then(bindMessageOutbox).then(resetDemo).then(() => { location.reload(); }).catch(() => setBusy(false));
  } });
  return <GlassSurface><View style={{ padding: 14 }}><Text style={{ color: colors.secondary, fontSize: 11, letterSpacing: 2 }}>PORTFOLIO EDITION</Text><Text style={{ color: colors.textSecondary, marginTop: 7, fontSize: 12, lineHeight: 18 }}>{ru ? 'IndexedDB · Только вымышленные данные · Без сервера' : 'IndexedDB · Fictional data only · No server'}</Text></View>
    <SettingsRow icon="people-outline" title={ru ? 'Сменить демо-аккаунт' : 'Switch demo account'} onPress={() => router.push('/auth/method')} />
    <SettingsRow icon="refresh-outline" title={ru ? 'Сбросить демонстрационные данные' : 'Reset demonstration data'} onPress={reset} disabled={busy} destructive last />
  </GlassSurface>;
}
