import React, { useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAccountAccess } from '../../hooks/useAccountAccess';
import { accountAccess } from '../../services/accountAccess';
import { api } from '../../services/api';
import { useUserStore } from '../../stores/userStore';
import { useTranslation } from '../../localization';
import { accountAccessAppearance, AccountAccessAppearance } from '../../constants/theme';
import { GlassSurface, PrimaryButton } from './primitives';

// Overlay, not a navigator replacement: mounted chat drafts/history retain ownership.
export function AccountAccessHost({ appearance: a = accountAccessAppearance }: { appearance?: AccountAccessAppearance }) {
  const state = useAccountAccess(), { t } = useTranslation(), insets = useSafeAreaInsets();
  const [leaving, setLeaving] = useState(false);
  const title = state.knownBlocked ? 'access.blocked' : state.phase === 'authentication' ? 'access.authentication' : state.phase === 'checking' ? 'access.checking' : 'access.unknown';
  const visible = Boolean(state.scope && state.phase !== 'allowed');
  const logout = () => Alert.alert(t('ui.signOut'), t('access.logoutWarning'), [
    { text: t('ui.cancel'), style: 'cancel' },
    { text: t('ui.signOut2'), style: 'destructive', onPress: () => {
      const scope = state.scope, session = useUserStore.getState();
      setLeaving(true);
      void (async () => {
        try { if (session.tokens) await api.logout(session.tokens.access_token); } catch { /* Explicit local exit does not require a healthy server. */ }
        if (accountAccess.current(scope)) await useUserStore.getState().clearUser();
      })().catch(() => undefined).finally(() => setLeaving(false));
    } },
  ]);
  return <Modal visible={visible} transparent animationType="none" onShow={() => Keyboard.dismiss()} onRequestClose={() => {}} accessibilityViewIsModal>
    <ScrollView contentContainerStyle={[styles.page, { backgroundColor: a.scrim, paddingTop: insets.top + a.gap, paddingBottom: insets.bottom + a.gap }]}>
      <GlassSurface style={{ width: '100%', maxWidth: a.width, padding: a.padding, gap: a.gap }}>
        <View style={{ alignItems: 'center' }}><Ionicons name={state.knownBlocked ? 'lock-closed-outline' : 'shield-checkmark-outline'} size={a.icon} color={a.accent} /></View>
        <Text accessibilityRole="header" style={{ color: a.text, fontSize: a.title, fontWeight: '600', textAlign: 'center' }}>{t(title)}</Text>
        <Text style={{ color: a.secondary, fontSize: a.body, lineHeight: a.lineHeight, textAlign: 'center' }}>{t('access.retained')}</Text>
        {state.checking && <ActivityIndicator accessibilityLabel={t('access.checking')} color={a.accent} />}
        <PrimaryButton disabled={state.checking || leaving} onPress={() => { void accountAccess.recheck(); }}><Text style={{ color: a.text }}>{t('access.recheck')}</Text></PrimaryButton>
        <PrimaryButton disabled={leaving} onPress={logout}><Text style={{ color: a.secondary }}>{t('ui.signOut2')}</Text></PrimaryButton>
      </GlassSurface>
    </ScrollView>
  </Modal>;
}
const styles = StyleSheet.create({ page: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 } });
