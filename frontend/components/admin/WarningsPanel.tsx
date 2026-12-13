import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useFocusEffect } from 'expo-router';
import { Modal, Text, ScrollView } from 'react-native';
import { adminAppearance as a, AdminAppearance } from '../../constants/theme';
import { useTranslation } from '../../localization';
import { useUserStore } from '../../stores/userStore';
import { warningCenter } from '../../stores/moderationStore';
import { sanctionInboxFetch, warningInboxFetch } from '../../services/api';
import { parseOwnWarning, parseOwnSanctions } from '../../services/warningsContract';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useInteractionBlocker } from '../../hooks/useInteractionBlocker';
import type { OwnWarning, OwnRestriction } from '../../services/warningsContract';
import { AdminAction, AdminPanel, adminStyles } from './AdminChrome';
import { SanctionRecord } from './SanctionRecord';
import { SanctionsPanel } from './SanctionsPanel';
export function WarningsPanel({ caseId, caseVersion, disabled = false, appearance = a }: { caseId: string; caseVersion: number; disabled?: boolean; appearance?: AdminAppearance }) {
  const view = useSyncExternalStore(warningCenter.subscribe, warningCenter.getState, warningCenter.getState), [clock, setClock] = useState(() => Date.now());
  useEffect(() => { warningCenter.open(caseId); return () => warningCenter.close(); }, [caseId, caseVersion]);
  useEffect(() => { if (!view.retryAt) return; const timer = setInterval(() => setClock(Date.now()), 1000); return () => clearInterval(timer); }, [view.retryAt]);
  if (!warningCenter.access() || view.caseId !== caseId) return null;
  return <SanctionsPanel controller={warningCenter} view={view} disabled={disabled} clock={clock} appearance={appearance} />;
}

export function WarningsEntry() {
  const userId = useUserStore(s => s.user?.id), revision = useUserStore(s => s.sessionRevision), scope = `${userId}:${revision}`, { t } = useTranslation(), s = adminStyles(a);
  const [data, setData] = useState<{ scope: string; rows: (OwnWarning | OwnRestriction)[]; available: boolean; loading: boolean; error: boolean; checked?: string; expires?: string | null }>({ scope: '', rows: [], available: false, loading: false, error: false });
  const [openScope, setOpenScope] = useState<string | null>(null), request = useRef(0), controller = useRef<AbortController | null>(null);
  const insets = useSafeAreaInsets();
  useInteractionBlocker('modal', data.scope === scope && openScope === scope);
  const load = useCallback(async () => {
    const current = useUserStore.getState(), ticket = ++request.current, abort = new AbortController(); controller.current?.abort(); controller.current = abort;
    if (!current.user || !current.tokens?.access_token || current.user.id !== userId || current.sessionRevision !== revision) return;
    const valid = () => !abort.signal.aborted && ticket === request.current && useUserStore.getState().user?.id === userId && useUserStore.getState().sessionRevision === revision;
    setData(previous => ({ ...(previous.scope === scope ? previous : { scope, rows: [], available: true }), loading: true, error: false }));
    try {
      const response = await sanctionInboxFetch(current.tokens.access_token, abort.signal);
      if (response.status === 404) {
        // Older warning-only server: retain that real contract, never invent a restriction status.
        const legacy = await warningInboxFetch(current.tokens.access_token, abort.signal);
        if (legacy.status === 404) { if (valid()) setData({ scope, rows: [], available: false, loading: false, error: false }); return; }
        if (!legacy.ok) throw Error('Own sanctions unavailable');
        const rows = await legacy.json(); if (!Array.isArray(rows) || rows.length > 20) throw Error('Invalid own warnings');
        const parsed = rows.map(parseOwnWarning);
        if (valid()) setData({ scope, rows: parsed, available: true, loading: false, error: false }); return;
      }
      if (!response.ok) throw Error('Own sanctions unavailable');
      const parsed = parseOwnSanctions(await response.json());
      if (valid()) setData({ scope, rows: parsed.sanctions, available: true, loading: false, error: false, checked: parsed.server_time, expires: parsed.active_restriction_expires_at });
    } catch { if (valid()) setData(previous => ({ ...previous, loading: false, error: true })); }
  }, [userId, revision, scope]);
  useFocusEffect(useCallback(() => {
    void load(); return () => { request.current++; controller.current?.abort(); setOpenScope(null); };
  }, [load]));
  if (data.scope !== scope || !data.available) return null;
  return <>
    <AdminAction title={t('restrictions.own')} icon="alert-circle-outline" onPress={() => setOpenScope(scope)} />
    {openScope === scope && <Modal transparent animationType="none" onRequestClose={() => setOpenScope(null)}><ScrollView accessibilityViewIsModal contentContainerStyle={{ flexGrow: 1, backgroundColor: a.background, padding: a.inset, paddingTop: insets.top + a.inset, paddingBottom: insets.bottom + a.inset, justifyContent: 'center' }}>
      <AdminPanel><Text accessibilityRole="header" style={s.heading}>{t('restrictions.title')}</Text><Text style={s.body}>{t('restrictions.scope')}</Text>
        {data.expires && <Text accessibilityRole="alert" style={[s.body, { color: a.warning }]}>{t('restrictions.expires')}: {new Date(data.expires).toLocaleString()}</Text>}
        {data.checked && <Text style={s.detail}>{t('restrictions.checked')}: {data.checked}</Text>}
        {data.rows.map(row => <SanctionRecord key={row.id} row={row} />)}
        {!data.rows.length && !data.loading && !data.error && <Text style={s.body}>{t('restrictions.empty')}</Text>}
        {data.error && <Text accessibilityRole="alert" style={[s.body, { color: a.error }]}>{t('restrictions.loadFailed')}</Text>}
        <Text style={s.detail}>{t('restrictions.history')}</Text>
        <AdminAction title={t('admin.refresh')} busy={data.loading} onPress={() => { void load(); }} />
        <AdminAction title={t('report.done')} onPress={() => setOpenScope(null)} />
      </AdminPanel>
    </ScrollView></Modal>}
  </>;
}
