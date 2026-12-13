import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { chatAppearance, ChatAppearance, colors } from '../../constants/theme';
import { GlassSurface } from '../ui/primitives';
import { t } from '../../localization';

export function messageChromeStyles(appearance: ChatAppearance = chatAppearance) {
  return StyleSheet.create({
    row: { maxWidth: appearance.bubble.maxWidth, marginVertical: appearance.bubble.gap },
    sender: { color: appearance.sender.color, fontFamily: appearance.sender.fontFamily, fontSize: appearance.sender.fontSize,
      lineHeight: appearance.sender.lineHeight, fontWeight: '600', marginBottom: appearance.sender.gap, flexShrink: 1,
      textShadowColor: colors.background, textShadowRadius: 3 },
    pin: { height: appearance.pinned.height, flexDirection: 'row', alignItems: 'center', paddingHorizontal: appearance.pinned.horizontal,
      gap: appearance.pinned.gap, borderRadius: 0, backgroundColor: appearance.pinned.surface, overflow: 'visible' },
    latest: { position: 'absolute', bottom: appearance.latest.inset, right: appearance.latest.inset, width: appearance.latest.size,
      height: appearance.latest.size, borderRadius: appearance.latest.radius, backgroundColor: appearance.latest.surface,
      borderColor: appearance.latest.border, borderWidth: 1, alignItems: 'center', justifyContent: 'center', elevation: 4 },
  });
}
export const messageChrome = messageChromeStyles();

export function SenderLabel({ name, onPress, appearance = chatAppearance }: { name: string; onPress(): void; appearance?: ChatAppearance }) {
  return <TouchableOpacity onPress={onPress} hitSlop={{ top: 8, bottom: 8 }} accessibilityRole="button" accessibilityLabel={t('ui.profile')}>
    <Text numberOfLines={1} style={messageChromeStyles(appearance).sender}>{name}</Text>
  </TouchableOpacity>;
}

export function PinnedMessageBar({ snippet, index, count, busy, onNavigate, onManage, onNext, appearance = chatAppearance }:
  { snippet: string; index: number; count: number; busy: boolean; onNavigate(): void; onManage?: () => void; onNext(): void; appearance?: ChatAppearance }) {
  return <GlassSurface testID="pinned-message-bar" style={messageChromeStyles(appearance).pin}>
    {busy ? <ActivityIndicator size="small" color={appearance.pinned.color} /> : <Ionicons name="pin-outline" size={16} color={appearance.pinned.color} />}
    <TouchableOpacity style={styles.pinTarget} hitSlop={{ top: 4, bottom: 4 }} onPress={onNavigate} onLongPress={onManage}
      accessibilityRole="button" accessibilityLabel={t('functional.pinnedMessage')} accessibilityHint={onManage ? t('functional.unpinMessage') : undefined}>
      <Text numberOfLines={1} style={{ color: appearance.pinned.color, fontSize: appearance.pinned.fontSize }}>{snippet}</Text>
    </TouchableOpacity>
    {(count > 1 || onManage) && <TouchableOpacity style={styles.pinCount} hitSlop={{ top: 4, bottom: 4 }} onPress={count > 1 ? onNext : onManage}
      accessibilityRole="button" accessibilityLabel={t(count > 1 ? 'pass3.nextPin' : 'functional.unpinMessage')}>
      {count > 1 ? <Text style={styles.count}>{index + 1}/{count}</Text> : <Ionicons name="close" size={18} color={appearance.pinned.color} />}
    </TouchableOpacity>}
  </GlassSurface>;
}

export function LatestControl({ visible, count, onPress, appearance = chatAppearance }: { visible: boolean; count: number; onPress(): void; appearance?: ChatAppearance }) {
  if (!visible) return null;
  return <TouchableOpacity testID="chat-latest" accessibilityRole="button" accessibilityLabel={t('hotfix.latest')} onPress={onPress} style={messageChromeStyles(appearance).latest}>
    <Ionicons name="chevron-down" size={appearance.latest.iconSize} color={appearance.latest.color} />
    {count > 0 && <View style={styles.badge}><Text style={styles.badgeText}>{count > 99 ? '99+' : count}</Text></View>}
  </TouchableOpacity>;
}
const styles = StyleSheet.create({ pinTarget: { flex: 1, minWidth: 0, height: '100%', justifyContent: 'center' },
  pinCount: { minWidth: 44, height: '100%', alignItems: 'center', justifyContent: 'center' }, count: { color: colors.textSecondary, fontSize: 11 },
  badge: { position: 'absolute', top: -6, right: -3, backgroundColor: colors.primary, borderRadius: 10, paddingHorizontal: 5 }, badgeText: { color: colors.text, fontSize: 11 } });
