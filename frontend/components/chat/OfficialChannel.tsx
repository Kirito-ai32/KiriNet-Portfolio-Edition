import React, { useState } from 'react';
import { Alert, Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { channelAppearance, ChannelAppearance, colors } from '../../constants/theme';
import { t, userError } from '../../localization';
import { ReleaseMetadata, releaseLink, UPDATES_NAME } from '../../services/officialUpdates';
import { mediaSize } from '../../services/mediaPresentation';
import { GlassSurface } from '../ui/primitives';

export function channelStyles(appearance: ChannelAppearance = channelAppearance) {
  return StyleSheet.create({
    avatar: { width: appearance.avatarSize, height: appearance.avatarSize, borderRadius: appearance.avatarRadius,
      backgroundColor: appearance.identitySurface, borderColor: appearance.identityColor, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
    label: { flexDirection: 'row', alignItems: 'center', gap: appearance.gap / 2, marginBottom: appearance.gap / 2 },
    title: { color: appearance.identityColor, fontSize: appearance.labelSize, fontWeight: '600', flexShrink: 1 },
    footer: { minHeight: appearance.footerHeight, flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
      paddingHorizontal: appearance.inset, gap: appearance.gap, borderRadius: 0 },
    release: { paddingTop: appearance.gap, gap: appearance.gap / 2 },
  });
}
export function ChannelAvatar({ appearance = channelAppearance }: { appearance?: ChannelAppearance }) {
  return <View style={channelStyles(appearance).avatar} accessibilityLabel={t('updates.official')}>
    <Ionicons name="megaphone-outline" size={appearance.avatarIcon} color={appearance.identityColor} />
  </View>;
}
export function ChannelLabel({ appearance = channelAppearance }: { appearance?: ChannelAppearance }) {
  const styles = channelStyles(appearance);
  return <View style={styles.label}><Text numberOfLines={1} style={styles.title}>{UPDATES_NAME}</Text>
    <Ionicons name="checkmark-circle" size={appearance.labelSize} color={appearance.identityColor} accessibilityLabel={t('updates.official')} />
  </View>;
}
export function ChannelReadOnlyFooter({ appearance = channelAppearance }: { appearance?: ChannelAppearance }) {
  return <GlassSurface testID="official-channel-read-only" style={channelStyles(appearance).footer}>
    <Ionicons name="lock-closed-outline" size={appearance.avatarIcon} color={appearance.identityColor} />
    <Text style={{ color: colors.textSecondary, fontSize: appearance.labelSize, flexShrink: 1 }}>{t('updates.readOnly')}</Text>
  </GlassSurface>;
}
export function ReleaseMetadataCard({ metadata, onDownload, disabled, appearance = channelAppearance }: { metadata: ReleaseMetadata; onDownload?: () => Promise<void>; disabled?: boolean; appearance?: ChannelAppearance }) {
  const [busy, setBusy] = useState(false), [result, setResult] = useState('');
  const link = releaseLink(metadata);
  if (!link) return null;
  return <View style={channelStyles(appearance).release}>
    <Text style={{ color: colors.text, fontSize: appearance.labelSize }}>{t('updates.version', { version: metadata.version })} · {mediaSize(metadata.size_bytes)}</Text>
    <Text selectable style={{ color: colors.textSecondary, fontSize: appearance.labelSize }}>{'SHA-256: '}{metadata.sha256}</Text>
    <TouchableOpacity accessibilityRole="link" disabled={busy || disabled} style={{ minHeight: appearance.footerHeight, justifyContent: 'center' }} onPress={() => {
      if (!onDownload) { void Linking.openURL(link).catch(() => Alert.alert(t('ui.error'), t('pass3.linkFailed'))); return; }
      setBusy(true); setResult(''); void onDownload().then(() => setResult(t('functional.saved'))).catch(error => setResult(userError(error))).finally(() => setBusy(false));
    }}>
      <Text numberOfLines={2} style={{ color: appearance.identityColor }}>{busy ? t('storage.downloading') : result || t('updates.fileLink')}</Text>
    </TouchableOpacity>
  </View>;
}
