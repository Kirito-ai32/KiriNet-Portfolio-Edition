import { t, useTranslation, userError } from '../../localization';
import { useAccountNetwork } from '../../hooks/useAccountAccess';
import { useInteractionBlocker } from '../../hooks/useInteractionBlocker';
import { useUserStore } from '../../stores/userStore';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing } from '../../constants/theme';
import { fitImage } from '../../services/imageMessages';
import { resolveMediaUrl } from '../../services/media';
import { useMediaSettingsStore } from '../../stores/mediaSettingsStore';
import { imageCacheKey, rememberCachedImage, retainCachedImage } from '../../services/mediaCache';

type Props = { mediaUrl: string; width?: number; height?: number; caption?: string; author: string; onClose: () => void; onSave?: () => Promise<void> };

export function ImageViewer({ mediaUrl, width, height, caption, author, onClose, onSave }: Props) {
  useTranslation();
  useInteractionBlocker('modal');
  const token = useUserStore(state => state.tokens?.access_token);
  const ownerId = useUserStore(state => state.user?.id);
  const networkAllowed = useAccountNetwork();
  const uri = networkAllowed ? resolveMediaUrl(mediaUrl) : undefined;
  const cacheKey = ownerId && uri ? imageCacheKey(ownerId, uri) : undefined;
  useEffect(() => cacheKey ? retainCachedImage(cacheKey) : undefined, [cacheKey]);
  const cacheImages = useMediaSettingsStore(state => state.value.cacheImages);
  const viewport = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const availableHeight = Math.max(96, viewport.height - insets.top - insets.bottom - 136);
  const fitted = fitImage(width, height, viewport.width, availableHeight);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const scale = useSharedValue(1), baseScale = useSharedValue(1);
  const x = useSharedValue(0), y = useSharedValue(0), startX = useSharedValue(0), startY = useSharedValue(0);
  const [saving, setSaving] = useState(false), [saveResult, setSaveResult] = useState('');
  const saveLock = React.useRef(false);
  const save = async () => { if (!onSave || saveLock.current) return; saveLock.current = true; setSaving(true); setSaveResult('');
    try { await onSave(); setSaveResult(t('functional.saved')); } catch(error) { setSaveResult(userError(error)); }
    finally { saveLock.current = false; setSaving(false); }
  };
  const pinch = Gesture.Pinch().onBegin(() => { baseScale.value = scale.value; }).onUpdate(event => {
    scale.value = Math.max(1, Math.min(4, baseScale.value * event.scale));
    const maxX = Math.max(0, (fitted.width * scale.value - viewport.width) / 2);
    const maxY = Math.max(0, (fitted.height * scale.value - availableHeight) / 2);
    x.value = Math.max(-maxX, Math.min(maxX, x.value)); y.value = Math.max(-maxY, Math.min(maxY, y.value));
  });
  const pan = Gesture.Pan().maxPointers(1).onBegin(() => { startX.value = x.value; startY.value = y.value; }).onUpdate(event => {
    const maxX = Math.max(0, (fitted.width * scale.value - viewport.width) / 2);
    const maxY = Math.max(0, (fitted.height * scale.value - availableHeight) / 2);
    x.value = Math.max(-maxX, Math.min(maxX, startX.value + event.translationX));
    y.value = Math.max(-maxY, Math.min(maxY, startY.value + event.translationY));
  });
  const doubleTap = Gesture.Tap().numberOfTaps(2).onEnd((_event, success) => {
    if (success) { scale.value = withTiming(scale.value > 1 ? 1 : 2.5, { duration: 160 }); x.value = withTiming(0); y.value = withTiming(0); }
  });
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }] }));
  const reset = () => { scale.set(withTiming(1)); x.set(withTiming(0)); y.set(withTiming(0)); };

  return <Modal transparent={false} animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
    <GestureHandlerRootView style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <TouchableOpacity onPress={onClose} style={styles.button} accessibilityLabel={t('ui.closePhoto')}><Ionicons name="arrow-back" color={colors.text} size={24} /></TouchableOpacity>
        <View style={styles.heading}><Text numberOfLines={1} style={styles.author}>{author || t('ui.photo')}</Text><Text style={styles.hint}>{t('ui.doubleTapOrPinchToZoom')}</Text></View>
        {onSave && <TouchableOpacity onPress={() => { void save(); }} disabled={saving} style={styles.button} accessibilityLabel={t('functional.save')}>{saving ? <ActivityIndicator color={colors.secondary} /> : <Ionicons name="download-outline" color={colors.secondary} size={24} />}</TouchableOpacity>}
        <TouchableOpacity onPress={reset} style={styles.button} accessibilityLabel={t('ui.resetPhotoZoom')}><Ionicons name="scan-outline" color={colors.secondary} size={23} /></TouchableOpacity>
      </View>
      <GestureDetector gesture={Gesture.Simultaneous(pinch, pan, doubleTap)}>
        <View style={styles.stage} collapsable={false}>
          <Animated.View style={[fitted, animatedStyle]}>
            <Image key={`${mediaUrl}:${attempt}`} source={uri ? { uri, cacheKey, headers: token ? { Authorization: `Bearer ${token}` } : undefined } : undefined} style={StyleSheet.absoluteFill} contentFit="contain" cachePolicy={cacheImages && cacheKey ? 'disk' : 'none'} allowDownscaling transition={140}
              onLoadStart={() => setStatus('loading')} onLoad={() => { setStatus('ready'); if (cacheImages && uri) rememberCachedImage(uri, ownerId); }} onError={() => setStatus('error')} />
          </Animated.View>
          {status === 'loading' && <ActivityIndicator color={colors.secondary} style={styles.spinner} />}
          {status === 'error' && <View style={styles.failure}><Text style={styles.hint}>{t('ui.photoUnavailableCheckYourConnection')}</Text><TouchableOpacity onPress={() => { setStatus('loading'); setAttempt(value => value + 1); reset(); }} style={styles.button}><Text style={styles.retry}>{t('ui.retryLoading')}</Text></TouchableOpacity></View>}
        </View>
      </GestureDetector>
      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.sm }]}><Text style={styles.caption} numberOfLines={2}>{saveResult || caption || t('ui.photo')}</Text></View>
    </GestureHandlerRootView>
  </Modal>;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background }, header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.sm, paddingBottom: spacing.sm, backgroundColor: colors.glass, zIndex: 2 },
  heading: { flex: 1 }, author: { color: colors.text, fontSize: 15, fontWeight: '600' }, hint: { color: colors.textSecondary, fontSize: 11, marginTop: 4 },
  button: { padding: spacing.md }, stage: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }, spinner: { position: 'absolute' }, failure: { position: 'absolute', alignItems: 'center', backgroundColor: colors.surface, padding: spacing.md, borderRadius: 18 },
  retry: { color: colors.secondary, fontSize: 13 }, footer: { padding: spacing.md, minHeight: 64, backgroundColor: colors.glass, zIndex: 2 }, caption: { color: colors.textSecondary, fontSize: 13, lineHeight: 20 },
});
