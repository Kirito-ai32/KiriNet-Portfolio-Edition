import React, { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { adminAppearance, AdminAppearance } from '../../constants/theme';
import { useTranslation } from '../../localization';
import { createRolesManagement, RolesState } from '../../services/rolesManagement';
import type { ManagedRole } from '../../services/rolesContract';
import { GlassInput } from '../ui/primitives';
import { AdminAction, AdminDataRow, AdminPanel, AdminHistoryFooter, adminStyles } from './AdminChrome';
import { AdminSettingField } from './AdminSettingField';
import { ModerationConfirm } from './ModerationChrome';

export function RolesManagement({ controller, view, back, appearance: a = adminAppearance }: {
  controller: ReturnType<typeof createRolesManagement>; view: RolesState; back: () => void; appearance?: AdminAppearance;
}) {
  const { t, locale } = useTranslation(), s = adminStyles(a), [subject, setSubject] = useState(''), [matrixRole, setMatrixRole] = useState<ManagedRole | null>(null);
  const dirty = controller.needsConfirmation(), locked = view.busy || view.loading || Boolean(view.pending) || view.conflict;
  const pending = view.pending, visibility = view.visibility;
  const roleTitle = (role: ManagedRole) => t(`roles.name.${role}`);
  return <View style={{ gap: a.sectionGap }}>
    <AdminAction title={t('config.back')} onPress={back} icon="arrow-back-outline" appearance={a} />
    <AdminPanel appearance={a}>
      <Text accessibilityRole="header" style={s.title}>{t('roles.title')}</Text><Text style={s.detail}>{t('roles.description')}</Text>
      <GlassInput accessibilityLabel={t('roles.subject')} placeholder={t('roles.subject')} value={subject} onChangeText={setSubject}
        editable={!locked && !dirty} autoCapitalize="none" autoCorrect={false} maxLength={128} />
      <AdminAction title={t('roles.open')} disabled={locked || dirty || !/^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,127}$/.test(subject)}
        onPress={() => { void controller.load(subject); }} appearance={a} />
      {view.loading && <ActivityIndicator accessibilityLabel={t('config.loading')} color={a.accent} />}
      {view.error && <Text accessibilityRole="alert" style={[s.body, { color: a.error }]}>{t(view.conflict ? 'config.conflict' : view.unknown ? 'config.unknown' : 'config.error')}</Text>}
      {view.receipt && <Text accessibilityRole="alert" style={[s.body, { color: a.success }]}>{t('roles.saved')}</Text>}
      {view.conflict && <AdminAction title={t('config.reloadDiscard')} onPress={() => { void controller.load(view.target?.id, true); }} appearance={a} />}
      {!dirty && <AdminAction title={t('admin.refresh')} disabled={locked} onPress={() => { void controller.load(); }} appearance={a} />}
    </AdminPanel>
    {view.target && <AdminPanel appearance={a}>
      <AdminDataRow label={t('users.id')} value={view.target.id} appearance={a} />
      <AdminDataRow label={t('roles.current')} value={roleTitle(view.target.role)} appearance={a} />
      <AdminDataRow label={t('roles.version')} value={String(view.target.version)} appearance={a} />
      <Text style={s.detail}>{t(view.target.owner_protected ? 'roles.ownerProtected' : controller.canManage() ? 'roles.revocation' : 'roles.readonly')}</Text>
      {controller.canManage() && !view.target.owner_protected && <>
        {(['admin','moderator','user'] as const).map(role => <AdminAction key={role} title={roleTitle(role)}
          icon={view.desired === role ? 'radio-button-on' : 'radio-button-off'} disabled={locked || view.visibilityDraft !== null}
          onPress={() => controller.select(role)} appearance={a} />)}
        <AdminAction title={t('config.preview')} disabled={!view.desired || locked} primary onPress={() => controller.prepare()} appearance={a} />
      </>}
      <AdminAction title={t('roles.history')} disabled={locked || dirty} onPress={() => { void controller.history(); }} appearance={a} />
    </AdminPanel>}
    {visibility && <AdminPanel appearance={a}>
      <Text accessibilityRole="header" style={s.heading}>{t('visibility.title')}</Text><Text style={s.detail}>{t('visibility.description')}</Text>
      <AdminSettingField label={t('visibility.hidden')} detail={t('visibility.separate')} status={t(view.visibilityDraft !== null ? 'config.pending' : 'config.state.applied')}
        value={view.visibilityDraft ?? visibility.hidden} editable={!visibility.owner_protected} disabled={locked || Boolean(view.desired)}
        pending={view.visibilityDraft !== null} onChange={hidden => controller.editVisibility(hidden)} appearance={a} />
      <AdminDataRow label={t('visibility.personal')} value={t(visibility.personal_discoverable ? 'config.on' : 'config.off')} appearance={a} />
      <AdminDataRow label={t('visibility.effective')} value={t(visibility.effective_discoverable ? 'config.on' : 'config.off')} appearance={a} />
      {view.visibilityDraft !== null && <><GlassInput accessibilityLabel={t('visibility.reason')} placeholder={t('visibility.reason')}
        value={view.visibilityReason} onChangeText={text => controller.editVisibility(view.visibilityDraft!, text)} multiline maxLength={500} editable={!locked}
        style={{ minHeight: a.roles.reasonHeight }} />
        <AdminAction title={t('config.preview')} disabled={locked || view.visibilityReason.trim().length < 3} primary onPress={() => controller.prepareVisibility()} appearance={a} /></>}
    </AdminPanel>}
    {view.unknown && <AdminPanel appearance={a}><Text accessibilityRole="alert" style={s.body}>{t('config.unknown')}</Text>
      <AdminAction title={t('config.reconcile')} busy={view.busy} onPress={() => { void controller.send(true); }} appearance={a} />
      <AdminAction title={t('config.retrySame')} disabled={view.busy} onPress={() => { void controller.send(); }} appearance={a} /></AdminPanel>}
    {view.history?.items.map(row => <AdminPanel key={row.operation_id} appearance={a}>
      <Text style={s.heading}>{roleTitle(row.before_role)} → {roleTitle(row.after_role)}</Text>
      <Text style={s.detail}>{new Date(row.changed_at).toLocaleString(locale)} / {t('roles.version')}: {row.after_version}</Text>
      {controller.canManage() && <AdminAction title={t('roles.restore')} disabled={locked || dirty || row.before_role === view.target?.role}
        onPress={() => controller.prepare(row.operation_id)} appearance={a} />}
    </AdminPanel>)}
    {view.history && <AdminHistoryFooter countLabel={t('admin.historyLoaded', { count: view.history.items.length })} moreLabel={t('admin.historyMore')}
      hasMore={view.history.next_before !== null} busy={view.loading} disabled={locked || dirty} onMore={() => { void controller.history(true); }} appearance={a} />}
    {view.visibilityHistory?.items.map(row => <AdminPanel key={row.operation_id} appearance={a}>
      <Text style={s.heading}>{t('visibility.title')}: {t(row.hidden ? 'visibility.hidden' : 'visibility.restored')}</Text>
      <Text style={s.body}>{row.reason}</Text><Text style={s.detail}>{new Date(row.changed_at).toLocaleString(locale)}</Text>
      <AdminAction title={t('roles.restore')} disabled={locked || dirty || row.before_hidden === visibility?.hidden}
        onPress={() => controller.editVisibility(row.before_hidden, t('visibility.restoreReason'))} appearance={a} />
    </AdminPanel>)}
    {view.visibilityHistory && <AdminHistoryFooter countLabel={t('admin.historyLoaded', { count: view.visibilityHistory.items.length })} moreLabel={t('admin.historyMore')}
      hasMore={view.visibilityHistory.next_before !== null} busy={view.loading} disabled={locked || dirty} onMore={() => { void controller.visibilityHistory(); }} appearance={a} />}
    {view.history && !view.history.items.length && (!view.visibilityHistory || !view.visibilityHistory.items.length) && <Text style={s.detail}>{t('roles.emptyHistory')}</Text>}
    {view.matrix && <AdminPanel appearance={a}><Text style={s.heading}>{t('roles.matrix')}</Text><Text style={s.detail}>{t('roles.matrixNote')}</Text>
      {view.matrix.roles.map(role => <View key={role.role} style={{ gap: a.gap }}>
        <AdminAction title={`${roleTitle(role.role)} (${role.capabilities.length})`} onPress={() => setMatrixRole(matrixRole === role.role ? null : role.role)} appearance={a} />
        {matrixRole === role.role && (role.capabilities.length ? role.capabilities.map(cap => <Text key={cap} style={[s.detail, { paddingHorizontal: a.roles.permissionInset }]}>{cap}</Text>) : <Text style={s.detail}>{t('roles.none')}</Text>)}
      </View>)}
    </AdminPanel>}
    {view.confirm && pending && <ModerationConfirm title={t('roles.confirm')} body={t(pending.kind === 'visibility' ? 'visibility.description' : 'roles.revocation')}
      label={t('config.apply')} cancel={() => controller.cancel()} confirm={() => { void controller.send(); }}>
      <AdminDataRow label={t('users.id')} value={view.target?.id || ''} appearance={a} />
      <Text style={s.body}>{pending.kind === 'visibility' ? `${t('visibility.hidden')}: ${t(pending.body.hidden ? 'config.on' : 'config.off')}\n${pending.body.reason}` :
        `${view.target ? roleTitle(view.target.role) : ''} → ${pending.kind === 'assign' ? roleTitle(pending.body.role) : t('roles.restore')}`}</Text>
    </ModerationConfirm>}
    {view.discard && <ModerationConfirm title={t('config.leaveTitle')} body={t('config.leaveBody')} label={t('config.discard')}
      cancel={() => controller.cancelDiscard()} confirm={() => { controller.close(); back(); }} />}
  </View>;
}
