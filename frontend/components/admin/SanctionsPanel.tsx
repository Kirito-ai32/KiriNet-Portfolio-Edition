import React from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { adminAppearance, AdminAppearance } from '../../constants/theme';
import { useTranslation, TranslationKey } from '../../localization';
import type { createWarnings, WarningsView } from '../../services/warnings';
import { AdminAction, AdminPanel, adminStyles } from './AdminChrome';
import { ModerationConfirm } from './ModerationChrome';
import { GlassInput } from '../ui/primitives';
import { adminErrorKey } from './AdminContent';
import { SanctionRecord } from './SanctionRecord';

const durationKey = (seconds: number): TranslationKey => seconds === 2592000 ? 'adminSanctions.duration30' : seconds === 3600 ? 'restrictions.duration.3600'
  : seconds === 86400 ? 'restrictions.duration.86400' : 'restrictions.duration.604800';

// Presentation only: all decisions and immutable retries stay in the existing controller.
export function SanctionsPanel({ controller: c, view, disabled = false, clock, appearance: a = adminAppearance }: {
  controller: ReturnType<typeof createWarnings>; view: WarningsView; disabled?: boolean; clock: number; appearance?: AdminAppearance;
}) {
  const { t, locale } = useTranslation(), s = adminStyles(a), scope = view.scope;
  const locked = disabled || view.pending || view.busy || view.loading, limited = view.retryAt > clock;
  const accountAction = view.action === 'suspend' || view.action === 'ban' || view.page?.sanctions.some(r => r.id === view.warningId && (r.type === 'account_suspension' || r.type === 'permanent_ban'));
  const duration = view.action === 'suspend' ? view.page?.account_duration_seconds : view.page?.duration_seconds;
  const target = view.page?.target_user_id || '', selected = view.page?.sanctions.find(r => r.id === view.warningId);
  const operationLabel = view.action === 'ban' ? t('adminSanctions.ban') : view.action === 'suspend' ? t('adminSanctions.suspend') : view.action === 'revoke' ? t('restrictions.revoke') : t('warnings.issue');
  const confirmBody = view.confirm === 'leave' ? t('moderation.leaveBody') : view.confirm === 'ban' ? t('adminSanctions.banFinal')
    : view.action === 'ban' ? t('adminSanctions.banNote') : view.action === 'suspend' ? t('adminSanctions.suspendConfirm')
      : view.action === 'warn' ? t('warnings.confirmIssue') : view.action === 'restrict' ? t('restrictions.confirm') : t('restrictions.confirmRevoke');
  const details = accountAction ? `\n\n${t('adminSanctions.target')}: ${target}\n${operationLabel}${selected ? ': ' + t(`adminSanctions.type.${selected.type}` as TranslationKey) : ''}${view.action === 'suspend' ? ': ' + t(durationKey(view.duration)) : ''}\n\n${view.reason}` : view.action === 'restrict' ? ' ' + t(durationKey(view.duration)) : '';
  return <AdminPanel appearance={a}>
    <Text accessibilityRole="header" style={s.heading}>{t('adminSanctions.title')}</Text>
    <Text style={s.detail}>{t('adminSanctions.scope')}</Text>
    {view.page && <Text selectable style={s.body}>{t('adminSanctions.target')}: {target || t('adminSanctions.invalidTarget')}</Text>}
    {view.page?.server_time && <Text style={s.detail}>{t('restrictions.checked')}: {new Date(view.page.server_time).toLocaleString(locale === 'ru' ? 'ru-RU' : 'en-GB')}</Text>}
    {view.loading && <ActivityIndicator accessibilityLabel={t('admin.checking')} color={a.accent} />}
    {view.page?.sanctions.map(row => <SanctionRecord key={row.id} row={row} appearance={a}>
      {row.type !== 'account_suspension' && row.type !== 'permanent_ban' && row.revoked_reason && <Text style={s.detail}>{row.revoked_reason}</Text>}
      {c.can('revoke', row.id) && <AdminAction title={t('restrictions.revoke')} disabled={locked || limited || Boolean(view.action)} appearance={a} onPress={() => c.choose(row.id, scope)} />}
    </SanctionRecord>)}
    {view.page && !view.page.sanctions.length && <Text style={s.body}>{t('adminSanctions.empty')}</Text>}
    {!view.action && <View style={{ gap: a.sanctions.decisionGap }}>
      {c.can('warn') && <AdminAction title={t('warnings.issue')} disabled={locked || limited} appearance={a} onPress={() => c.choose(null, scope)} />}
      {c.can('restrict') && <AdminAction title={t('restrictions.issue')} disabled={locked || limited} appearance={a} onPress={() => c.choose(null, scope, true)} />}
      {c.can('suspend') && <AdminAction title={t('adminSanctions.suspend')} primary icon="time-outline" disabled={locked || limited} appearance={a} onPress={() => c.chooseAccount('suspend', scope)} />}
      {c.can('ban') && <AdminAction title={t('adminSanctions.ban')} danger icon="ban-outline" disabled={locked || limited} appearance={a} onPress={() => c.chooseAccount('ban', scope)} />}
    </View>}
    {view.page && !c.can('suspend') && !c.can('ban') && <Text style={s.detail}>{t('adminSanctions.unavailable')}</Text>}
    {view.action && <>
      <Text accessibilityRole="header" style={[s.heading, view.action === 'ban' && { color: a.error }]}>{operationLabel}</Text>
      {(view.action === 'restrict' || view.action === 'suspend') && <><Text style={s.body}>{t('restrictions.duration')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: a.sanctions.durationGap }}>
          {duration?.map(value => <View key={value} style={{ minWidth: a.sanctions.durationMinWidth, flexGrow: 1 }}><AdminAction title={t(durationKey(value))} primary={view.duration === value} disabled={locked} appearance={a} onPress={() => c.duration(value, scope)} /></View>)}
        </View></>}
      <Text style={s.body}>{t(view.action === 'ban' ? 'adminSanctions.banNote' : view.action === 'suspend' ? 'adminSanctions.suspendConfirm' : view.action === 'warn' ? 'warnings.reasonNote' : view.action === 'restrict' ? 'restrictions.note' : 'warnings.revokeNote')}</Text>
      {accountAction && view.action === 'revoke' && <Text style={s.body}>{t('adminSanctions.overlap')}</Text>}
      <GlassInput multiline maxLength={2000} value={view.reason} accessibilityLabel={t('warnings.reason')} placeholder={t('warnings.reason')} editable={!locked} autoComplete="off"
        onChangeText={reason => c.reason(reason, scope)} style={{ minHeight: a.sanctions.reasonHeight, maxHeight: a.sanctions.reasonMaxHeight, textAlignVertical: 'top', color: a.text, fontSize: a.body }} />
      <Text style={s.detail}>{Array.from(view.reason).length}/1000</Text>
      {!view.pending && <><AdminAction title={t('moderation.continue')} primary disabled={limited || Array.from(view.reason.trim()).length < 3 || locked} appearance={a} onPress={() => c.prepare(scope)} />
        <AdminAction title={t('studio.cancel')} disabled={view.busy} appearance={a} onPress={() => c.discard(scope)} /></>}
    </>}
    {view.error && <Text accessibilityRole="alert" style={[s.body, { color: a.error }]}>{t(view.error === 'sanction_conflict' || view.error === 'case_conflict' || view.error === 'operation_conflict' ? 'warnings.conflict' : view.error === 'sanctions_indexes_required' ? 'warnings.indexes' : view.error === 'invalid_request' ? 'moderation.invalid' : view.error === 'sanction_target_unavailable' ? 'adminSanctions.invalidTarget' : adminErrorKey(view.error))}</Text>}
    {view.pending && <>
      <Text accessibilityRole="alert" style={s.body}>{t(view.busy ? 'moderation.saving' : 'warnings.uncertain')}</Text>
      <Text selectable style={s.detail}>{t('adminSanctions.recoveryNote')}</Text>
      <AdminAction title={t('adminSanctions.reconcile')} disabled={limited || view.busy} busy={view.loading} appearance={a} onPress={() => { void c.reconcile(scope); }} />
      {view.reconciled && <Text accessibilityRole="alert" style={s.body}>{t('adminSanctions.reconciled')}</Text>}
      <AdminAction title={t('moderation.retrySame')} primary busy={view.busy} disabled={limited || view.loading} appearance={a} onPress={() => { void c.retry(scope); }} />
    </>}
    {view.saved && <Text accessibilityRole="alert" style={[s.body, { color: a.success }]}>{t('restrictions.saved')}</Text>}
    {limited && <Text style={s.detail}>{t('admin.rateLimit', { seconds: Math.max(1, Math.ceil((view.retryAt - clock) / 1000)) })}</Text>}
    <AdminAction title={t('admin.refresh')} busy={view.loading} disabled={locked || limited || Boolean(view.action)} appearance={a} onPress={() => { void c.load(); }} />
    {view.confirm && <ModerationConfirm title={t(view.confirm === 'leave' ? 'moderation.leaveTitle' : view.confirm === 'ban' ? 'adminSanctions.banConfirmTitle' : accountAction ? 'adminSanctions.confirmTitle' : 'warnings.confirmTitle')}
      body={confirmBody + (view.confirm === 'leave' ? '' : details) + (accountAction && view.action === 'revoke' ? '\n\n' + t('adminSanctions.overlap') : '')}
      label={t(view.confirm === 'leave' ? 'moderation.discard' : view.confirm === 'ban' ? 'adminSanctions.banFinalAction' : 'moderation.confirm')} danger={view.action === 'ban'} appearance={a}
      cancel={() => c.cancel(scope)} confirm={() => view.confirm === 'leave' ? c.discard(scope) : c.confirm(scope)} />}
  </AdminPanel>;
}
