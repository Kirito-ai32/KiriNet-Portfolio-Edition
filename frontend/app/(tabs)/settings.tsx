import React, { useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Backdrop } from '../../components/ui/Backdrop';
import { GlassSurface, ui } from '../../components/ui/primitives';
import { SettingsRow } from '../../components/ui/SettingsRow';
import { colors } from '../../constants/theme';
import { useUserStore } from '../../stores/userStore';
import { useLanguageStore, useTranslation, userError } from '../../localization';
import { resolveMediaUrl } from '../../services/media';
import { api } from '../../services/api';
import { resetPushSession, unregisterPushForLogout } from '../../services/notifications';
import { showNotice } from '../../stores/noticeStore';
import { useMiniPlayerInset } from '../../components/media/MediaSessionHost';
import { ControlCenterEntry } from '../../components/admin/ControlCenterEntry';
import { DemoSettings } from '../../portfolio/DemoSettings';

export default function SettingsScreen() {
  const { t } = useTranslation(), router = useRouter(), insets = useSafeAreaInsets();
  const miniInset = useMiniPlayerInset();
  const { user, getAccessToken, clearUser } = useUserStore();
  const locale = useLanguageStore(state => state.locale);
  const [loggingOut, setLoggingOut] = useState(false);
  const [failedAvatar, setFailedAvatar] = useState('');
  const avatar = resolveMediaUrl(user?.avatar);
  const logout = () => showNotice({ titleKey: 'ui.signOut', messageKey: 'ui.areYouSureYouWantToSignOut', confirmKey: 'ui.signOut2', onConfirm: () => {
    if (loggingOut) return;
    setLoggingOut(true);
    void (async () => {
      try {
        const session = useUserStore.getState();
        const userId = session.user?.id, revision = session.sessionRevision;
        const sameSession = () => { const current = useUserStore.getState(); return current.user?.id === userId && current.sessionRevision === revision; };
        const token = getAccessToken();
        if (token) { await unregisterPushForLogout(); if (!sameSession()) throw new Error(t('ui.accountChangedTryAgain')); await api.logout(token); }
        if (!sameSession()) throw new Error(t('ui.accountChangedTryAgain'));
        await clearUser(); router.replace('/');
      } catch (error) { resetPushSession(); showNotice({ titleKey: 'ui.couldNotSignOut', message: userError(error, t('ui.checkYourConnectionPushMustBeDisabledOnTheServerBeforeSigningOut')) }); }
      finally { setLoggingOut(false); }
    })();
  } });
  return <View style={styles.root}><Backdrop subtle />
    <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 12) + 80 + miniInset }]}>
      <Text style={ui.title}>{t('ui.settings')}</Text>
      <GlassSurface style={styles.account}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('refine.account')} onPress={() => router.push('/settings/account')} style={styles.profile}>
          <View style={styles.avatar}>{avatar && avatar !== failedAvatar ? <Image source={{ uri: avatar }} style={styles.image} onError={() => setFailedAvatar(avatar)} /> : <Ionicons name="person-outline" size={24} color={colors.secondary} />}</View>
          <View style={styles.identity}><Text style={styles.name} numberOfLines={1}>{user?.nickname || t('ui.user')}</Text><Text style={styles.status} numberOfLines={1}>{user?.status || t('ui.noStatus')}</Text></View>
          <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
        </TouchableOpacity>
      </GlassSurface>
      <GlassSurface>
        <SettingsRow icon="person-outline" title={t('refine.account')} onPress={() => router.push('/settings/account')} />
        <SettingsRow icon="chatbubbles-outline" title={t('refine.chatsMedia')} onPress={() => router.push('/settings/media')} />
        <SettingsRow icon="globe-outline" title={t('ui.language')} detail={t(locale === 'ru' ? 'ui.russian' : 'ui.english')} onPress={() => router.push('/settings/language')} last />
      </GlassSurface>
      <GlassSurface>
        <SettingsRow icon="information-circle-outline" title={t('refine.aboutApp')} onPress={() => router.push('/settings/about')} last />
      </GlassSurface>
      <ControlCenterEntry />
      <DemoSettings />
      <GlassSurface><SettingsRow icon="log-out-outline" title={t('ui.signOut2')} destructive onPress={logout} disabled={loggingOut} last /></GlassSurface>
      {loggingOut && <ActivityIndicator color={colors.primary} />}
    </ScrollView>
  </View>;
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background }, content: { paddingHorizontal: 14, gap: 12, maxWidth: 540, width: '100%', alignSelf: 'center' },
  account: { marginTop: 2 }, profile: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, minHeight: 72 },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.surfaceLight, borderWidth: 1, borderColor: colors.accent, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' }, image: { width: '100%', height: '100%' },
  identity: { flex: 1 }, name: { fontSize: 17, fontWeight: '600', color: colors.text }, status: { marginTop: 3, fontSize: 12, color: colors.textSecondary },
});
