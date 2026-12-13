import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AdminAppearance, adminAppearance } from '../../constants/theme';
import { GlassSurface } from '../ui/primitives';

export function adminStyles(a: AdminAppearance = adminAppearance) {
  return StyleSheet.create({
    panel: { borderRadius: a.radius, borderColor: a.border, backgroundColor: a.surface, padding: a.inset, gap: a.gap },
    title: { color: a.text, fontFamily: a.fontFamily, fontSize: a.title, fontWeight: '600' },
    heading: { color: a.text, fontFamily: a.fontFamily, fontSize: a.heading, fontWeight: '600' },
    body: { color: a.secondary, fontFamily: a.fontFamily, fontSize: a.body, lineHeight: a.body * 1.45 },
    detail: { color: a.secondary, fontFamily: a.fontFamily, fontSize: a.detail, lineHeight: a.detail * 1.45 },
    action: { minHeight: a.target, borderRadius: a.radius, paddingHorizontal: a.inset, paddingVertical: a.gap,
      borderWidth: 1, borderColor: a.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: a.gap },
    row: { minHeight: a.target, flexDirection: 'row', alignItems: 'center', gap: a.gap, paddingVertical: a.gap,
      borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: a.border },
    value: { flex: 1, minWidth: 0, textAlign: 'right', color: a.text, fontSize: a.detail, lineHeight: a.detail * 1.45 },
    label: { flex: 1, minWidth: 0, color: a.secondary, fontSize: a.detail, lineHeight: a.detail * 1.45 },
  });
}
export function AdminPanel({ children, appearance = adminAppearance }: React.PropsWithChildren<{ appearance?: AdminAppearance }>) {
  return <GlassSurface style={adminStyles(appearance).panel}>{children}</GlassSurface>;
}
export function AdminAction({ title, onPress, busy = false, disabled = false, icon, primary = false, iconOnly = false, danger = false, appearance = adminAppearance }: {
  title: string; onPress: () => void; busy?: boolean; disabled?: boolean; primary?: boolean; iconOnly?: boolean; danger?: boolean;
  icon?: React.ComponentProps<typeof Ionicons>['name']; appearance?: AdminAppearance;
}) {
  const s = adminStyles(appearance);
  return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled: disabled || busy, busy }}
    disabled={disabled || busy} onPress={onPress} style={({ pressed }) => [s.action,
      { minWidth: appearance.target, borderColor: danger ? appearance.error : appearance.border, backgroundColor: primary ? appearance.actionSurface : appearance.surface, opacity: disabled || busy ? .5 : pressed ? .75 : 1 }]}>
    {busy ? <ActivityIndicator size="small" color={appearance.text} /> : icon && <Ionicons name={icon} size={appearance.icon} color={danger ? appearance.error : appearance.text} />}
    {!iconOnly && <Text style={[s.heading, { color: danger ? appearance.error : appearance.text, fontSize: appearance.body, flexShrink: 1, textAlign: 'center' }]}>{title}</Text>}
  </Pressable>;
}
export function AdminDataRow({ label, value, appearance = adminAppearance }: { label: string; value: string; appearance?: AdminAppearance }) {
  const s = adminStyles(appearance);
  return <View style={s.row}><Text style={s.label}>{label}</Text><Text style={s.value}>{value}</Text></View>;
}

export function AdminHistoryFooter({ countLabel, moreLabel, hasMore, busy, disabled, onMore, appearance = adminAppearance }: {
  countLabel: string; moreLabel: string; hasMore: boolean; busy: boolean; disabled: boolean; onMore: () => void; appearance?: AdminAppearance;
}) {
  return <View style={{ gap: appearance.gap }}>
    <Text accessibilityLiveRegion="polite" style={adminStyles(appearance).detail}>{countLabel}</Text>
    {hasMore && <AdminAction title={moreLabel} busy={busy} disabled={disabled} onPress={onMore} appearance={appearance} />}
  </View>;
}
