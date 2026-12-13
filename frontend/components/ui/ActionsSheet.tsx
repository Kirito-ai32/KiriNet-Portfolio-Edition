import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { GlassSurface } from './primitives';
import { colors } from '../../constants/theme';
import { useTranslation } from '../../localization';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useInteractionBlocker } from '../../hooks/useInteractionBlocker';

type Item = { label: string; icon: React.ComponentProps<typeof Ionicons>['name']; onPress: () => void; disabled?: boolean; future?: boolean };
export function ActionsSheet({ title, items, onClose, layout = 'grid' }: { title: string; items: Item[]; onClose: () => void; layout?: 'grid' | 'list' }) {
  const { t } = useTranslation(), insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  useInteractionBlocker('modal');
  return <Modal transparent animationType={reduced ? 'none' : 'fade'} statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
    <View style={styles.root} accessibilityViewIsModal onAccessibilityEscape={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('ui.close')} />
      <GlassSurface style={[styles.sheet, { marginBottom: Math.max(insets.bottom, 12) }]}>
        <View style={styles.heading}><Text style={styles.title}>{title}</Text><Pressable onPress={onClose} accessibilityLabel={t('ui.close')} style={styles.close}><Ionicons name="close" size={22} color={colors.textSecondary} /></Pressable></View>
        <View style={layout === 'grid' ? styles.items : styles.list}>{items.map(item => <Pressable key={item.label} accessibilityRole="button" accessibilityState={{ disabled: Boolean(item.disabled) }} accessibilityLabel={item.label} accessibilityHint={item.future ? t('refine.inDevelopment') : undefined} disabled={item.disabled}
          style={({ pressed }) => [layout === 'grid' ? styles.item : styles.listItem, pressed && styles.pressed, item.disabled && styles.disabled]} onPress={item.onPress}>
          <View style={layout === 'grid' ? styles.icon : styles.listIcon}><Ionicons name={item.icon} size={layout === 'grid' ? 24 : 20} color={colors.primary} /></View><Text style={[styles.label, layout === 'list' && styles.listLabel]}>{item.label}</Text>
          {item.future && <Ionicons name="time-outline" size={12} color={colors.textSecondary} style={layout === 'grid' ? styles.future : undefined} />}
        </Pressable>)}</View>
      </GlassSurface>
    </View>
  </Modal>;
}
const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 12 }, backdrop: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim },
  sheet: { padding: 12, borderRadius: 22, maxWidth: 540, width: '100%', alignSelf: 'center' }, heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, title: { color: colors.text, fontSize: 17, fontWeight: '600', flex: 1 }, close: { minWidth: 44, minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  items: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', paddingVertical: 4 }, item: { width: '32%', alignItems: 'center', gap: 6, paddingVertical: 10, borderRadius: 16 }, icon: { width: 48, height: 48, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceLight, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  list: { paddingVertical: 4 }, listItem: { minHeight: 48, paddingHorizontal: 6, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }, listIcon: { width: 28, alignItems: 'center' }, listLabel: { textAlign: 'left', flex: 1, fontSize: 14 }, future: { position: 'absolute', top: 9, right: 14 },
  label: { fontSize: 12, color: colors.text, textAlign: 'center' }, pressed: { backgroundColor: colors.surfaceLight }, disabled: { opacity: 0.4 },
});
