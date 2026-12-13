import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { adminAppearance, AdminAppearance } from '../../constants/theme';
import { useTranslation, TranslationKey } from '../../localization';
import type { AdminErrorCode } from '../../services/controlCenter';
import { createUsersManagement, UsersView, usersQueryValid } from '../../services/usersManagement';
import { GlassInput } from '../ui/primitives';
import { AdminAction, AdminDataRow, AdminPanel, adminStyles } from './AdminChrome';
import { AdminIdentity } from './AdminIdentity';

export function usersErrorKey(code: AdminErrorCode): TranslationKey {
  if (code === 'network_error') return 'admin.network';
  if (code === 'user_not_found') return 'users.missing';
  if (code === 'users_index_unavailable') return 'users.index';
  if (code === 'invalid_request') return 'users.hint';
  if (code === 'invalid_response') return 'admin.invalidResponse';
  return 'users.server';
}
export function UsersManagement({ controller, view, back, openRoles, appearance: a = adminAppearance }: {
  controller: ReturnType<typeof createUsersManagement>; view: UsersView; back: () => void; openRoles?: (subject: string) => void; appearance?: AdminAppearance;
}) {
  const { t, locale } = useTranslation(), s = adminStyles(a), [time, setTime] = useState(() => Date.now());
  useEffect(() => {
    if (!view.retryAt) return;
    const timer = setInterval(() => setTime(Date.now()), 1000); return () => clearInterval(timer);
  }, [view.retryAt]);
  const seconds = Math.max(0, Math.ceil((view.retryAt - Math.max(time, view.retryStartedAt)) / 1000));
  const date = (value: string | null) => value ? new Date(value).toLocaleString(locale === 'ru' ? 'ru-RU' : 'en-US') : t('users.unavailable');
  const row = view.detail;
  return <View testID="users-management" style={{ gap: a.sectionGap }}>
    <Text accessibilityRole="header" style={s.title}>{t(view.screen === 'details' ? 'users.details' : 'users.title')}</Text>
    <AdminAction title={t(view.screen === 'details' ? 'users.back' : 'admin.dashboard')} icon="arrow-back-outline" onPress={back} appearance={a} />
    {view.screen === 'directory' && <AdminPanel appearance={a}>
      <View style={{ flexDirection: 'row', gap: a.gap }}>
        {(['nickname', 'id'] as const).map(by => <View key={by} style={{ flex: 1 }}><AdminAction title={t(`users.${by}`)} primary={view.by === by}
          onPress={() => controller.search('', by)} appearance={a} /></View>)}
      </View>
      <GlassInput accessibilityLabel={t('users.search')} placeholder={t(view.by === 'id' ? 'users.id' : 'users.nickname')} value={view.query}
        onChangeText={value => controller.search(value)} maxLength={160} autoCapitalize="none" autoCorrect={false} autoComplete="off"
        returnKeyType="search" onSubmitEditing={() => { void controller.load(); }}
        style={{ minHeight: a.users.searchHeight, color: a.text, borderColor: a.border, borderRadius: a.radius, fontSize: a.body }} />
      <Text style={s.detail}>{t('users.hint')}</Text>
      <AdminAction title={t('users.search')} icon="search-outline" onPress={() => { void controller.load(); }}
        disabled={!usersQueryValid(view.query, view.by) || seconds > 0} busy={view.loading} appearance={a} />
    </AdminPanel>}
    {Boolean(view.error) && <AdminPanel appearance={a}><Text accessibilityRole="alert" style={[s.body, { color: a.error }]}>
      {t(seconds ? 'users.rate' : usersErrorKey(view.error!), { seconds })}</Text>
      <AdminAction title={t('admin.retry')} disabled={seconds > 0 || view.loading || view.loadingMore} onPress={() => { void controller.refresh(); }} appearance={a} />
    </AdminPanel>}
    {(view.loading || view.waiting) && <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', gap: a.gap, alignItems: 'center' }}>
      <ActivityIndicator color={a.accent} /><Text style={s.body}>{t(view.screen === 'details' ? 'admin.checking' : 'users.loading')}</Text>
    </View>}
    {view.screen === 'directory' ? <>
      {!view.loading && !view.waiting && !view.rows.length && !view.error && <AdminPanel appearance={a}><Text style={s.body}>{t(view.searched ? 'users.none' : 'users.start')}</Text></AdminPanel>}
      {view.rows.length > 0 && <AdminPanel appearance={a}>{view.rows.map(user => <Pressable key={user.id} accessibilityRole="button"
        accessibilityLabel={user.nickname || user.id} disabled={seconds > 0} onPress={() => { void controller.detail(user.id); }}
        style={({ pressed }) => [s.row, { minHeight: a.users.rowHeight, opacity: pressed ? .7 : 1 }]}>
        <AdminIdentity user={user} appearance={a} /><Ionicons name="chevron-forward-outline" size={a.icon} color={a.secondary} />
      </Pressable>)}</AdminPanel>}
      {view.cursor && <AdminAction title={t('users.more')} busy={view.loadingMore} disabled={seconds > 0 || view.loading} onPress={() => { void controller.load(true); }} appearance={a} />}
      {view.refine && <Text style={s.detail}>{t('users.refine')}</Text>}
      {seconds > 0 && !view.error && <Text accessibilityLiveRegion="polite" style={s.body}>{t('users.rate', { seconds })}</Text>}
    </> : row && <>
      <AdminPanel appearance={a}><AdminIdentity user={row} profile appearance={a} /></AdminPanel>
      <AdminPanel appearance={a}>
        <Text accessibilityRole="header" style={s.heading}>{t('users.identity')}</Text>
        <AdminDataRow label={t('users.id')} value={row.id} appearance={a} />
        <AdminDataRow label={t('users.nickname')} value={row.nickname || t('users.unavailable')} appearance={a} />
        <AdminDataRow label={t('users.created')} value={date(row.created_at)} appearance={a} />
      </AdminPanel>
      <AdminPanel appearance={a}>
        <Text accessibilityRole="header" style={s.heading}>{t('users.account')}</Text>
        <AdminDataRow label={t('users.presence')} value={t(row.presence_visibility === 'hidden' ? 'users.hidden' : row.is_online === null ? 'users.unavailable' : row.is_online ? 'users.online' : 'users.offline')} appearance={a} />
        <AdminDataRow label={t('users.lastSeen')} value={row.presence_visibility === 'hidden' ? t('users.hidden') : date(row.last_seen)} appearance={a} />
        <AdminDataRow label={t('users.status')} value={row.profile_visibility === 'hidden' ? t('users.hidden') : row.status || t('users.unavailable')} appearance={a} />
        <AdminDataRow label={t('users.about')} value={row.profile_visibility === 'hidden' ? t('users.hidden') : row.about || t('users.unavailable')} appearance={a} />
      </AdminPanel>
      <AdminPanel appearance={a}>
        <Text accessibilityRole="header" style={s.heading}>{t('users.security')}</Text>
        <Text style={s.body}>{t(row.administrative_role ? 'users.roleEligible' : 'users.noAdminRole')}</Text>
        <Text style={s.detail}>{t('users.noState')}</Text><Text style={s.detail}>{t('users.readOnly')}</Text>
        {openRoles && <AdminAction title={t('roles.title')} icon="shield-outline" onPress={() => openRoles(row.id)} appearance={a} />}
      </AdminPanel>
    </>}
    {view.screen === 'details' && <AdminAction title={t('admin.refresh')} icon="refresh-outline" disabled={seconds > 0} busy={view.loading} onPress={() => { void controller.refresh(); }} appearance={a} />}
  </View>;
}
