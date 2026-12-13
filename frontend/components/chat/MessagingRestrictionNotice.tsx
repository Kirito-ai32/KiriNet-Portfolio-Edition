import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { chatAppearance } from '../../constants/theme';
import { useTranslation, userError } from '../../localization';
import { MessagingRestrictionError } from '../../services/messagingRestriction';
import type { MessagingDenial } from '../../services/messagingRestriction';

// Overlay, not list content: changing feedback must not alter history row geometry.
export function MessagingRestrictionNotice({ denial, retry, dismiss, appearance = chatAppearance.policyNotice }: {
  denial: MessagingDenial; retry?: () => void; dismiss: () => void; appearance?: typeof chatAppearance.policyNotice;
}) {
  const { t } = useTranslation(), a = appearance;
  const action = { minHeight: a.target, minWidth: a.target, paddingHorizontal: a.padding, justifyContent: 'center' as const };
  return <View style={{ position: 'absolute', bottom: a.bottom, left: a.inset, right: a.inset, backgroundColor: a.surface,
    padding: a.padding, borderRadius: a.radius, borderWidth: 1, borderColor: a.border, gap: a.gap, elevation: 4 }}>
    <Text accessibilityRole="alert" style={{ color: a.text, fontSize: a.textSize, lineHeight: a.lineHeight }}>{userError(new MessagingRestrictionError(denial))}</Text>
    <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: a.gap }}>
      {retry && <Pressable accessibilityRole="button" accessibilityLabel={t('ui.retryAction')} onPress={retry} style={action}><Text style={{ color: a.accent, fontSize: a.textSize }}>{t('ui.retry2')}</Text></Pressable>}
      <Pressable accessibilityRole="button" accessibilityLabel={t('ui.dismissNotice')} onPress={dismiss} style={action}><Text style={{ color: a.accent, fontSize: a.textSize }}>{t('report.done')}</Text></Pressable>
    </View>
  </View>;
}
