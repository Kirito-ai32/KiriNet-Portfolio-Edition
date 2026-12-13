import React, { useCallback, useEffect, useReducer } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { SettingsPage } from '../../components/ui/SettingsPage';
import { ConceptPanel } from '../../components/ui/ConceptPanel';
import { PreferenceRow, preferenceStyles } from '../../components/ui/PreferenceRow';
import { SaveState } from '../../components/ui/SaveState';
import { mediaSettingsSession, useMediaSettingsStore } from '../../stores/mediaSettingsStore';
import { useTranslation } from '../../localization';
import { colors } from '../../constants/theme';

export default function MediaSettingsScreen() {
  const { t } = useTranslation(), ready = useMediaSettingsStore(s => s.ready);
  const [, update] = useReducer(n => n + 1, 0);
  useEffect(() => mediaSettingsSession.subscribe(update), []);
  useEffect(() => { void useMediaSettingsStore.getState().hydrate(); }, []);
  useFocusEffect(useCallback(() => () => { void mediaSettingsSession.flushPending(); }, []));
  const snapshot = mediaSettingsSession.snapshot(), value = snapshot.value;
  return <SettingsPage title={t('refine.chatsMedia')}><Text style={preferenceStyles.hint}>{t('settings.deviceLocal')}</Text><ConceptPanel>
    <PreferenceRow icon="image-outline" title={t('settings.autoImages')} hint={t('settings.autoImagesHint')} value={value.autoLoadImages} disabled={!ready} onChange={autoLoadImages => mediaSettingsSession.edit({ ...value, autoLoadImages })} />
  </ConceptPanel><Text style={preferenceStyles.heading}>{t('settings.voiceSpeed')}</Text><ConceptPanel style={styles.speeds}>
    {([1, 1.5, 2] as const).map(speed => <Pressable key={speed} disabled={!ready} accessibilityRole="radio" aria-checked={value.voiceSpeed === speed} accessibilityLabel={t('settings.speedValue', { speed })} accessibilityState={{ checked: value.voiceSpeed === speed }} onPress={() => mediaSettingsSession.edit({ ...value, voiceSpeed: speed })} style={[styles.speed, value.voiceSpeed === speed && styles.selected]}><Text style={styles.label}>{t('settings.speedValue', { speed })}</Text></Pressable>)}
  </ConceptPanel><SaveState phase={snapshot.phase} error={snapshot.error} retry={() => { void mediaSettingsSession.flush(); }} /></SettingsPage>;
}
const styles = StyleSheet.create({ speeds: { flexDirection: 'row', padding: 4, gap: 4 }, speed: { flex: 1, minHeight: 48, justifyContent: 'center', alignItems: 'center', borderRadius: 12 }, selected: { backgroundColor: colors.primaryDeep }, label: { color: colors.text, fontSize: 14 } });
