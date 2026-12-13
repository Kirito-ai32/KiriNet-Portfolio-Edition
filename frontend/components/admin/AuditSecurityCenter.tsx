import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { AdminAppearance, adminAppearance } from '../../constants/theme';
import { TranslationKey, useTranslation } from '../../localization';
import { GlassInput } from '../ui/primitives';
import { adminCan } from '../../services/controlCenter';
import type { AdminErrorCode, AdminCapabilities } from '../../services/controlCenter';
import { auditActions, auditCategories, auditOutcomes, auditDateRange, accountAuditOperation } from '../../services/auditSecurityContract';
import type { AuditEvent, AuditFilters } from '../../services/auditSecurityContract';
import type { AuditSecurityView, createAuditSecurity } from '../../services/auditSecurity';
import { AdminAction, AdminPanel, adminStyles } from './AdminChrome';
import { AdminScene, ModerationConfirm } from './ModerationChrome';
import { adminErrorKey } from './AdminContent';
import { MonitoringCenter } from './MonitoringCenter';

export function AuditValue({ label, value, appearance: a = adminAppearance }: { label: string; value: string; appearance?: AdminAppearance }) {
  const s = adminStyles(a);
  return <View style={{ gap: a.audit.valueGap, minWidth: 0 }}><Text style={s.detail}>{label}</Text><Text selectable style={[s.body, { color: a.text }]}>{value}</Text></View>;
}
export function AuditActionLabel({ action, appearance: a = adminAppearance }: { action: AuditEvent['action']; appearance?: AdminAppearance }) {
  const { t } = useTranslation(), s = adminStyles(a), operation = accountAuditOperation(action);
  return <View style={[{ minWidth: 0, gap: a.audit.actionGap }, operation && { borderLeftWidth: a.audit.actionMarkWidth,
    borderLeftColor: operation === 'revoke' ? a.accent : a.error, paddingLeft: a.audit.actionInset }]}>
    <Text style={s.heading}>{t(action ? `audit.action.${action}` : 'audit.unknown')}</Text>
    {operation && <Text style={s.detail}>{t('audit.accountOperation')}: {t(`audit.accountOperation.${operation}`)}</Text>}
  </View>;
}
export function AuditEventCard({ event, open, appearance: a = adminAppearance }: { event: AuditEvent; open?: () => void; appearance?: AdminAppearance }) {
  const { t, locale } = useTranslation(), s = adminStyles(a), label = t(event.action ? `audit.action.${event.action}` : 'audit.unknown');
  const color = { applied: a.success, denied: a.error, attempted: a.warning, unconfirmed: a.secondary }[event.outcome];
  const content = <>
    <AuditActionLabel action={event.action} appearance={a} />
    <View testID="audit-event-outcome" style={{ borderRadius: a.audit.badgeRadius, borderColor: color, borderWidth: 1, alignSelf: 'flex-start', paddingHorizontal: a.audit.badgeInset }}>
      <Text style={[s.detail, { color }]}>{t(`audit.outcome.${event.outcome}`)}</Text>
    </View>
    <Text style={s.detail}>{event.occurred_at ? new Date(event.occurred_at).toLocaleString(locale === 'ru' ? 'ru-RU' : 'en-GB') : t('audit.unknown')}</Text>
    <Text style={s.detail}>{t('audit.actor')}: {event.actor_id || t('audit.unknown')}</Text>
  </>;
  const style = { minHeight: a.target, borderWidth: 1, borderColor: a.border, backgroundColor: a.surface, borderRadius: a.audit.eventRadius,
    padding: a.audit.eventInset, gap: a.gap };
  return open && event.id ? <Pressable accessibilityRole="button" accessibilityLabel={t('audit.open', { action: label })} onPress={open} style={style}>{content}</Pressable> : <View style={style}>{content}</View>;
}
function Filters({ view, controller, limited, appearance: a }: { view: AuditSecurityView; controller: ReturnType<typeof createAuditSecurity>; limited: boolean; appearance: AdminAppearance }) {
  const { t } = useTranslation(), s = adminStyles(a), [draft, setDraft] = useState<AuditFilters>({ ...view.filters }), [custom, setCustom] = useState(Boolean(view.filters.since));
  const [first, setFirst] = useState(view.filters.since?.slice(0, 10) || ''), [last, setLast] = useState(view.filters.until ? new Date(Date.parse(view.filters.until) - 1).toISOString().slice(0, 10) : '');
  const [invalid, setInvalid] = useState(false), [expanded, setExpanded] = useState(false);
  const choose = (key: keyof AuditFilters, value: string | undefined) => setDraft(v => ({ ...v, [key]: value }));
  const chips = (key: 'action' | 'category' | 'outcome', values: readonly string[], prefix: string) => <>
    <Text style={s.detail}>{t(`audit.${key}`)}</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"><View style={{ flexDirection: 'row', gap: a.gap }}>
      {[undefined, ...values].map(value => <View key={value || 'all'} style={{ minWidth: a.audit.filterWidth }}><AdminAction title={t(value ? `${prefix}.${value}` as TranslationKey : 'audit.all')}
        primary={draft[key] === value} onPress={() => choose(key, value)} appearance={a} /></View>)}
    </View></ScrollView>
  </>;
  const apply = () => { try { const range = custom ? auditDateRange(first, last) : {}; setInvalid(false);
    controller.filter({ ...draft, since: undefined, until: undefined, ...range }, view.scope); } catch { setInvalid(true); } };
  return <AdminPanel appearance={a}>
    <AdminAction title={t(expanded ? 'audit.hideFilters' : 'audit.filters')} icon="options-outline" onPress={() => setExpanded(!expanded)} appearance={a} />
    {expanded && <>
      <Text style={s.detail}>{t('audit.range')}</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: a.gap }}>
        {([1, 7, 30] as const).map(days => <AdminAction key={days} title={t('audit.days', { days })} primary={!custom && draft.days === days}
          onPress={() => { setCustom(false); setDraft(v => ({ ...v, days })); }} appearance={a} />)}
        <AdminAction title={t('audit.custom')} primary={custom} onPress={() => setCustom(true)} appearance={a} />
      </View>
      {custom && <><Text style={s.detail}>{t('audit.dateNote')}</Text>
        <GlassInput accessibilityLabel={t('audit.since')} placeholder={t('audit.since')} value={first} onChangeText={setFirst} maxLength={10} autoCorrect={false} style={{ minHeight: a.audit.fieldHeight }} />
        <GlassInput accessibilityLabel={t('audit.until')} placeholder={t('audit.until')} value={last} onChangeText={setLast} maxLength={10} autoCorrect={false} style={{ minHeight: a.audit.fieldHeight }} /></>}
      {chips('action', auditActions, 'audit.action')}{chips('category', auditCategories, 'audit.category')}{chips('outcome', auditOutcomes, 'audit.outcome')}
      <GlassInput accessibilityLabel={t('audit.actorFilter')} placeholder={t('audit.actorFilter')} value={draft.actor_id || ''} autoCapitalize="none" autoCorrect={false} maxLength={128}
        onChangeText={value => choose('actor_id', value.trim() || undefined)} style={{ minHeight: a.audit.fieldHeight }} />
      {invalid && <Text accessibilityRole="alert" style={[s.body, { color: a.error }]}>{t('audit.invalid')}</Text>}
      <AdminAction title={t('audit.apply')} primary disabled={limited} onPress={apply} appearance={a} />
    </>}
  </AdminPanel>;
}
export function auditErrorKey(code: AdminErrorCode): TranslationKey {
  if (code === 'audit_indexes_required') return 'audit.indexes';
  if (code === 'audit_read_limited') return 'audit.limited';
  if (code === 'audit_event_not_found') return 'audit.missing';
  if (code === 'invalid_request') return 'audit.invalid';
  if (code === 'audit_state_unavailable') return 'audit.server';
  return adminErrorKey(code);
}
export function AuditSecurityCenter({ view, controller, capabilities, back, end, appearance: a = adminAppearance }: {
  view: AuditSecurityView; controller: ReturnType<typeof createAuditSecurity>; capabilities: AdminCapabilities | null; back: () => void;
  end: (scope: number) => void; appearance?: AdminAppearance;
}) {
  const { t } = useTranslation(), s = adminStyles(a), [clock, setClock] = useState(() => Date.now()), [showRights, setShowRights] = useState(false);
  useEffect(() => { if (!view.retryAt) return; const timer = setInterval(() => setClock(Date.now()), 1000); return () => clearInterval(timer); }, [view.retryAt]);
  const limited = view.retryAt > clock, own = view.session, detail = view.detail, unknown = t('audit.unknown');
  if (view.mode === 'monitoring') return <MonitoringCenter view={view} refresh={() => { void controller.refresh(); }} back={back} limited={limited} appearance={a} />;
  const value = (key: TranslationKey, val: string | null) => <AuditValue key={key} label={t(key)} value={val || unknown} appearance={a} />;
  const eventCards = (rows: AuditEvent[], interactive = false) => rows.map((row, i) => <AuditEventCard key={row.id || `unavailable-${i}`} event={row}
    open={interactive && row.id && adminCan(capabilities, 'audit.view_details') ? () => { void controller.detail(row.id!, view.scope); } : undefined} appearance={a} />);
  return <AdminScene scene={`${view.mode}:${view.detailId || 'list'}`} appearance={a}>
    <AdminAction title={t(view.detailId ? 'audit.backList' : 'studio.back')} icon="arrow-back-outline" onPress={back} appearance={a} />
    <Text accessibilityRole="header" style={s.heading}>{t(view.mode === 'security' ? 'security.title' : view.detailId ? 'audit.detail' : 'audit.title')}</Text>
    {view.mode === 'audit' && !view.detailId && <Filters key={view.scope} view={view} controller={controller} limited={limited} appearance={a} />}
    {view.loading && <ActivityIndicator accessibilityLabel={t('admin.checking')} color={a.accent} />}
    {view.error && <Text accessibilityRole="alert" style={[s.body, { color: a.error }]}>{t(auditErrorKey(view.error))}</Text>}
    {limited && <Text accessibilityRole="alert" style={s.detail}>{t('admin.rateLimit', { seconds: Math.max(1, Math.ceil((view.retryAt - clock) / 1000)) })}</Text>}
    {view.mode === 'audit' && (view.detailId ? detail && <AdminPanel appearance={a}>
      {eventCards([detail])}
      <Text style={s.body}>{t(`audit.effect.${detail.effect}`)}</Text>
      {value('audit.eventId', detail.id)}{value('audit.exactTime', detail.occurred_at)}{value('audit.finished', detail.finished_at)}
      {value('audit.category', detail.category ? t(`audit.category.${detail.category}`) : null)}
      {value('audit.targetType', detail.target_type)}{value(accountAuditOperation(detail.action) && detail.target_type === 'moderation_case' ? 'audit.caseId' : 'audit.targetId', detail.target_id)}
      {value('audit.operationId', detail.operation_id)}{value('audit.requestId', detail.request_id)}
      {value('audit.reason', detail.reason_code ? t(`audit.reason.${detail.reason_code}`) : null)}
      {value('audit.writer', t(`audit.atomicity.${detail.atomicity}`))}
      {accountAuditOperation(detail.action) && <Text style={s.detail}>{t('audit.accountProjectionNote')}</Text>}
      <Text style={s.detail}>{t('audit.recordNote')}</Text>
    </AdminPanel> : <>
      {view.window && <Text style={s.detail}>{t('audit.window', { since: new Date(view.window.since).toLocaleString(), until: new Date(view.window.until).toLocaleString() })}</Text>}
      {eventCards(view.rows, true)}
      {!view.loading && !view.error && !view.rows.length && <Text style={s.body}>{t(view.cursor ? 'audit.emptySegment' : 'audit.empty')}</Text>}
      {view.cursor && <AdminAction title={t('audit.more')} disabled={limited || view.loading} onPress={() => { void controller.load(true, view.scope); }} appearance={a} />}
      {view.pageLimit && <Text style={s.detail}>{t('moderation.pageLimit')}</Text>}
      <Text style={s.detail}>{t('audit.bounded')}</Text>
    </>)}
    {view.mode === 'security' && <>
      {own && <AdminPanel appearance={a}>
        <Text accessibilityRole="header" style={s.heading}>{t('security.current')}</Text>
        {value('security.state', t('security.active'))}{value('security.role', t(`users.${own.role}`))}
        {value('security.started', own.started_at)}{value('security.expires', own.expires_at)}
        {value('security.checked', own.server_time)}{value('security.remaining', t('security.seconds', { seconds: own.remaining_seconds }))}
        <AdminAction title={t('security.capabilities')} icon={showRights ? 'chevron-up-outline' : 'chevron-down-outline'} onPress={() => setShowRights(!showRights)} appearance={a} />
        {showRights && own.capabilities.map(cap => <Text key={cap} selectable style={s.detail}>{cap}</Text>)}
        <Text style={s.heading}>{t('security.gates')}</Text>
        {(['control_center', 'audit_center', 'security_center'] as const).map(gate => <AuditValue key={gate} label={t(`security.gate.${gate}`)}
          value={t(own.gates[gate] ? 'admin.enabled' : 'admin.disabled')} appearance={a} />)}
        <Text style={s.detail}>{t('security.integrityNote')}</Text><Text style={s.detail}>{t('security.retentionNote')}</Text>
      </AdminPanel>}
      <AdminPanel appearance={a}><Text accessibilityRole="header" style={s.heading}>{t('security.events')}</Text>
        <Text style={s.detail}>{t('security.coverage')}</Text>
        {view.signalError && <Text accessibilityRole="alert" style={[s.body, { color: a.error }]}>{t(auditErrorKey(view.signalError))}</Text>}
        {view.signals && eventCards(view.signals.events)}
        {view.signals && !view.signals.events.length && <Text style={s.body}>{t('security.noEvents')}</Text>}
      </AdminPanel>
      {own?.can_end_session && adminCan(capabilities, 'security.manage_own_session') && <AdminAction title={t('security.end')} icon="log-out-outline" danger
        onPress={() => controller.prepareEnd(view.scope)} appearance={a} />}
    </>}
    <AdminAction title={t(view.mode === 'security' ? 'security.refresh' : 'admin.refresh')} icon="refresh-outline" disabled={limited} busy={view.loading}
      onPress={() => { void controller.refresh(); }} appearance={a} />
    {view.confirmEnd && <ModerationConfirm title={t('security.endTitle')} body={t('security.endBody')} label={t('security.endConfirm')}
      confirm={() => end(view.scope)} cancel={() => controller.cancelEnd(view.scope)} appearance={a} />}
  </AdminScene>;
}
