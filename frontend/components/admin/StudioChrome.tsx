import React, { useMemo, useState } from 'react';
import { useAccountNetwork } from '../../hooks/useAccountAccess';
import { ActivityIndicator, Modal, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { adminAppearance, AdminAppearance } from '../../constants/theme';
import { useTranslation } from '../../localization';
import { resolveMediaUrl } from '../../services/media';
import { useUserStore } from '../../stores/userStore';
import { VideoBubble } from '../chat/VideoBubble';
import { AdminAction, AdminPanel, adminStyles } from './AdminChrome';
import type { StudioError } from '../../services/updatesStudio';
import type { TranslationKey } from '../../localization';

export function StudioThumbnail({ uri, kind, appearance: a = adminAppearance }: { uri?: string | null; kind?: string; appearance?: AdminAppearance }) {
  const token = useUserStore(state => state.tokens?.access_token), [failed, setFailed] = useState(false);
  const networkAllowed = useAccountNetwork();
  const source = useMemo(() => networkAllowed ? ({ uri: resolveMediaUrl(uri), headers: token ? { Authorization: `Bearer ${token}` } : undefined }) : undefined, [uri, token, networkAllowed]);
  return <View style={{ width: a.studio.thumbnail, height: a.studio.thumbnail, backgroundColor: a.background, borderRadius: a.studio.previewRadius, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
    {uri && !failed ? <Image source={source} style={{ width: '100%', height: '100%' }} contentFit="cover" cachePolicy="none" onError={() => setFailed(true)} />
      : <Ionicons name={kind === 'image' ? 'image-outline' : kind === 'video' ? 'videocam-outline' : 'document-text-outline'} size={a.emblem} color={a.accent} />}
  </View>;
}

export function studioErrorKey(error: StudioError): TranslationKey {
  if (error === 'network_error') return 'admin.network';
  if (error === 'media_error') return 'studio.mediaError';
  if (error === 'media_permission') return 'studio.mediaPermission';
  if (error === 'resolve_pending') return 'studio.resolve';
  if (error === 'official_channel_not_found' || error === 'official_channel_conflict') return 'studio.channelMissing';
  if (error === 'publication_not_found') return 'studio.missing';
  if (error === 'publication_conflict' || error === 'operation_conflict') return 'studio.conflict';
  if (['invalid_request', 'invalid_publication', 'unsupported_publication', 'request_too_large'].includes(error)) return 'studio.invalid';
  return 'studio.server';
}

export function StudioDialog({ title, body, identity, confirm, cancel, action, appearance = adminAppearance }: {
  title: string; body: string; identity?: string; confirm: () => void; cancel: () => void; action: string; appearance?: AdminAppearance;
}) {
  const { t } = useTranslation(), s = adminStyles(appearance);
  return <Modal transparent animationType="none" onRequestClose={cancel}>
    <View accessibilityViewIsModal style={{ flex: 1, backgroundColor: appearance.background, justifyContent: 'center', padding: appearance.inset }}>
      <View style={{ width: '100%', maxWidth: appearance.studio.dialogWidth, alignSelf: 'center' }}><AdminPanel appearance={appearance}>
        <Text accessibilityRole="header" style={s.title}>{title}</Text><Text style={s.body}>{body}</Text>
        {identity && <Text numberOfLines={appearance.studio.maxPreviewLines} style={s.detail}>{identity}</Text>}
        <AdminAction title={action} icon="trash-outline" danger onPress={confirm} appearance={appearance} />
        <AdminAction title={t('studio.cancel')} onPress={cancel} appearance={appearance} />
      </AdminPanel></View>
    </View>
  </Modal>;
}

export function StudioMediaPreview({ uri, poster, kind, width, height, duration, appearance = adminAppearance }: {
  uri: string; poster?: string | null; kind: 'image' | 'video'; width?: number; height?: number; duration?: number; appearance?: AdminAppearance;
}) {
  const { t } = useTranslation(), s = adminStyles(appearance), token = useUserStore(state => state.tokens?.access_token);
  const [failed, setFailed] = useState(false), [loading, setLoading] = useState(kind === 'image'), [attempt, setAttempt] = useState(0);
  const networkAllowed = useAccountNetwork();
  const source = useMemo(() => networkAllowed ? ({ uri: resolveMediaUrl(uri), headers: uri.startsWith('/') && token ? { Authorization: `Bearer ${token}` } : undefined }) : undefined, [uri, token, networkAllowed]);
  if (kind === 'video') return <View style={{ alignItems: 'center', maxWidth: '100%' }}>
    <VideoBubble key={`${uri}:${attempt}`} uri={uri} poster={poster || undefined} width={width} height={height} durationMs={duration} />
  </View>;
  return <View style={{ gap: appearance.gap }}>
    <View style={{ height: appearance.studio.previewHeight, overflow: 'hidden', borderRadius: appearance.studio.previewRadius, backgroundColor: appearance.background }}>
      <Image key={`${uri}:${attempt}`} source={source}
        style={{ width: '100%', height: '100%' }} contentFit="contain" cachePolicy="none" transition={0} accessibilityLabel={t('studio.preview')}
        onLoad={() => { setLoading(false); setFailed(false); }} onError={() => { setLoading(false); setFailed(true); }} />
      {loading && <ActivityIndicator testID="studio-image-loading" color={appearance.accent} style={{ position: 'absolute', alignSelf: 'center', top: '40%' }} />}
    </View>
    {failed && <><Text accessibilityRole="alert" style={s.body}>{t('studio.mediaMissing')}</Text>
      <AdminAction title={t('studio.retryMedia')} onPress={() => { setLoading(true); setFailed(false); setAttempt(value => value + 1); }} appearance={appearance} /></>}
  </View>;
}
