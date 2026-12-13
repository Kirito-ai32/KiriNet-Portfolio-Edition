import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNoticeStore } from '../../stores/noticeStore';
import { useTranslation } from '../../localization';
import { colors } from '../../constants/theme';
import { GlassSurface, PrimaryButton } from './primitives';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useInteractionBlocker } from '../../hooks/useInteractionBlocker';

export function NoticeHost() {
  const { t } = useTranslation();
  const { notice, close } = useNoticeStore();
  const reduced = useReducedMotion();
  useInteractionBlocker('modal', Boolean(notice));
  if (!notice) return null;
  return <Modal transparent animationType={reduced ? 'none' : 'fade'} statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
    <View style={styles.root} accessibilityViewIsModal onAccessibilityEscape={close}>
      <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel={t('ui.close')} />
      <GlassSurface style={styles.card}>
        <View style={styles.heading}><Ionicons name="information-circle-outline" size={22} color={colors.primary} /><Text style={styles.title}>{notice.title || t(notice.titleKey || 'ui.error')}</Text></View>
        <Text style={styles.message} accessibilityLiveRegion="polite">{notice.messageKey ? t(notice.messageKey) : notice.message}</Text>
        {notice.actions ? notice.actions.map((action, index) => <Pressable key={index} accessibilityRole="button" accessibilityLabel={action.text} onPress={() => { close(); action.onPress?.(); }} style={styles.cancel}><Text style={[styles.button, action.style === 'destructive' && { color: colors.error }]}>{action.text || t('ui.ok')}</Text></Pressable>) : <PrimaryButton onPress={() => { close(); notice.onConfirm?.(); }}><Text style={styles.button}>{t(notice.confirmKey || 'ui.ok')}</Text></PrimaryButton>}
        {notice.onConfirm && <Pressable accessibilityRole="button" accessibilityLabel={t('ui.cancel')} onPress={close} style={styles.cancel}><Text style={styles.cancelText}>{t('ui.cancel')}</Text></Pressable>}
      </GlassSurface>
    </View>
  </Modal>;
}
const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: colors.scrim },
  card: { width: '100%', maxWidth: 360, padding: 18, gap: 16, borderRadius: 20 }, heading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { color: colors.text, fontSize: 17, fontWeight: '600', flex: 1 }, message: { color: colors.textSecondary, fontSize: 14, lineHeight: 21 },
  button: { color: colors.text, fontSize: 14, fontWeight: '600' }, cancel: { minHeight: 48, alignItems: 'center', justifyContent: 'center' }, cancelText: { color: colors.textSecondary, fontSize: 14 },
});
