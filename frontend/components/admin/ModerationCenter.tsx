import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { adminAppearance, AdminAppearance } from '../../constants/theme';
import { useTranslation, TranslationKey } from '../../localization';
import type { AdminErrorCode } from '../../services/controlCenter';
import type { createModeration, ModerationView } from '../../services/moderation';
import { caseStatuses, reportKinds, CaseAction } from '../../services/moderationContract';
import { GlassInput } from '../ui/primitives';
import { AdminAction, AdminDataRow, AdminPanel, adminStyles } from './AdminChrome';
import { AdminScene, CaseStatusBadge, ModerationConfirm } from './ModerationChrome';
import { WarningsPanel } from './WarningsPanel';

export function moderationErrorKey(code: AdminErrorCode): TranslationKey {
  if (code === 'network_error') return 'admin.network';
  if (code === 'case_not_found') return 'moderation.missing';
  if (code === 'case_conflict' || code === 'operation_conflict') return 'moderation.conflict';
  if (code === 'moderation_indexes_required') return 'moderation.index';
  if (code === 'invalid_request') return 'moderation.invalid';
  if (code === 'invalid_response') return 'admin.invalidResponse';
  return 'moderation.server';
}
export function ModerationCenter({ controller, view, back, appearance: a = adminAppearance }: {
  controller: ReturnType<typeof createModeration>; view: ModerationView; back: () => void; appearance?: AdminAppearance;
}) {
  const { t, locale } = useTranslation(), s = adminStyles(a), [time, setTime] = useState(() => Date.now());
  useEffect(() => { if (!view.retryAt) return; const timer = setInterval(() => setTime(Date.now()), 1000); return () => clearInterval(timer); }, [view.retryAt]);
  const seconds = Math.max(0, Math.ceil((view.retryAt - Math.max(time, view.retryStartedAt)) / 1000));
  const row = view.detail, locked = view.pending || view.busy;
  const date = (value: string) => new Date(value).toLocaleString(locale === 'ru' ? 'ru-RU' : 'en-US');
  const compactDate = (value: string) => new Date(value).toLocaleString(locale === 'ru' ? 'ru-RU' : 'en-US', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const action = (value: CaseAction) => { controller.choose(value, view.scope); if (value === 'review') controller.prepare(view.scope); };
  return <AdminScene scene={`${view.screen}:${view.detailId}:${view.conflict}`} appearance={a}>
    <Text accessibilityRole="header" style={s.title}>{t('moderation.title')}</Text>
    <AdminAction title={t(view.screen === 'queue' ? 'admin.dashboard' : 'moderation.back')} icon="arrow-back-outline" onPress={back} appearance={a} />
    <Text style={s.detail}>{t('moderation.metadataOnly')}</Text>
    {view.screen === 'queue' && <AdminPanel appearance={a}>
      <Text style={s.heading}>{t('moderation.queue')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: a.gap }}>
        {caseStatuses.map(status => <View key={status} style={{ width: a.moderation.filterWidth }}><AdminAction title={t(`moderation.status.${status}`)}
          primary={view.status === status} disabled={locked || seconds > 0} onPress={() => controller.filter(status, view.kind)} appearance={a} /></View>)}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: a.gap }}>
        {([null, ...reportKinds] as const).map(kind => <View key={kind || 'all'} style={{ width: a.moderation.filterWidth }}><AdminAction title={t(kind ? `moderation.kind.${kind}` : 'moderation.allTypes')}
          primary={view.kind === kind} disabled={locked || seconds > 0} onPress={() => controller.filter(view.status, kind)} appearance={a} /></View>)}
      </ScrollView>
    </AdminPanel>}
    {view.error && <AdminPanel appearance={a}><Text accessibilityRole="alert" style={[s.body, { color: a.error }]}>{t(seconds ? 'users.rate' : moderationErrorKey(view.error), { seconds })}</Text>
      {!locked && !view.conflict && <AdminAction title={t('admin.retry')} disabled={seconds > 0} onPress={() => { void controller.refresh(); }} appearance={a} />}
    </AdminPanel>}
    {view.loading && <View accessibilityLiveRegion="polite" style={{ gap: a.gap }}><ActivityIndicator color={a.accent} /><Text style={s.body}>{t('moderation.loading')}</Text></View>}
    {view.screen === 'queue' ? <>
      {!view.rows.length && !view.loading && !view.error && <AdminPanel appearance={a}><Text style={s.body}>{t('moderation.empty')}</Text></AdminPanel>}
      {view.rows.length > 0 && <AdminPanel appearance={a}>{view.rows.map(item => <Pressable key={item.id} accessibilityRole="button"
        accessibilityLabel={t('moderation.openCase', { id: item.id })} onPress={() => { void controller.detail(item.id); }}
        style={({ pressed }) => [s.row, { minHeight: a.moderation.rowHeight, opacity: pressed ? .7 : 1 }]}>
        <View style={{ flex: 1, minWidth: 0, gap: a.moderation.contentGap }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: a.gap }}><Text numberOfLines={2} style={[s.heading, { flex: 1, minWidth: 0 }]}>{t(`moderation.kind.${item.object_type}`)}</Text><CaseStatusBadge status={item.status} appearance={a} /></View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: a.gap }}><Text numberOfLines={1} style={[s.detail, { flex: 1, minWidth: 0 }]}>{item.object_id}</Text><Text style={s.detail}>{compactDate(item.created_at)}</Text></View>
        </View>
      </Pressable>)}</AdminPanel>}
      {view.cursor && <AdminAction title={t('users.more')} busy={view.loadingMore} disabled={seconds > 0 || view.loading} onPress={() => { void controller.load(true); }} appearance={a} />}
      {view.pageLimit && <Text style={s.detail}>{t('moderation.pageLimit')}</Text>}
    </> : <>
      {view.conflict && <AdminPanel appearance={a}>
        <Text accessibilityRole="alert" style={s.heading}>{t('moderation.conflict')}</Text>
        <Text style={s.body}>{t('moderation.conflictBody')}</Text>
        {view.conflictVersion !== null && <Text style={s.detail}>{t('moderation.expectedVersion', { version: view.conflictVersion })}</Text>}
        {row && <Text style={s.detail}>{t('moderation.currentVersion', { version: row.version })}</Text>}
        {view.reason && <Text selectable style={s.body}>{view.reason}</Text>}
        <AdminAction title={t('moderation.refreshCurrent')} busy={view.loading} disabled={seconds > 0} onPress={() => { void controller.refresh(); }} appearance={a} />
        {row && <AdminAction title={t('moderation.reconsider')} onPress={controller.reconsider} appearance={a} />}
      </AdminPanel>}
      {row && <>
        <AdminPanel appearance={a}><CaseStatusBadge status={row.status} appearance={a} />
          <Text accessibilityRole="header" style={s.heading}>{t(`moderation.kind.${row.object_type}`)}</Text>
          <Text selectable style={s.body}>{t('moderation.caseId')}: {row.id}</Text>
          <Text selectable style={s.body}>{t('moderation.targetId')}: {row.object_id}</Text>
          <Text selectable style={s.body}>{t('moderation.reporter')}: {row.reporter_id}</Text>
          <AdminDataRow label={t('moderation.created')} value={date(row.created_at)} appearance={a} />
          {row.reviewer_id && <Text selectable style={s.detail}>{t('moderation.assignee')}: {row.reviewer_id}</Text>}
        </AdminPanel>
        <AdminPanel appearance={a}><Text accessibilityRole="header" style={s.heading}>{t('moderation.reason')}</Text>
          {row.category && <Text style={s.detail}>{t(`report.category.${row.category}`)}</Text>}
          <Text selectable style={s.body}>{row.reason}</Text><Text style={s.detail}>{t('moderation.reasonNote')}</Text></AdminPanel>
        <WarningsPanel caseId={row.id} caseVersion={row.version} disabled={locked || Boolean(view.reason)} appearance={a} />
        <AdminPanel appearance={a}><Text accessibilityRole="header" style={s.heading}>{t('moderation.history')}</Text>
          {row.history.map((event, i) => <View key={`${i}:${event.status}`} style={{ gap: a.moderation.contentGap }}>
            <CaseStatusBadge status={event.status} appearance={a} /><Text selectable style={s.detail}>{event.actor_id} · {date(event.at)}</Text>
            {event.reason && <Text selectable style={s.body}>{event.reason}</Text>}
          </View>)}
        </AdminPanel>
        {!view.conflict && <AdminPanel appearance={a}><Text accessibilityRole="header" style={s.heading}>{t('moderation.review')}</Text>
          {!row.available_actions.length && <Text style={s.body}>{t('moderation.noActions')}</Text>}
          {row.available_actions.map(value => <AdminAction key={value} title={t(`moderation.action.${value}`)} primary onPress={() => action(value)}
            disabled={locked || seconds > 0 || !controller.can(value)} appearance={a} />)}
          {view.decision && view.decision !== 'review' && <>
            <GlassInput accessibilityLabel={t('moderation.decisionReason')} placeholder={t('moderation.decisionReason')} value={view.reason} multiline
              maxLength={1000} editable={!locked} autoComplete="off" onChangeText={value => controller.reason(value, view.scope)}
              style={{ minHeight: a.moderation.reasonHeight, maxHeight: a.moderation.reasonMaxHeight, textAlignVertical: 'top', color: a.text, fontSize: a.body }} />
            <AdminAction title={t('moderation.continue')} disabled={locked || seconds > 0 || Array.from(view.reason.trim()).length < 3}
              onPress={() => controller.prepare(view.scope)} appearance={a} />
          </>}
          <Text style={s.detail}>{t('moderation.noSanctions')}</Text>
        </AdminPanel>}
      </>}
    </>}
    {view.pending && <AdminPanel appearance={a}>
      <Text accessibilityRole="alert" style={s.body}>{t(view.busy ? 'moderation.saving' : view.uncertain ? 'moderation.uncertain' : 'moderation.retrySame')}</Text>
      <AdminAction title={t('moderation.retrySame')} busy={view.busy} disabled={seconds > 0} onPress={() => { void controller.retry(view.scope); }} appearance={a} />
    </AdminPanel>}
    {view.saved && <Text accessibilityLiveRegion="polite" style={[s.body, { color: a.success }]}>{t('moderation.saved')}</Text>}
    <AdminAction title={t('admin.refresh')} icon="refresh-outline" busy={view.loading} disabled={locked || seconds > 0} onPress={() => { void controller.refresh(); }} appearance={a} />
    {view.confirm && <ModerationConfirm title={t(view.confirm === 'leave' ? 'moderation.leaveTitle' : 'moderation.confirmTitle')}
      body={view.confirm === 'leave' ? t('moderation.leaveBody') : t('moderation.confirmBody', { action: t(`moderation.action.${view.decision!}`), id: view.detailId || '' })}
      label={t(view.confirm === 'leave' ? 'moderation.discard' : 'moderation.confirm')} cancel={controller.cancelConfirm}
      confirm={view.confirm === 'leave' ? controller.discard : () => controller.confirm(view.scope)} appearance={a} />}
  </AdminScene>;
}
