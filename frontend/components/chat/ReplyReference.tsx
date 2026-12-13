import { t, useTranslation, previewText } from '../../localization';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../constants/theme';
import { ReplyPreview } from '../../services/messageInteractions';

export function ReplyReference({ preview, onPress }: { preview?: ReplyPreview | null; onPress?: () => void }) {
  useTranslation();
  const available = preview?.available !== false;
  return <TouchableOpacity activeOpacity={0.7} onPress={onPress} disabled={!onPress || !available}
    accessibilityLabel={available ? t('ui.replyToValue', { p0: preview?.sender_nickname || t('ui.aUser') }) : t('ui.originalMessageUnavailable')} style={styles.reference}>
    <View style={styles.bar} />
    <View style={styles.content}>
      <Text style={styles.author} numberOfLines={1}>{available ? preview?.sender_nickname || t('ui.user') : t('ui.messageUnavailable2')}</Text>
      <View style={styles.body}>
        {available && preview?.message_type === 'voice' && <Ionicons name="mic-outline" color={colors.textSecondary} size={13} />}
        {available && preview?.message_type === 'image' && <Ionicons name="image-outline" color={colors.textSecondary} size={13} />}
        <Text style={styles.text} numberOfLines={2}>{!available ? t('ui.deletedOrHiddenFromHistory') : previewText(preview) || t('ui.message2')}</Text>
      </View>
    </View>
  </TouchableOpacity>;
}

const styles = StyleSheet.create({
  reference: { minWidth: 144, width: '100%', flexShrink: 0, flexDirection: 'row', backgroundColor: 'rgba(4, 3, 10, 0.24)', borderRadius: 10, padding: 6, gap: 6, marginBottom: 6 },
  bar: { width: 3, borderRadius: 2, backgroundColor: colors.secondary },
  content: { flex: 1, minWidth: 0 },
  author: { fontSize: 12, fontWeight: '600', color: colors.secondary },
  body: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 },
  text: { flex: 1, fontSize: 12, color: colors.textSecondary },
});
