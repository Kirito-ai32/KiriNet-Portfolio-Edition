import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SettingsPage } from '../../components/ui/SettingsPage';
import { ConceptPanel, conceptStyles } from '../../components/ui/ConceptPanel';
import { useTranslation, useLanguageStore, userError } from '../../localization';
import { showNotice } from '../../stores/noticeStore';
import { colors } from '../../constants/theme';
export default function LanguageScreen() {
  const { t } = useTranslation(), preference = useLanguageStore(state => state.preference), setPreference = useLanguageStore(state => state.setPreference);
  return <SettingsPage title={t('ui.language')}><ConceptPanel>{(['ru', 'en', null] as const).map((value, index) => <React.Fragment key={value || 'system'}><Pressable accessibilityRole="radio" aria-checked={preference === value} accessibilityState={{ checked: preference === value }} style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    onPress={() => { void setPreference(value).catch(error => showNotice({ message: userError(error, t('ui.couldNotSaveLanguageTryAgain')) })); }}>
    <Ionicons name={value === null ? 'phone-portrait-outline' : 'globe-outline'} size={20} color={colors.secondary} /><Text style={styles.label}>{t(value === 'ru' ? 'ui.russian' : value === 'en' ? 'ui.english' : 'ui.systemLanguage')}</Text>
    <View style={[styles.indicator, preference === value && styles.selected]}>{preference === value && <Ionicons name="checkmark" color={colors.text} size={16} />}</View></Pressable>{index < 2 && <View style={conceptStyles.separator} />}</React.Fragment>)}</ConceptPanel>
    <ConceptPanel style={styles.info}><Ionicons name="information-circle-outline" size={22} color={colors.secondary} /><View style={styles.infoText}><Text style={styles.infoTitle}>{t('consistency.automaticLanguage')}</Text><Text style={styles.hint}>{t('consistency.automaticLanguageHint')}</Text><Text style={styles.hint}>{t('ui.languagePreferencesAreSavedOnThisDevice')}</Text></View></ConceptPanel></SettingsPage>;
}
const styles = StyleSheet.create({ row: { ...conceptStyles.row, minHeight: 50 }, pressed: { backgroundColor: 'rgba(167,106,245,0.12)' }, label: { fontSize: 14, color: colors.text, flex: 1 }, indicator: { width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }, selected: { borderColor: colors.primary, backgroundColor: colors.primaryDeep }, info: { padding: 14, flexDirection: 'row', alignItems: 'flex-start', gap: 12 }, infoText: { flex: 1, gap: 4 }, infoTitle: { color: colors.text, fontSize: 13 }, hint: { fontSize: 12, lineHeight: 18, color: colors.textSecondary } });
