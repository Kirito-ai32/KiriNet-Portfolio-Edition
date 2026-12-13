import React, { useEffect, useState } from 'react';
import { Animated, KeyboardAvoidingView, Modal, Platform, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { adminAppearance, AdminAppearance } from '../../constants/theme';
import { useTranslation } from '../../localization';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { adminEntrance } from '../../services/adminMotion';
import type { CaseStatus } from '../../services/moderationContract';
import { AdminAction, AdminPanel, adminStyles } from './AdminChrome';

export function CaseStatusBadge({ status, appearance: a = adminAppearance }: { status: CaseStatus; appearance?: AdminAppearance }) {
  const { t } = useTranslation(), s = adminStyles(a);
  const color = { open: a.warning, in_review: a.accent, resolved: a.success, dismissed: a.secondary }[status];
  return <View style={{ borderRadius: a.moderation.badgeRadius, borderWidth: 1, borderColor: color, paddingHorizontal: a.moderation.badgeInset, alignSelf: 'flex-start' }}>
    <Text style={[s.detail, { color }]}>{t(`moderation.status.${status}`)}</Text>
  </View>;
}
export function AdminScene({ children, scene, appearance: a = adminAppearance }: React.PropsWithChildren<{ scene: string; appearance?: AdminAppearance }>) {
  const reduced = useReducedMotion(), [opacity] = useState(() => new Animated.Value(1));
  useEffect(() => adminEntrance(opacity, reduced, () => Animated.timing(opacity, { toValue: 1, duration: a.enterDuration,
    useNativeDriver: Platform.OS !== 'web' })), [opacity, reduced, scene, a.enterDuration]);
  return <Animated.View testID="moderation-scene" style={{ opacity, gap: a.sectionGap }}>{children}</Animated.View>;
}
export function ModerationConfirm({ title, body, confirm, cancel, label, danger = false, appearance: a = adminAppearance, children }: {
  title: string; body: string; confirm: () => void; cancel: () => void; label: string; danger?: boolean; appearance?: AdminAppearance; children?: React.ReactNode;
}) {
  const { t } = useTranslation(), s = adminStyles(a), insets = useSafeAreaInsets();
  return <Modal transparent animationType="none" onRequestClose={cancel}><KeyboardAvoidingView accessibilityViewIsModal
    behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, backgroundColor: a.background }}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: a.inset, paddingTop: insets.top + a.inset, paddingBottom: insets.bottom + a.inset }}>
    <View style={{ width: '100%', maxWidth: a.moderation.dialogWidth, alignSelf: 'center' }}><AdminPanel appearance={a}>
      <Text accessibilityRole="header" style={s.heading}>{title}</Text><Text style={s.body}>{body}</Text>
      {children}
      <AdminAction title={label} icon={danger ? 'warning-outline' : 'checkmark-circle-outline'} primary danger={danger} onPress={confirm} appearance={a} />
      <AdminAction title={t('studio.cancel')} onPress={cancel} appearance={a} />
    </AdminPanel></View>
  </ScrollView></KeyboardAvoidingView></Modal>;
}
