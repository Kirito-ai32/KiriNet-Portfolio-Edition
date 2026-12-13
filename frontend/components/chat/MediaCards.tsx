import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { WebView } from 'react-native-webview';
import { colors } from '../../constants/theme';
import { t, useTranslation, userError } from '../../localization';
import { mediaName, mediaSize } from '../../services/mediaPresentation';
import { saveChatMedia } from '../../services/saveMedia';
import { api } from '../../services/api';
import { useUserStore } from '../../stores/userStore';
import { sessionGuard } from '../../services/functionalChat';
import { resolveMediaUrl } from '../../services/media';

export function FileMessage({ message, onSelect }: { message: { id: string; media_url?: string; message_type?: string; attachment?: Record<string, any>; status?: string }; onSelect?: () => void }) {
  useTranslation();
  const [state, setState] = useState<'idle' | 'loading' | 'saved' | 'failed'>('idle');
  const name = mediaName(message.attachment, t('functional.file'));
  const extension = name.split('.').pop()?.toUpperCase() || 'FILE';
  const download = async () => {
    if (onSelect) { onSelect(); return; }
    if (state === 'loading') return;
    setState('loading');
    try { await saveChatMedia(message); setState('saved'); }
    catch (error) { setState('failed'); Alert.alert(t('ui.error'), userError(error)); }
  };
  return <View style={styles.file}><View style={[styles.fileIcon, { backgroundColor: extension === 'PDF' ? '#822b4e' : extension === 'ZIP' ? '#86582a' : '#3f469b' }]}><Ionicons name={extension === 'ZIP' ? 'archive-outline' : 'document-text-outline'} size={25} color={colors.text} /></View><View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={2} style={styles.title}>{name}</Text><Text style={styles.small} numberOfLines={1}>{mediaSize(message.attachment?.file_size)} · {extension}</Text></View><TouchableOpacity style={styles.action} disabled={message.status !== 'sent' || state === 'loading'} accessibilityRole="button" accessibilityLabel={t(state === 'failed' ? 'functional.retry' : 'media.download')} onPress={() => { void download(); }}>{state === 'loading' ? <ActivityIndicator color={colors.secondary} /> : <Ionicons name={state === 'saved' ? 'checkmark' : state === 'failed' ? 'refresh' : 'download-outline'} size={21} color={state === 'failed' ? colors.error : colors.secondary} />}</TouchableOpacity></View>;
}
export function ContactMessage({ attachment, onOpen }: { attachment?: Record<string, any>; onOpen: () => void }) {
  useTranslation();
  const [profile, setProfile] = useState<any>(null);
  const id = attachment?.user_id;
  useEffect(() => {
    let active = true; const current = sessionGuard(), token = useUserStore.getState().getAccessToken();
    if (token && id) void api.getUser(token, id).then(value => { if (active && current()) setProfile(value); }).catch(() => undefined);
    return () => { active = false; };
  }, [id]);
  const avatar = resolveMediaUrl(profile?.avatar);
  return <View style={styles.contact}><View style={styles.file}><View style={styles.avatar}>{avatar ? <Image source={{ uri: avatar }} style={{ width: 48, height: 48, borderRadius: 24 }} /> : <Ionicons name="person" color={colors.secondary} size={28} />}</View><View style={{ flex: 1, minWidth: 0 }}><Text style={styles.title} numberOfLines={1}>{profile?.nickname || attachment?.nickname}</Text><Text style={styles.small} numberOfLines={1}>@{profile?.nickname || attachment?.nickname}</Text></View></View><TouchableOpacity style={styles.profile} onPress={onOpen} accessibilityRole="button" accessibilityLabel={t('media.openProfile')}><Text style={styles.title}>{t('media.openProfile')}</Text><Ionicons name="chevron-forward" size={18} color={colors.text} /></TouchableOpacity></View>;
}
export function LocationMessage({ attachment, onSelect }: { attachment?: Record<string, any>; onSelect?: () => void }) {
  useTranslation();
  const [showMap, setShowMap] = useState(false);
  const [mapFailed, setMapFailed] = useState(false);
  const lat = Number(attachment?.latitude), lon = Number(attachment?.longitude);
  const valid = Number.isFinite(lat) && Number.isFinite(lon);
  const url = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=16/${lat}/${lon}`;
  const embed = `https://www.openstreetmap.org/export/embed.html?bbox=${lon - 0.004},${lat - 0.003},${lon + 0.004},${lat + 0.003}&layer=mapnik&marker=${lat},${lon}`;
  const open = async () => {
    if (onSelect) { onSelect(); return; }
    if (!valid) return;
    try { if (Platform.OS === 'android') await Linking.openURL(`geo:${lat},${lon}?q=${lat},${lon}`).catch(() => Linking.openURL(url)); else await Linking.openURL(url); }
    catch { Alert.alert(t('ui.error'), t('functional.mediaError')); }
  };
  return <View><TouchableOpacity disabled={!valid} accessibilityRole="button" accessibilityLabel={t('media.openMaps')} onPress={() => { if (onSelect) onSelect(); else { setMapFailed(false); setShowMap(true); } }} style={styles.map}>
    {showMap && !mapFailed ? Platform.OS === 'web' ? React.createElement('iframe', { src: embed, title: t('functional.location'), style: { width: '100%', height: '100%', border: 0 }, sandbox: 'allow-scripts allow-same-origin' }) : <WebView source={{ uri: embed }} style={StyleSheet.absoluteFill} originWhitelist={['https://www.openstreetmap.org']} onShouldStartLoadWithRequest={request => request.url.startsWith('https://www.openstreetmap.org/')} scrollEnabled={false} pointerEvents="none" onError={() => setMapFailed(true)} /> : <><View style={styles.mapGrid} /><Ionicons name="location" size={38} color={colors.primary} /><Text style={styles.small}>{t('media.openMaps')}</Text></>}
  </TouchableOpacity><Text style={[styles.title, { marginTop: 8 }]}>{t('functional.location')}</Text><Text style={styles.small}>{valid ? `${lat.toFixed(5)}, ${lon.toFixed(5)}` : '--'}</Text><TouchableOpacity style={styles.profile} accessibilityRole="button" accessibilityLabel={t('media.openMaps')} disabled={!valid} onPress={() => { void open(); }}><Text style={styles.title}>{t('media.openMaps')}</Text><Ionicons name="open-outline" size={17} color={colors.secondary} /></TouchableOpacity></View>;
}
export function PollMessage({ question, attachment, disabled, onVote }: { question: string; attachment?: Record<string, any>; disabled: boolean; onVote: (index: number) => void }) {
  useTranslation();
  const counts: number[] = attachment?.counts || [];
  const total = counts.reduce((sum, count) => sum + count, 0);
  const voted = Number.isInteger(attachment?.own_vote);
  return <View><Text style={[styles.title, { lineHeight: 20, marginBottom: 10 }]}>{question}</Text>{(attachment?.options || []).map((option: string, index: number) => {
    const percentage = total > 0 ? Math.round((counts[index] || 0) * 100 / total) : 0;
    const own = attachment?.own_vote === index;
    return <TouchableOpacity key={index} disabled={disabled} accessibilityRole="radio" accessibilityState={{ checked: own, disabled }} onPress={() => onVote(index)} style={[styles.option, own && { borderColor: colors.secondary }]}>
      <View style={styles.optionText}><Ionicons name={own ? 'checkmark-circle' : 'ellipse-outline'} size={16} color={own ? colors.primary : colors.textSecondary} /><Text style={[styles.title, { flex: 1, fontWeight: '400' }]} numberOfLines={2}>{option}</Text><Text style={styles.small}>{voted ? `${percentage}%` : ''}</Text></View>
      <View style={styles.bar}><View style={{ width: `${voted ? percentage : 0}%`, backgroundColor: colors.primary, height: 4, borderRadius: 3 }} /></View><Text style={styles.count}>{voted ? counts[index] || 0 : ''}</Text>
    </TouchableOpacity>;
  })}<Text style={[styles.small, { height: 20, marginTop: 6 }]}>{t('media.votes', { count: total })}</Text></View>;
}
const styles = StyleSheet.create({ file: { flexDirection: 'row', alignItems: 'center', minHeight: 64, gap: 8 }, fileIcon: { width: 40, height: 48, borderRadius: 8, alignItems: 'center', justifyContent: 'center' }, title: { color: colors.text, fontSize: 13, fontWeight: '600' }, small: { color: colors.textSecondary, fontSize: 10, lineHeight: 16, fontVariant: ['tabular-nums'] }, action: { minHeight: 48, width: 44, alignItems: 'center', justifyContent: 'center' }, contact: { minHeight: 118 }, avatar: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: colors.secondary, backgroundColor: colors.glass, alignItems: 'center', justifyContent: 'center' }, profile: { minHeight: 44, marginTop: 6, borderRadius: 10, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' }, map: { height: 132, borderRadius: 10, overflow: 'hidden', backgroundColor: '#172538', alignItems: 'center', justifyContent: 'center', gap: 8 }, mapGrid: { position: 'absolute', width: '170%', height: 50, borderTopWidth: 12, borderBottomWidth: 3, borderColor: '#39445d', transform: [{ rotate: '-30deg' }] }, option: { height: 60, borderWidth: 1, borderColor: colors.border, borderRadius: 9, marginBottom: 5, paddingHorizontal: 8, paddingTop: 6, overflow: 'hidden', backgroundColor: colors.glass }, optionText: { flexDirection: 'row', gap: 6, alignItems: 'center', height: 30 }, bar: { height: 4, borderRadius: 3, backgroundColor: colors.border, marginTop: 3, marginRight: 28 }, count: { position: 'absolute', right: 7, bottom: 4, color: colors.textSecondary, fontSize: 9 } });
