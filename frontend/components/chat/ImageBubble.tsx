import { t, useTranslation } from '../../localization';
import { useAccountNetwork } from '../../hooks/useAccountAccess';
import { useUserStore } from '../../stores/userStore';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing } from '../../constants/theme';
import { photoBubbleSize } from '../../services/imageMessages';
import { resolveMediaUrl } from '../../services/media';
import { useMediaSettingsStore } from '../../stores/mediaSettingsStore';
import { imageCacheKey, rememberCachedImage, retainCachedImage } from '../../services/mediaCache';

type Props = { mediaUrl?: string; thumbnailUrl?: string; width?: number; height?: number; caption?: string; onOpen?: () => void; onSelect?: () => void; onLongPress?: () => void };

export function ImageBubble({ mediaUrl, thumbnailUrl, width, height, caption, onOpen, onSelect, onLongPress }: Props) {
  useTranslation();
  const token = useUserStore(state => state.tokens?.access_token);
  const ownerId = useUserStore(state => state.user?.id);
  const viewport = useWindowDimensions();
  const [aspect] = useState(() => ({ width, height }));
  const size = photoBubbleSize(aspect.width, aspect.height, viewport.width);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const preferences = useMediaSettingsStore(state => state.value);
  const [requested, setRequested] = useState(false);
  const networkAllowed = useAccountNetwork();
  const load = networkAllowed && (preferences.autoLoadImages || requested);
  const uri = resolveMediaUrl(thumbnailUrl || mediaUrl);
  const cacheKey = ownerId && uri ? imageCacheKey(ownerId, uri) : undefined;
  useEffect(() => cacheKey && load ? retainCachedImage(cacheKey) : undefined, [cacheKey, load]);
  return <View style={{ width: size.width }}>
    <TouchableOpacity activeOpacity={0.9} onPress={onSelect || (load ? onOpen : () => setRequested(true))} onLongPress={onLongPress} delayLongPress={300} accessibilityRole="button" accessibilityLabel={t(load ? 'ui.photoTapToView' : 'settings.loadImage')} accessibilityHint={t('ui.longPressForMessageActions2')} style={[styles.frame, size]}>
      {uri && load ? <Image key={`${uri}:${attempt}`} source={{ uri, cacheKey, headers: token ? { Authorization: `Bearer ${token}` } : undefined }} contentFit="contain" cachePolicy={preferences.cacheImages && cacheKey ? 'disk' : 'none'} recyclingKey={cacheKey || uri} allowDownscaling
        style={StyleSheet.absoluteFill} transition={120} onLoadStart={() => setStatus('loading')} onLoad={() => { setStatus('ready'); if (preferences.cacheImages) rememberCachedImage(uri, ownerId); }} onError={() => setStatus('error')} />
        : <Ionicons name="image-outline" size={30} color={colors.textSecondary} />}
      {!load && <Text style={styles.error}>{t('settings.loadImage')}</Text>}
      {uri && load && status === 'loading' && <ActivityIndicator color={colors.secondary} style={styles.loading} />}
      {uri && load && status === 'error' && <View style={styles.failure}>
        <Ionicons name="image-outline" size={26} color={colors.textSecondary} /><Text style={styles.error}>{t('ui.couldNotLoadThePhoto')}</Text>
        <TouchableOpacity onPress={event => { event.stopPropagation(); setStatus('loading'); setAttempt(value => value + 1); }} accessibilityLabel={t('ui.retryLoadingPhoto')} style={styles.retry}><Text style={styles.retryText}>{t('ui.retry2')}</Text></TouchableOpacity>
      </View>}
    </TouchableOpacity>
    {caption ? <Text style={styles.caption}>{caption}</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  frame: { borderRadius: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  loading: { position: 'absolute' }, failure: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, gap: spacing.sm, padding: spacing.sm },
  error: { color: colors.textSecondary, fontSize: 12, textAlign: 'center' }, retry: { padding: spacing.sm }, retryText: { color: colors.secondary, fontSize: 12 },
  caption: { color: colors.text, fontSize: 16, lineHeight: 22, marginTop: spacing.sm },
});
