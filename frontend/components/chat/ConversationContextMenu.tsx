import { ConceptPanel, conceptStyles } from '../ui/ConceptPanel';
import { ContextMenuBackdrop } from './ContextMenuBackdrop';
import { contextMenuLayout } from './contextMenuLayout';

import React, { useEffect, useRef, useState } from 'react';
import { useInteractionBlocker } from '../../hooks/useInteractionBlocker';
import { Animated, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing } from '../../constants/theme';
import { MessageAnchor } from '../../services/chatUx';
import { t, useTranslation } from '../../localization';

export type DeleteScope = 'me' | 'all';
type Props = { anchor: MessageAnchor; preview: React.ReactNode; direct: boolean; onDismiss: () => void; onDelete: (scope: DeleteScope) => void; avatar?: string; global?: boolean; blurTarget?: React.RefObject<View | null>; pinned?: boolean; muted?: boolean; archived?: boolean; markedUnread?: boolean; onControl?: (changes: Record<string, boolean>) => void };

export function ConversationContextMenu({ anchor, preview, direct, onDismiss, onDelete, avatar, global, blurTarget, pinned, muted, archived, markedUnread, onControl }: Props) {
  useInteractionBlocker('menu');
  useTranslation();
  const viewport = useWindowDimensions(), insets = useSafeAreaInsets();
  const [progress] = useState(() => new Animated.Value(0));
  const closing = useRef(false);
  const [scope, setScope] = useState<DeleteScope | null>(null);
  const [measured, setMeasured] = useState(0);
  const [failedAvatar, setFailedAvatar] = useState('');
  const layout = contextMenuLayout({ ...anchor, height: Math.max(72, anchor.height) }, { ...viewport, topInset: insets.top, bottomInset: insets.bottom }, measured || (scope ? 280 : direct ? 302 : 253));
  useEffect(() => { Animated.timing(progress, { toValue: 1, duration: 140, useNativeDriver: Platform.OS !== 'web' }).start(); return () => progress.stopAnimation(); }, [progress]);
  const dismiss = (after?: () => void) => {
    if (closing.current) return;
    closing.current = true;
    Animated.timing(progress, { toValue: 0, duration: 110, useNativeDriver: Platform.OS !== 'web' }).start(({ finished }) => { if (finished) { onDismiss(); after?.(); } });
  };
  const choose = (value: DeleteScope) => { if (closing.current) return; setScope(value); setMeasured(0); };
  const label = (value: DeleteScope) => t(value === 'me' ? 'ui.deleteForMe' : 'ui.deleteForEveryone');
  return <Modal transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={() => dismiss()}>
    <View style={styles.overlay} accessibilityViewIsModal onAccessibilityEscape={() => dismiss()}>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: progress }]}><ContextMenuBackdrop target={blurTarget} /><Pressable style={styles.backdrop} onPress={() => dismiss()} accessibilityRole="button" accessibilityLabel={t('ui.closeChatMenu')} /></Animated.View>
      <Animated.View style={[styles.preview, { left: layout.left, top: layout.previewTop, width: layout.width, height: Math.max(72, layout.previewHeight), opacity: progress }]}>
        <ConceptPanel emphasis="menu" style={styles.previewPanel}>
          <View style={styles.avatar}>{avatar && avatar !== failedAvatar ? <Image source={{ uri: avatar }} style={styles.avatarImage} onError={() => setFailedAvatar(avatar)} /> : <Ionicons name={global ? 'globe-outline' : 'person-outline'} size={25} color={colors.secondary} />}</View>
          <ScrollView bounces={false} showsVerticalScrollIndicator={false} style={styles.previewText}>{preview}</ScrollView>
        </ConceptPanel>
      </Animated.View>
      <Animated.View style={[styles.menu, { left: layout.left, top: layout.previewTop + Math.max(72, layout.previewHeight) + 8, width: layout.width, maxHeight: layout.height, opacity: progress, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }] }]}>
        <ConceptPanel emphasis="menu"><ScrollView bounces={false} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ maxHeight: layout.height }}><View onLayout={event => setMeasured(event.nativeEvent.layout.height)}>
          {scope ? <>
            <View style={styles.explanation}><Text style={styles.title}>{t(scope === 'me' ? 'ui.deleteThisChatForMe' : 'ui.deleteThisChatForEveryone')}</Text>
              <Text style={styles.description}>{t(scope === 'me' ? 'ui.onlyYourHistoryWillBeClearedNewMessagesMayShowThisChatAgainButWillNotRestoreOldHistory' : 'ui.thisChatAndItsHistoryWillBecomeUnavailableToBothParticipantsThisCannotBeUndoneANewChatSt')}</Text></View>
            <Pressable accessibilityRole="button" accessibilityLabel={label(scope)} style={styles.action} onPress={() => dismiss(() => onDelete(scope))}><Ionicons name="trash-outline" size={22} color={styles.destructive.color} /><Text style={[styles.label, styles.destructive]}>{label(scope)}</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={t('ui.back')} style={styles.action} onPress={() => { setScope(null); setMeasured(0); }}><Ionicons name="arrow-back-outline" size={22} color={colors.secondary} /><Text style={styles.label}>{t('ui.back')}</Text></Pressable>
          </> : <>
            {(['pinChat', 'markUnread', 'hideChat', 'mute'] as const).map(key => <React.Fragment key={key}>
              <Pressable accessibilityRole="button" accessibilityLabel={t(key === 'pinChat' && pinned ? 'functional.unpin' : key === 'mute' ? muted ? 'functional.unmute' : 'refine.mute' : key === 'hideChat' && archived ? 'functional.unarchive' : key === 'markUnread' && markedUnread ? 'hotfix.markRead' : `consistency.${key}`)} style={({ pressed }) => [styles.action, pressed && styles.pressed]} onPress={() => dismiss(() => onControl?.(key === 'pinChat' ? { pinned: !pinned } : key === 'mute' ? { muted: !muted } : key === 'markUnread' ? { marked_unread: !markedUnread } : { archived: !archived }))}>
                <Ionicons name={key === 'pinChat' ? pinned ? 'pin' : 'pin-outline' : key === 'markUnread' ? markedUnread ? 'mail-open-outline' : 'mail-unread-outline' : key === 'hideChat' ? archived ? 'eye-outline' : 'eye-off-outline' : muted ? 'notifications-outline' : 'notifications-off-outline'} size={22} color={colors.secondary} /><Text style={styles.label}>{t(key === 'pinChat' && pinned ? 'functional.unpin' : key === 'mute' ? muted ? 'functional.unmute' : 'refine.mute' : key === 'hideChat' && archived ? 'functional.unarchive' : key === 'markUnread' && markedUnread ? 'hotfix.markRead' : `consistency.${key}`)}</Text>
              </Pressable><View style={conceptStyles.separator} />
            </React.Fragment>)}
            <Pressable accessibilityRole="button" accessibilityLabel={label('me')} style={({ pressed }) => [styles.action, pressed && styles.pressed]} onPress={() => choose('me')}><Ionicons name="trash-outline" size={22} color={styles.destructive.color} /><Text style={[styles.label, styles.destructive]}>{label('me')}</Text></Pressable>
            {direct && <><View style={conceptStyles.separator} /><Pressable accessibilityRole="button" accessibilityLabel={label('all')} style={({ pressed }) => [styles.action, pressed && styles.pressed]} onPress={() => choose('all')}><Ionicons name="trash-outline" size={22} color={styles.destructive.color} /><Text style={[styles.label, styles.destructive]}>{label('all')}</Text></Pressable></>}
          </>}
        </View></ScrollView></ConceptPanel>
      </Animated.View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  overlay: { flex: 1 }, backdrop: { flex: 1 },
  preview: { position: 'absolute' }, previewPanel: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, borderRadius: 20 },
  previewText: { flex: 1 }, avatar: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.accent, backgroundColor: colors.surfaceLight }, avatarImage: { width: 44, height: 44, borderRadius: 22 },
  menu: { position: 'absolute', elevation: 12, shadowColor: colors.primary, shadowOpacity: 0.16, shadowRadius: 18, shadowOffset: { width: 0, height: 3 } },
  action: { paddingHorizontal: 18, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 50 }, pressed: { backgroundColor: 'rgba(167,106,245,0.12)' }, label: { color: colors.text, fontSize: 14, flex: 1 }, destructive: { color: '#ff4f86' },
  explanation: { padding: 12, gap: spacing.sm }, title: { color: colors.text, fontSize: 15, fontWeight: '600' }, description: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
});

