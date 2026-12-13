import React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useAccountPreferences } from '../../hooks/useAccountPreferences';
import { useTranslation, userError } from '../../localization';
import { colors } from '../../constants/theme';
import { SaveState } from './SaveState';
import { preferenceStyles } from './PreferenceRow';

export function AccountSettingsState({ state }: { state: ReturnType<typeof useAccountPreferences> }) {
  const { t } = useTranslation();
  if (state.session && state.snapshot) return <><SaveState phase={state.snapshot.phase} error={state.snapshot.error} retry={() => { void state.session?.flush(); }} />{Boolean(state.error) && <View accessibilityLiveRegion="polite"><Text style={preferenceStyles.hint}>{userError(state.error, t('settings.loadFailed'))}</Text><Pressable accessibilityRole="button" accessibilityLabel={t('ui.retryLoading')} onPress={() => { void state.load(); }} style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 8 }}><Text style={{ color: colors.primary }}>{t('ui.retryLoading')}</Text></Pressable></View>}</>;
  return <View accessibilityLiveRegion="polite">{state.loading ? <ActivityIndicator color={colors.primary} /> : <>
    <Text style={preferenceStyles.hint}>{userError(state.error, t('settings.loadFailed'))}</Text>
    <Pressable accessibilityRole="button" onPress={() => { void state.load(); }} style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 8 }}><Text style={{ color: colors.primary }}>{t('ui.retry')}</Text></Pressable>
  </>}</View>;
}
