import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SavePhase } from '../../services/autosave';
import { colors } from '../../constants/theme';
import { useTranslation, userError } from '../../localization';

export function SaveState({ phase, error, retry }: { phase: SavePhase; error?: unknown; retry: () => void }) {
  const { t } = useTranslation();
  return <View style={styles.root} accessibilityLiveRegion="polite">
    <Ionicons name={phase === 'failed' ? 'cloud-offline-outline' : phase === 'saved' ? 'checkmark-circle-outline' : 'cloud-outline'} size={16} color={phase === 'failed' ? colors.error : colors.textSecondary} />
    <Text style={[styles.text, phase === 'failed' && { color: colors.error }]}>{phase === 'failed' ? userError(error, t('refine.saveFailed')) : t(phase === 'saved' ? 'refine.saved' : phase === 'pending' || phase === 'saving' ? 'refine.saving' : 'refine.autosave')}</Text>
    {phase === 'failed' && <Pressable onPress={retry} accessibilityRole="button" accessibilityLabel={t('ui.retry')} style={styles.retry}><Text style={styles.action}>{t('ui.retry')}</Text></Pressable>}
  </View>;
}
const styles = StyleSheet.create({ root: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: 8 }, text: { flex: 1, color: colors.textSecondary, fontSize: 12, lineHeight: 17 }, retry: { minHeight: 48, paddingHorizontal: 10, justifyContent: 'center' }, action: { fontSize: 13, color: colors.primary, fontWeight: '600' } });
