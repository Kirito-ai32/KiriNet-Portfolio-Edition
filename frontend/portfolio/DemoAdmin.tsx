import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AdminAction, AdminDataRow, AdminPanel, adminStyles } from '../components/admin/AdminChrome';
import { adminAppearance, AdminAppearance } from '../constants/theme';
import { useTranslation } from '../localization';
import { worldSnapshot } from './provider';
import { localEvents } from './events';
import type { AdminView } from '../services/controlCenterSession';
export function DemoAdminConfirmation({ view, submit, appearance = adminAppearance }: { view: AdminView; submit: (value: string) => void; appearance?: AdminAppearance }) {
  const { locale } = useTranslation(), ru = locale === 'ru', s = adminStyles(appearance);
  return <AdminPanel appearance={appearance}><Ionicons name="shield-checkmark-outline" color={appearance.accent} size={appearance.emblem} />
    <Text style={s.title}>{ru ? 'Control Center · Демо' : 'Control Center · Demo'}</Text>
    <Text style={s.body}>{ru ? 'Это локальная демонстрация на вымышленных данных. Настоящие пароли и production-доступ не используются.' : 'A local demonstration with fictional data. No real password or production access is used.'}</Text>
    <AdminAction title={ru ? 'Открыть демо-панель' : 'Open demo workspace'} primary busy={view.busy} onPress={() => submit('portfolio-confirmation')} appearance={appearance} />
  </AdminPanel>;
}
export function DemoAdminDashboard({ appearance = adminAppearance }: { view: AdminView; appearance?: AdminAppearance }) {
  const { locale } = useTranslation(), ru = locale === 'ru', s = adminStyles(appearance);
  const [counts, setCounts] = useState({ users: 0, messages: 0, cases: 0 });
  useEffect(() => { let active = true; const update = () => { void worldSnapshot().then(w => { if (active) setCounts({ users: w.users.length, messages: w.messages.filter(m => !m.deleted_at).length, cases: w.cases.filter(c => c.status === 'open').length }); }); }; update(); const stop = localEvents.subscribe(update); return () => { active = false; stop(); }; }, []);
  return <View style={{ gap: appearance.sectionGap }}><AdminPanel appearance={appearance}>
    <Text style={s.title}>{ru ? 'Локальный workspace' : 'Local workspace'}</Text><Text style={s.body}>{ru ? 'Проверьте публикации, найдите вымышленного пользователя или рассмотрите демонстрационную жалобу.' : 'Manage publications, find a fictional user or review the synthetic moderation case.'}</Text>
    <Text style={s.detail}>{ru ? 'Все действия затрагивают только IndexedDB этого браузера.' : 'Every action affects only this browser’s IndexedDB.'}</Text></AdminPanel>
    <AdminPanel appearance={appearance}><AdminDataRow label={ru ? 'Демо-пользователи' : 'Demo users'} value={String(counts.users)} appearance={appearance} /><AdminDataRow label={ru ? 'Локальные сообщения' : 'Local messages'} value={String(counts.messages)} appearance={appearance} /><AdminDataRow label={ru ? 'Открытые обращения' : 'Open cases'} value={String(counts.cases)} appearance={appearance} />
    <AdminDataRow label={ru ? 'Хранилище' : 'Storage'} value="IndexedDB" appearance={appearance} /><AdminDataRow label={ru ? 'События' : 'Events'} value="Local Event Bus" appearance={appearance} /></AdminPanel>
  </View>;
}
