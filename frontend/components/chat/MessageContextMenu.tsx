import React, { useEffect, useRef, useState } from 'react';
import { useInteractionBlocker } from '../../hooks/useInteractionBlocker';
import { Animated, BackHandler, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ConceptPanel, conceptStyles } from '../ui/ConceptPanel';
import { ContextMenuBackdrop } from './ContextMenuBackdrop';
import { contextMenuLayout } from './contextMenuLayout';
import { colors } from '../../constants/theme';
import { MessageAction, MessageAnchor } from '../../services/chatUx';
import { MORE_REACTIONS, QUICK_REACTIONS, ReactionEmoji } from '../../services/messageInteractions';
import { t, useTranslation } from '../../localization';
import { TranslationKey } from '../../localization/core';


type Props = {
  anchor: MessageAnchor; own: boolean; preview: React.ReactNode; actions: MessageAction[];
  onAction: (action: MessageAction) => void; onDismiss: () => void;
  ownReaction?: string | null; onReact?: (emoji: ReactionEmoji) => void; blurTarget?: React.RefObject<View | null>; pinned?: boolean;
};
const actionDetails: Record<MessageAction, { label: TranslationKey; icon: React.ComponentProps<typeof Ionicons>['name'] }> = {
  reply: { label: 'ui.reply', icon: 'return-up-back-outline' },
  edit: { label: 'ui.edit', icon: 'create-outline' },
  forward: { label: 'ui.forward', icon: 'arrow-redo-outline' },
  copy: { label: 'ui.copy', icon: 'copy-outline' },
  delete: { label: 'ui.deleteForEveryone', icon: 'trash-outline' },
  retry: { label: 'ui.retrySending', icon: 'refresh-outline' },
  select: { label: 'consistency.select', icon: 'checkbox-outline' },
  pin: { label: 'functional.pinMessage', icon: 'pin-outline' },
  hide: { label: 'ui.deleteForMe', icon: 'trash-outline' },
  save: { label: 'functional.save', icon: 'download-outline' },
  report: { label: 'report.title', icon: 'flag-outline' },
};
export function MessageContextMenu({ anchor, own, preview, actions, onAction, onDismiss, ownReaction, onReact, blurTarget, pinned }: Props) {
  useInteractionBlocker('menu');
  useTranslation();
  const viewport = useWindowDimensions(), insets = useSafeAreaInsets();
  const [progress] = useState(() => new Animated.Value(0));
  const closing = useRef(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [measured, setMeasured] = useState(0);
  const [bounds, setBounds] = useState({ width: viewport.width, height: viewport.height, x: 0, y: 0 });
  const overlay = useRef<View>(null);
  const sent = actions.includes('reply') || actions.includes('forward') || actions.includes('delete');
  const ordered = (['reply', 'forward', 'copy', 'edit', 'retry', 'report'] as const).filter(action => actions.includes(action));
  const estimatedHeight = confirmDelete ? 220 : (ordered.length + (sent ? 3 : 0)) * 49 + 8;
  const layout = contextMenuLayout({ ...anchor, x: anchor.x - bounds.x, y: anchor.y - bounds.y }, { ...bounds, topInset: insets.top, bottomInset: insets.bottom }, measured || estimatedHeight, Boolean(onReact) && !confirmDelete, own);
  useEffect(() => {
    Animated.timing(progress, { toValue: 1, duration: 140, useNativeDriver: Platform.OS !== 'web' }).start();
    return () => progress.stopAnimation();
  }, [progress]);
  const dismiss = (after?: () => void) => {
    if (closing.current) return;
    closing.current = true;
    Animated.timing(progress, { toValue: 0, duration: 110, useNativeDriver: Platform.OS !== 'web' }).start(({ finished }) => { if (finished) { onDismiss(); after?.(); } });
  };
  const chooseAction = (action: MessageAction) => {
    if (closing.current) return;
    if (action === 'delete' || action === 'hide') { setMeasured(0); setConfirmDelete(true); }
    else dismiss(() => onAction(action));
  };
  useEffect(() => { const subscription = BackHandler.addEventListener('hardwareBackPress', () => { dismiss(); return true; }); return () => subscription.remove();
    // The mounted overlay owns Back, without opening a native window or dismissing the IME.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <View ref={overlay} style={styles.overlay} onLayout={() => overlay.current?.measureInWindow((x, y, width, height) => setBounds({ x, y, width, height }))} accessibilityViewIsModal onAccessibilityEscape={() => dismiss()}>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: progress }]}>
        <ContextMenuBackdrop target={blurTarget} /><Pressable style={styles.backdrop} onPress={() => dismiss()} accessibilityRole="button" accessibilityLabel={t('ui.closeMessageMenu')} />
      </Animated.View>
      {onReact && !confirmDelete && <Animated.View style={[styles.reactions, { left: Math.min(layout.left, viewport.width - layout.reactionWidth - 12), top: layout.reactionTop, width: layout.reactionWidth, opacity: progress }]}>
        <ConceptPanel emphasis="menu" style={styles.reactionPanel}>
          <ScrollView horizontal bounces={false} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.reactionRow}>
            {[...QUICK_REACTIONS, ...MORE_REACTIONS].map(emoji => <Pressable key={emoji} style={({ pressed }) => [styles.reaction, emoji === ownReaction && styles.activeReaction, pressed && styles.pressed]}
              onPress={() => dismiss(() => onReact(emoji))} accessibilityRole="button" accessibilityLabel={`${emoji}${emoji === ownReaction ? t('ui.removeReaction') : t('ui.addReaction')}`}><Text style={styles.reactionText}>{emoji}</Text></Pressable>)}
          </ScrollView>
        </ConceptPanel>
      </Animated.View>}
      <Animated.View style={[styles.preview, { left: layout.previewLeft, top: layout.previewTop, width: layout.previewWidth, height: layout.previewHeight, opacity: progress }]}>
        <ScrollView bounces={false} showsVerticalScrollIndicator={false}>{preview}</ScrollView>
      </Animated.View>
      <Animated.View style={[styles.menu, { left: layout.left, top: layout.menuTop, width: layout.width, maxHeight: layout.height, opacity: progress, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }] }]}>
        <ConceptPanel emphasis="menu"><ScrollView bounces={false} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="always" style={{ maxHeight: layout.height }}>
          <View onLayout={event => setMeasured(event.nativeEvent.layout.height)} style={styles.content}>
            {confirmDelete ? <>
              <View style={styles.confirmation}><Text style={styles.confirmTitle} accessibilityRole="header">{t('ui.deleteMessage')}</Text></View>
              {actions.includes('hide') && <Pressable style={styles.action} onPress={() => dismiss(() => onAction('hide'))} accessibilityRole="button" accessibilityLabel={t('ui.deleteForMe')}><Ionicons name="trash-outline" color={styles.destructive.color} size={22} /><Text style={[styles.label, styles.destructive]}>{t('ui.deleteForMe')}</Text></Pressable>}
              {actions.includes('delete') && <Pressable style={({ pressed }) => [styles.action, pressed && styles.pressed]} onPress={() => dismiss(() => onAction('delete'))} accessibilityRole="button" accessibilityLabel={t('ui.deleteForEveryone')}><Ionicons name="trash-outline" color={styles.destructive.color} size={22} /><Text style={[styles.label, styles.destructive]}>{t('ui.deleteForEveryone')}</Text></Pressable>}
              <Pressable style={styles.action} onPress={() => dismiss()} accessibilityRole="button" accessibilityLabel={t('functional.cancel')}><Ionicons name="close-outline" color={colors.secondary} size={22} /><Text style={styles.label}>{t('functional.cancel')}</Text></Pressable>
            </> : <>
              {ordered.map(action => <React.Fragment key={action}><Pressable style={({ pressed }) => [styles.action, pressed && styles.pressed]} onPress={() => chooseAction(action)} accessibilityRole="button" accessibilityLabel={t(actionDetails[action].label)}><Ionicons name={actionDetails[action].icon} size={22} color={colors.secondary} /><Text style={styles.label}>{t(actionDetails[action].label)}</Text></Pressable><View style={conceptStyles.separator} /></React.Fragment>)}
              {sent && <>
                {(['select', 'pinMessage'] as const).filter(key => actions.includes(key === 'select' ? 'select' : 'pin')).map(key => <React.Fragment key={key}><Pressable style={({ pressed }) => [styles.action, pressed && styles.pressed]} onPress={() => dismiss(() => onAction(key === 'select' ? 'select' : 'pin'))} accessibilityRole="button" accessibilityLabel={t(key === 'pinMessage' && pinned ? 'functional.unpinMessage' : `consistency.${key}`)}><Ionicons name={key === 'select' ? 'checkbox-outline' : pinned ? 'pin' : 'pin-outline'} size={22} color={colors.secondary} /><Text style={styles.label}>{t(key === 'pinMessage' && pinned ? 'functional.unpinMessage' : `consistency.${key}`)}</Text></Pressable><View style={conceptStyles.separator} /></React.Fragment>)}
                {(actions.includes('hide') || actions.includes('delete')) && <Pressable style={({ pressed }) => [styles.action, pressed && styles.pressed]} onPress={() => chooseAction(actions.includes('hide') ? 'hide' : 'delete')} accessibilityRole="button" accessibilityLabel={t('pass3.delete')}><Ionicons name="trash-outline" size={22} color={styles.destructive.color} /><Text style={[styles.label, styles.destructive]}>{t('pass3.delete')}</Text></Pressable>}
              </>}
              {actions.includes('save') && <Pressable style={styles.action} onPress={() => dismiss(() => onAction('save'))} accessibilityRole="button" accessibilityLabel={t('functional.save')}><Ionicons name="download-outline" size={22} color={colors.secondary} /><Text style={styles.label}>{t('functional.save')}</Text></Pressable>}
              {actions.length === 0 && <Pressable style={styles.action} onPress={() => dismiss()} accessibilityRole="button" accessibilityLabel={t('ui.close')}><Ionicons name="close-outline" color={colors.secondary} size={22} /><Text style={styles.label}>{t('ui.close')}</Text></Pressable>}
            </>}
          </View>
        </ScrollView></ConceptPanel>
      </Animated.View>
    </View>;
}
const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, zIndex: 50, elevation: 50 }, backdrop: { flex: 1 },
  preview: { position: 'absolute', borderWidth: 0, overflow: 'hidden', borderRadius: 17 },
  menu: { position: 'absolute', elevation: 12, shadowColor: colors.primary, shadowOpacity: 0.16, shadowRadius: 18, shadowOffset: { width: 0, height: 3 } },
  content: { paddingVertical: 4 }, reactions: { position: 'absolute' }, reactionPanel: { height: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4, borderRadius: 22 },
  reactionRow: { alignItems: 'center' }, reaction: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 16 }, reactionText: { fontSize: 24 }, activeReaction: { backgroundColor: 'rgba(167,106,245,0.22)' },
  action: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 18, paddingVertical: 10, minHeight: 48 }, pressed: { backgroundColor: 'rgba(167,106,245,0.12)' }, label: { flex: 1, color: colors.text, fontSize: 14 }, destructive: { color: '#ff4f86' },
  confirmation: { padding: 14 }, confirmTitle: { color: colors.text, fontSize: 16, fontWeight: '600' }, confirmText: { color: colors.textSecondary, fontSize: 13, lineHeight: 19, marginTop: 8 },
});

