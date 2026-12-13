import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from '../../localization';
import { adminAppearance as a } from '../../constants/theme';
import { AdminAction, AdminPanel, adminStyles } from '../admin/AdminChrome';
import { GlassInput } from '../ui/primitives';
import { useInteractionBlocker } from '../../hooks/useInteractionBlocker';
import { useUserStore } from '../../stores/userStore';
import { userReports, useUserReports } from '../../stores/userReportsStore';
import { reportCategories } from '../../services/userReports';
import type { ReportTarget } from '../../services/userReports';
import { UPDATES_NAME } from '../../services/officialUpdates';

export function useReportAvailability() {
  const state = useUserReports(), userId = useUserStore(s => s.user?.id), revision = useUserStore(s => s.sessionRevision);
  useEffect(() => { if (userId) void userReports.probe(); }, [userId, revision]);
  return { available: state.available, userId, revision };
}
export function ReportEntry({ target, onOpen }: { target: ReportTarget; onOpen?: () => void }) {
  const { t } = useTranslation(), { available, userId, revision } = useReportAvailability();
  if (!available || !userId || target.kind === 'user' && target.id === userId) return null;
  return <AdminAction title={t('report.title')} icon="flag-outline" danger onPress={() => { userReports.open(target, userId, revision); onOpen?.(); }} />;
}
export function ReportHost() {
  const view = useUserReports(), { t } = useTranslation(), s = adminStyles(a), insets = useSafeAreaInsets(), [clock, setClock] = useState(() => Date.now());
  useInteractionBlocker('modal', Boolean(view.target));
  useEffect(() => { if (!view.retryAt) return; const timer = setInterval(() => setClock(Date.now()), 1000); return () => clearInterval(timer); }, [view.retryAt]);
  if (!view.target) return null;
  const readonly = view.pending || view.busy || view.accepted, limited = view.retryAt > clock, scope = view.scope;
  return <Modal transparent animationType="none" onRequestClose={() => userReports.close(scope)}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, backgroundColor: a.background }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: a.inset, paddingTop: insets.top + a.inset, paddingBottom: insets.bottom + a.inset }}>
        <View accessibilityViewIsModal style={{ width: '100%', maxWidth: a.reports.dialogWidth, alignSelf: 'center' }}><AdminPanel>
          <Text accessibilityRole="header" style={s.heading}>{t('report.title')}</Text>
          {view.confirmClose ? <>
            <Text style={s.body}>{t(view.pending || view.busy ? 'report.closePending' : 'report.closeDraft')}</Text>
            <AdminAction title={t('report.discard')} danger onPress={() => userReports.close(scope, true)} />
            <AdminAction title={t('studio.cancel')} onPress={() => userReports.cancelClose(scope)} />
          </> : view.accepted ? <>
            <Text accessibilityRole="alert" style={s.body}>{t('report.accepted')}</Text><AdminAction title={t('report.done')} primary onPress={() => userReports.close(scope, true)} />
          </> : <>
            <Text style={s.detail}>{t(`report.kind.${view.target.kind}`)}: {view.target.label}</Text>
            <Text style={s.body}>{t('report.privacy')}</Text>
            <Text style={s.heading}>{t('report.category')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: a.gap }}>{reportCategories.map(category => <AdminAction key={category} title={t(`report.category.${category}`)}
              disabled={readonly} primary={category === view.category} onPress={() => userReports.edit(scope, category, view.reason)} />)}</View>
            <GlassInput accessibilityLabel={t('report.reason')} placeholder={t('report.reason')} value={view.reason} multiline editable={!readonly}
              onChangeText={reason => userReports.edit(scope, view.category, reason)} maxLength={1000} style={{ minHeight: a.reports.reasonHeight, maxHeight: a.reports.reasonMaxHeight, textAlignVertical: 'top' }} />
            <Text style={s.detail}>{Array.from(view.reason).length}/1000 · {t('report.minimum')}</Text>
            {view.error && <Text accessibilityRole="alert" style={[s.body, { color: a.error }]}>{t(`report.error.${view.error}`)}</Text>}
            {limited && <Text accessibilityRole="alert" style={s.detail}>{t('admin.rateLimit', { seconds: Math.max(1, Math.ceil((view.retryAt - clock) / 1000)) })}</Text>}
            {view.pending ? <AdminAction title={t('report.retry')} busy={view.busy} disabled={limited} primary onPress={() => { void userReports.retry(scope); }} /> :
              <AdminAction title={t('report.send')} busy={view.busy} disabled={Array.from(view.reason.trim()).length < 3 || limited} primary onPress={() => userReports.submit(scope)} />}
            <AdminAction title={t('studio.cancel')} onPress={() => userReports.close(scope)} />
          </>}
        </AdminPanel></View>
      </ScrollView>
    </KeyboardAvoidingView>
  </Modal>;
}

export function UpdatesInfo({ close }: { close: () => void }) {
  const { t } = useTranslation(), s = adminStyles(a);
  useInteractionBlocker('modal');
  return <Modal transparent animationType="none" onRequestClose={close}><View accessibilityViewIsModal style={{ flex: 1, backgroundColor: a.background, justifyContent: 'center', padding: a.inset }}>
    <AdminPanel><Text accessibilityRole="header" style={s.heading}>{UPDATES_NAME}</Text><Text style={s.body}>{t('report.channelInfo')}</Text>
      <ReportEntry target={{ kind: 'channel', id: 'kirinet-updates', label: 'KiriNet Updates' }} onOpen={close} />
      <AdminAction title={t('ui.close')} onPress={close} />
    </AdminPanel>
  </View></Modal>;
}
