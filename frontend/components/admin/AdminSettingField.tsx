import React from 'react';
import { Switch, Text, View } from 'react-native';
import { AdminAppearance, adminAppearance } from '../../constants/theme';
import { adminStyles } from './AdminChrome';

export function AdminStateBadge({ label, tone = 'muted', appearance: a = adminAppearance }: {
  label: string; tone?: 'muted' | 'pending' | 'applied'; appearance?: AdminAppearance;
}) {
  const color = tone === 'applied' ? a.success : tone === 'pending' ? a.warning : a.secondary;
  return <View style={{ alignSelf: 'flex-start', borderWidth: 1, borderColor: color, borderRadius: a.configuration.badgeRadius, paddingHorizontal: a.configuration.badgeInset }}>
    <Text style={[adminStyles(a).detail, { color }]}>{label}</Text>
  </View>;
}

export function AdminSettingField({ label, detail, status, value, editable, disabled, pending, onChange, appearance: a = adminAppearance }: {
  label: string; detail: string; status: string; value: boolean; editable: boolean; disabled: boolean; pending: boolean;
  onChange: (value: boolean) => void; appearance?: AdminAppearance;
}) {
  const s = adminStyles(a);
  return <View style={{ minHeight: a.target, paddingVertical: a.configuration.rowInset, gap: a.configuration.fieldGap }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: a.gap }}>
      <Text style={[s.heading, { flex: 1, minWidth: 0 }]}>{label}</Text>
      {editable && <View style={{ minHeight: a.target, minWidth: a.target, justifyContent: 'center', alignItems: 'center' }}>
        <Switch accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} value={value} onValueChange={onChange}
          trackColor={{ false: a.border, true: a.accent }} thumbColor={a.text} />
      </View>}
    </View>
    <Text style={s.detail}>{detail}</Text>
    <AdminStateBadge label={status} tone={pending ? 'pending' : editable ? 'applied' : 'muted'} appearance={a} />
  </View>;
}
