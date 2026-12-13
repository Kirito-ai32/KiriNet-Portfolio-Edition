import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../constants/theme';
import { useTranslation } from '../../localization';

export function SettingsRow({ icon, title, detail, onPress, destructive, last = false, disabled = false, future = false }: {
  icon: React.ComponentProps<typeof Ionicons>['name']; title: string; detail?: string; onPress: () => void; destructive?: boolean; last?: boolean; disabled?: boolean; future?: boolean;
}) {
  const { t } = useTranslation();
  return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityHint={future ? t('refine.inDevelopment') : undefined} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.row, !last && styles.separator, pressed && styles.pressed, disabled && { opacity: 0.5 }]}>
    <Ionicons name={icon} size={20} color={destructive ? colors.error : colors.secondary} />
    <Text style={[styles.title, destructive && { color: colors.error }]}>{title}</Text>
    {Boolean(detail) && <Text style={styles.detail} numberOfLines={1}>{detail}</Text>}
    <Ionicons name={future ? 'time-outline' : 'chevron-forward'} size={future ? 14 : 16} color={colors.textSecondary} />
  </Pressable>;
}
const styles = StyleSheet.create({
  row: { minHeight: 48, paddingVertical: 10, paddingHorizontal: 12, flexDirection: 'row', gap: 12, alignItems: 'center' },
  separator: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }, pressed: { backgroundColor: colors.surfaceLight },
  title: { flex: 1, color: colors.text, fontSize: 14 }, detail: { maxWidth: '35%', color: colors.textSecondary, fontSize: 12 },
});
