import React, { useState } from 'react';
import { useAccountNetwork } from '../../hooks/useAccountAccess';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useUserStore } from '../../stores/userStore';
import { resolveMediaUrl } from '../../services/media';
import { getFreshAccessToken } from '../../services/api';
import { stickerRef, stickerUrl } from '../../services/stickers';
import { stickerAppearance, colors } from '../../constants/theme';
import { t } from '../../localization';

// Fixed geometry survives loading/failure/retry and optimistic -> server ACK.
export function StickerImage({ reference, size = stickerAppearance.message, description = t('stickers.title'), appearance = stickerAppearance }: {
  reference: unknown; size?: number; description?: string; appearance?: typeof stickerAppearance;
}) {
  const owner = useUserStore(state => `${state.user?.id || ''}:${state.sessionRevision}`);
  const ref = stickerRef(reference);
  return <StickerAsset key={`${owner}:${ref ? stickerUrl(ref) : 'unavailable'}`} uri={ref ? resolveMediaUrl(stickerUrl(ref)) : undefined} size={size} description={description} appearance={appearance} />;
}
function StickerAsset({ uri, size, description, appearance }: { uri?: string; size: number; description: string; appearance: typeof stickerAppearance }) {
  const networkAllowed = useAccountNetwork();
  const token = useUserStore(state => state.tokens?.access_token), [phase, setPhase] = useState<'loading' | 'refreshing' | 'ready' | 'failed'>('loading'), [attempt, setAttempt] = useState(0);
  const retry = () => {
    const session = useUserStore.getState();
    const current = () => useUserStore.getState().user?.id === session.user?.id && useUserStore.getState().sessionRevision === session.sessionRevision;
    setPhase('refreshing');
    void getFreshAccessToken().then(() => {
      if (current()) { setAttempt(value => value + 1); setPhase('loading'); }
    }).catch(() => { if (current()) setPhase('failed'); });
  };
  return <View testID="sticker-image" style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    {uri && networkAllowed && phase !== 'failed' && phase !== 'refreshing' && <Image key={attempt} source={{ uri, headers: token ? { Authorization: `Bearer ${token}` } : undefined }} accessibilityLabel={description}
      contentFit="contain" cachePolicy="none" autoplay={false} style={StyleSheet.absoluteFill} onLoad={() => setPhase('ready')} onError={() => setPhase('failed')} />}
    {uri && (phase === 'loading' || phase === 'refreshing') && <ActivityIndicator color={appearance.accent} />}
    {(!uri || phase === 'failed') && <View style={{ alignItems: 'center', gap: appearance.gap }}>
      <Ionicons name="image-outline" size={appearance.icon} color={colors.textSecondary} /><Text style={{ color: colors.textSecondary, fontSize: appearance.label, textAlign: 'center' }}>{t('stickers.unavailable')}</Text>
      {uri && size >= appearance.target * 3 && <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('ui.retry')} style={{ minHeight: appearance.target, minWidth: appearance.target, justifyContent: 'center' }} onPress={retry}><Text style={{ color: appearance.accent }}>{t('ui.retry')}</Text></TouchableOpacity>}
    </View>}
  </View>;
}
