import React from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { AdminAppearance, adminAppearance } from '../../constants/theme';
import { useTranslation } from '../../localization';
import type { AuditSecurityView } from '../../services/auditSecurity';
import { AdminAction, AdminPanel, adminStyles } from './AdminChrome';
import { AdminScene } from './ModerationChrome';
import { adminErrorKey } from './AdminContent';

export function MonitoringCenter({ view, refresh, back, limited, appearance: a = adminAppearance }: {
  view: AuditSecurityView; refresh: () => void; back: () => void; limited: boolean; appearance?: AdminAppearance;
}) {
  const { t } = useTranslation(), s = adminStyles(a), snapshot = view.monitoring;
  const color = (state: string) => state === 'healthy' ? a.success : state === 'unavailable' ? a.error : state === 'degraded' ? a.warning : a.secondary;
  return <AdminScene scene="monitoring" appearance={a}>
    <AdminAction title={t('studio.back')} icon="arrow-back-outline" onPress={back} appearance={a} />
    <Text accessibilityRole="header" style={s.heading}>{t('monitoring.title')}</Text>
    <Text style={s.body}>{t('monitoring.scope')}</Text>
    {view.loading && <ActivityIndicator accessibilityLabel={t('admin.checking')} color={a.accent} />}
    {view.error && <Text accessibilityRole="alert" style={[s.body, { color: a.error }]}>{t(view.error === 'monitoring_limited' ? 'monitoring.limited' : view.error === 'monitoring_unavailable' ? 'monitoring.error' : adminErrorKey(view.error))}</Text>}
    {snapshot && <>
      <AdminPanel appearance={a}><Text style={[s.heading, { color: color(snapshot.state) }]}>{t(`monitoring.state.${snapshot.state}`)}</Text>
        <Text selectable style={s.detail}>{t('monitoring.checked')}: {snapshot.checked_at}</Text><Text style={s.detail}>{t('monitoring.partial')}</Text></AdminPanel>
      {snapshot.components.map(row => <View key={row.name} style={{ borderRadius: a.monitoring.cardRadius, borderColor: a.border, borderWidth: 1, padding: a.monitoring.cardInset, gap: a.gap, backgroundColor: a.surface }}>
        <Text style={s.heading}>{t(`monitoring.component.${row.name}`)}</Text>
        <Text style={[s.body, { color: color(row.state) }]}>{t(`monitoring.state.${row.state}`)}</Text>
        <Text style={s.detail}>{t(`monitoring.observation.${row.observation}`)}</Text>
      </View>)}
      <AdminPanel appearance={a}><Text style={s.heading}>{t('monitoring.modules')}</Text><Text style={s.detail}>{t('monitoring.configuration')}</Text>
        {snapshot.modules.map(row => <Text key={row.name} selectable style={s.detail}>{row.name}: {t(row.available ? 'admin.available' : !row.implemented ? 'admin.reserved' : 'admin.disabled')}</Text>)}
      </AdminPanel>
      <AdminPanel appearance={a}><Text style={s.heading}>{t('monitoring.telemetry')}</Text><Text style={s.body}>{t('monitoring.noTelemetry')}</Text></AdminPanel>
    </>}
    {!snapshot && !view.loading && !view.error && <Text style={s.body}>{t('monitoring.empty')}</Text>}
    <AdminAction title={t('admin.refresh')} icon="refresh-outline" onPress={refresh} disabled={limited} busy={view.loading} appearance={a} />
  </AdminScene>;
}
