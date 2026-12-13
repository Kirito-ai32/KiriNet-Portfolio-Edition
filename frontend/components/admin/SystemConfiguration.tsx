import React from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { AdminAppearance, adminAppearance } from '../../constants/theme';
import { TranslationKey, useTranslation } from '../../localization';
import { configurationKeys, configurationReasons } from '../../services/configurationContract';
import type { ConfigurationState, createSystemConfiguration } from '../../services/systemConfiguration';
import { AdminAction, AdminDataRow, AdminPanel, AdminHistoryFooter, adminStyles } from './AdminChrome';
import { AdminSettingField, AdminStateBadge } from './AdminSettingField';
import { ModerationConfirm } from './ModerationChrome';

export function SystemConfiguration({ view, controller, back, appearance: a = adminAppearance }: {
  view: ConfigurationState; controller: ReturnType<typeof createSystemConfiguration>; back: () => void; appearance?: AdminAppearance;
}) {
  const { t, locale } = useTranslation(), s = adminStyles(a), current = view.view?.current;
  const dirty = Boolean(Object.keys(view.draft).length), locked = view.busy || view.loading || Boolean(view.pending) || view.conflict;
  const toggle = (value: boolean) => t(value ? 'config.on' : 'config.off');
  const preview = view.rollbackVersion !== null ? view.history?.items.find(row => row.version === view.rollbackVersion)?.values :
    { ...(current?.values || { users_directory: true, audit_journal: true, system_monitoring: true }), ...view.draft };
  return <>
    <AdminAction title={t('config.back')} icon="arrow-back-outline" onPress={back} appearance={a} />
    <AdminPanel appearance={a}>
      <Text accessibilityRole="header" style={s.title}>{t('config.title')}</Text>
      <Text style={s.detail}>{t('config.description')}</Text>
      {current && <AdminDataRow label={t('config.version')} value={String(current.version)} appearance={a} />}
      {view.loading && <ActivityIndicator accessibilityLabel={t('config.loading')} color={a.accent} />}
      {view.error && <Text accessibilityRole="alert" style={[s.body, { color: a.error }]}>{t(view.conflict ? 'config.conflict' : view.unknown ? 'config.unknown' : 'config.error')}</Text>}
      {view.receipt && <Text accessibilityRole="alert" style={[s.body, { color: a.success }]}>{t('config.saved', { version: view.receipt.revision.version })}</Text>}
      {!view.view && !view.loading && <AdminAction title={t('config.retry')} onPress={() => { void controller.load(); }} appearance={a} />}
      {view.view?.state === 'uninitialized' && <><Text style={s.body}>{t('config.uninitialized')}</Text>
        <AdminAction title={t('config.initialize')} primary disabled={locked} onPress={() => controller.prepare()} appearance={a} /></>}
      {view.view?.catalog.map(row => <AdminSettingField key={row.key} label={t(`config.key.${row.key}`)} detail={t(`config.detail.${row.key}`)}
        status={t(Object.hasOwn(view.draft, row.key) ? 'config.pending' : `config.state.${row.state}`)}
        value={view.draft[row.key] ?? row.stored ?? false} editable={row.editable && row.operational_enabled} disabled={locked}
        pending={Object.hasOwn(view.draft, row.key)} onChange={value => controller.edit(row.key, value)} appearance={a} />)}
    </AdminPanel>
    {current && <AdminPanel appearance={a}>
      <Text style={s.heading}>{t('config.reason')}</Text>
      {configurationReasons.map(reason => <AdminAction key={reason} title={t(`config.reason.${reason}`)} disabled={locked}
        icon={view.reason === reason ? 'radio-button-on' : 'radio-button-off'} onPress={() => controller.reason(reason)} appearance={a} />)}
      <AdminAction title={t('config.preview')} primary disabled={!dirty || locked} onPress={() => controller.prepare()} appearance={a} />
      <AdminAction title={t('config.refresh')} disabled={dirty || locked} onPress={() => { void controller.load(); }} appearance={a} />
      {view.conflict && <AdminAction title={t('config.reloadDiscard')} onPress={() => { void controller.load(true); }} appearance={a} />}
    </AdminPanel>}
    {view.unknown && <AdminPanel appearance={a}>
      <Text accessibilityRole="alert" style={s.body}>{t('config.unknown')}</Text>
      <AdminAction title={t('config.reconcile')} busy={view.busy} onPress={() => { void controller.reconcile(); }} appearance={a} />
      <AdminAction title={t('config.retrySame')} disabled={view.busy} onPress={() => { void controller.send(); }} appearance={a} />
    </AdminPanel>}
    {view.view && <AdminPanel appearance={a}>
      <Text accessibilityRole="header" style={s.heading}>{t('config.readonly')}</Text>
      <Text style={s.detail}>{t('config.readonlyNote')}</Text>
      {Object.entries(view.view.readonly).map(([key, value]) => <AdminDataRow key={key} label={t(`config.readonly.${key}` as TranslationKey)} value={value.toLocaleString(locale)} appearance={a} />)}
      <Text style={s.detail}>{t('config.notSupported')}</Text>
    </AdminPanel>}
    {current && <AdminPanel appearance={a}>
      <AdminAction title={t('config.history')} disabled={locked} onPress={() => { void controller.history(); }} appearance={a} />
      {view.history?.items.map(row => <View key={row.version} style={{ gap: a.gap }}>
        <Text style={s.heading}>{t('config.saved', { version: row.version })}</Text>
        <Text style={s.detail}>{new Date(row.changed_at).toLocaleString(locale)} / {t(`config.reason.${row.reason}`)}</Text>
        <Text style={s.detail}>{configurationKeys.map(key => `${t(`config.key.${key}`)}: ${toggle(row.values[key])}`).join(' / ')}</Text>
        <AdminAction title={t('config.restore', { version: row.version })} disabled={locked || row.version >= current.version || dirty}
          onPress={() => controller.prepare(row.version)} appearance={a} />
      </View>)}
      {view.history && <AdminHistoryFooter countLabel={t('admin.historyLoaded', { count: view.history.items.length })} moreLabel={t('admin.historyMore')}
        hasMore={view.history.next_before !== null} busy={view.loading} disabled={locked || dirty} onMore={() => { void controller.history(true); }} appearance={a} />}
    </AdminPanel>}
    {view.confirm && <ModerationConfirm title={t('config.confirm')} body={t('config.confirmBody')} label={t('config.apply')}
      cancel={() => controller.cancelConfirm()} confirm={() => { void controller.send(); }}>
      <View style={{ gap: a.configuration.fieldGap, padding: a.configuration.diffInset, borderRadius: a.configuration.diffRadius, backgroundColor: a.surface }}>
        <AdminStateBadge label={t('config.pending')} tone="pending" appearance={a} />
        {configurationKeys.map(key => <AdminDataRow key={key} label={t(`config.key.${key}`)} value={`${current ? toggle(current.values[key]) : '-'} > ${toggle(Boolean(preview?.[key]))}`} appearance={a} />)}
      </View>
    </ModerationConfirm>}
    {view.discard && <ModerationConfirm title={t('config.leaveTitle')} body={t('config.leaveBody')} label={t('config.discard')}
      cancel={() => controller.cancelDiscard()} confirm={() => { controller.close(); back(); }} />}
  </>;
}
