import React from 'react';
import { Platform, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../constants/theme';

export function PreferenceRow({ icon, title, hint, value, onChange, disabled }: {
  icon: React.ComponentProps<typeof Ionicons>['name']; title: string; hint?: string;
  value: boolean; onChange: (value: boolean) => void; disabled?: boolean;
}) {
  return <View style={styles.row}><Ionicons name={icon} size={21} color={colors.secondary} />
    <View style={styles.copy}><Text style={styles.title}>{title}</Text>{hint && <Text style={styles.hint}>{hint}</Text>}</View>
    <Switch {...(Platform.OS === 'web' ? { activeThumbColor: colors.text } : {})} hitSlop={{ top: 12, bottom: 12, left: 4, right: 4 }} accessibilityLabel={title} accessibilityHint={hint} disabled={disabled} value={value} onValueChange={onChange}
      trackColor={{ false: colors.surfaceLight, true: colors.primaryDeep }} thumbColor={value ? colors.text : colors.offline} />
  </View>;
}
export const preferenceStyles = StyleSheet.create({ hint: { color: colors.textSecondary, fontSize: 12, lineHeight: 18, paddingHorizontal: 8 }, heading: { color: colors.text, fontSize: 14, paddingHorizontal: 8 } });
const styles = StyleSheet.create({ row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 8 }, copy: { flex: 1, gap: 3 }, title: { color: colors.text, fontSize: 14 }, hint: { color: colors.textSecondary, fontSize: 11, lineHeight: 16 } });
