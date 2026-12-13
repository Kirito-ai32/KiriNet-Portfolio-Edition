import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import * as Crypto from 'expo-crypto';
import * as Picker from 'expo-image-picker';
import * as Documents from 'expo-document-picker';
import * as Location from 'expo-location';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File } from 'expo-file-system';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../services/api';
import { sessionGuard } from '../../services/functionalChat';
import { pollValidation } from '../../services/androidIntegration';
import { useUserStore } from '../../stores/userStore';
import { preparePhoto } from '../../services/photoPicker';
import { CircleRecorder } from './CircleRecorder';
import { VideoBubble } from './VideoBubble';
import { Image } from 'expo-image';
import { GlassSurface } from '../ui/primitives';
import { mediaName, mediaSize } from '../../services/mediaPresentation';
import { colors } from '../../constants/theme';
import { t, useTranslation, userError } from '../../localization';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useInteractionBlocker } from '../../hooks/useInteractionBlocker';

export type AttachmentDraft = { client_id?: string; message_type: 'video' | 'video_circle' | 'file' | 'music' | 'contact' | 'location' | 'poll' | 'image'; media_url?: string; attachment?: Record<string, any>; content: string; image_width?: number; image_height?: number; duration_ms?: number };
export type AttachmentKind = AttachmentDraft['message_type'] | 'camera';
type SelectedMedia = AttachmentDraft & { client_id: string; phase: 'processing' | 'ready' | 'failed'; asset?: Picker.ImagePickerAsset; error?: string };
const MAX_SELECTION = 10;
export function AttachmentComposer({ kind, onClose, onSend }: { kind: AttachmentKind; onClose: () => void; onSend: (drafts: AttachmentDraft[]) => void }) {
  useTranslation();
  useInteractionBlocker('modal');
  const reduced = useReducedMotion();
  const [draft, setDraft] = useState<AttachmentDraft | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [media, setMedia] = useState<SelectedMedia[]>([]), [index, setIndex] = useState(0);
  const [caption, setCaption] = useState(''), [options, setOptions] = useState([{ id: 0, value: '' }, { id: 1, value: '' }]), [query, setQuery] = useState(''), [people, setPeople] = useState<any[]>([]);
  const attemptedMedia = useRef(new Set<string>());
  const optionId = useRef(2), attempt = useRef<{ key: string; id: string } | null>(null), sendingRef = useRef(false);
  const [sending, setSending] = useState(false);
  const [circle, setCircle] = useState(kind === 'video_circle');
  const alive = useRef(true), lock = useRef(false), current = useRef(sessionGuard());
  const captured = useRef({ uri: '' });
  const insets = useSafeAreaInsets(), viewport = useWindowDimensions();
  const selected = media[Math.min(index, media.length - 1)];
  const rows = useRef(media); rows.current = media;
  useEffect(() => {
    alive.current = true;
    const owned = captured.current;
    return () => { alive.current = false; if (owned.uri) { const file = new File(owned.uri); if (file.exists) file.delete(); owned.uri = ''; } };
  }, []);
  const processPhoto = async (row: SelectedMedia) => {
    try {
      const photo = await preparePhoto(row.asset!);
      if (alive.current && current.current()) setMedia(previous => previous.map(item => item.client_id === row.client_id ? { ...item, media_url: photo.uri, image_width: photo.width, image_height: photo.height, phase: 'ready', error: undefined } : item));
    } catch (e) { if (alive.current && current.current()) setMedia(previous => previous.map(item => item.client_id === row.client_id ? { ...item, phase: 'failed', error: userError(e) } : item)); }
  };
  const prepare = async (add = false) => {
    if (lock.current || sendingRef.current) return; lock.current = true; setBusy(true); setError('');
    try {
      if (kind === 'location') {
        if (!(await Location.requestForegroundPermissionsAsync()).granted) throw new Error(t('functional.locationPermission'));
        const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (alive.current && current.current()) setDraft({ message_type: 'location', content: '', attachment: { latitude: position.coords.latitude, longitude: position.coords.longitude } });
      } else if (kind === 'video' || kind === 'image' || kind === 'camera') {
        if (kind === 'camera' && !(await Picker.requestCameraPermissionsAsync()).granted) throw new Error(t('functional.cameraPermission'));
        const result = kind === 'camera' ? await Picker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85 }) : await Picker.launchImageLibraryAsync({ mediaTypes: kind === 'video' ? ['videos'] : ['images'], videoMaxDuration: 600, allowsMultipleSelection: true, selectionLimit: MAX_SELECTION - (add ? rows.current.length : 0), quality: 1, base64: false, exif: false });
        if (result.canceled || !alive.current || !current.current()) return;
        const prepared: SelectedMedia[] = result.assets.slice(0, MAX_SELECTION - (add ? rows.current.length : 0)).map(asset => ({ client_id: Crypto.randomUUID(), message_type: asset.type === 'video' ? 'video' : 'image', content: '', media_url: asset.uri, image_width: asset.width, image_height: asset.height, duration_ms: asset.duration || undefined, attachment: { file_name: asset.fileName || (kind === 'video' ? 'video.mp4' : 'photo.jpg'), original_filename: asset.fileName || undefined, file_size: asset.fileSize, mime_type: asset.mimeType }, phase: asset.type === 'video' ? 'ready' : 'processing', asset }));
        for (const row of prepared) if ((row.attachment?.file_size || 0) > (row.message_type === 'image' ? 10 : 50) * 1024 * 1024 || (row.duration_ms || 0) > 600000) { row.phase = 'failed'; row.error = t(row.message_type === 'image' ? 'functional.fileHint' : 'functional.videoLimits'); }
        setIndex(add ? rows.current.length : 0); setMedia(previous => add ? [...previous, ...prepared] : prepared);
        // Preview exists before image conversion. Process sequentially without blocking controls.
        for (const row of prepared) if (row.phase === 'processing') await processPhoto(row);
      } else if (kind === 'file' || kind === 'music') {
        const result = await Documents.getDocumentAsync({ type: kind === 'music' ? 'audio/*' : ['application/pdf', 'text/plain', 'application/zip', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'], copyToCacheDirectory: true });
        if (result.canceled) return;
        const asset = result.assets[0]; if ((asset.size || 0) > 50 * 1024 * 1024) throw new Error(t('functional.fileHint'));
        if (alive.current && current.current()) setDraft({ message_type: kind, content: '', media_url: asset.uri, attachment: { file_name: asset.name, original_filename: asset.name, mime_type: asset.mimeType, file_size: asset.size } });
      }
    } catch(e) { if (alive.current && current.current()) setError(userError(e, t('functional.mediaError'))); }
    finally { lock.current = false; if (alive.current) setBusy(false); }
  };
  useEffect(() => {
    if (kind !== 'contact' || query.trim().length < 2) return;
    let active = true; const timer = setTimeout(async () => {
      setBusy(true);
      try { const token = useUserStore.getState().getAccessToken(); if (token) { const result = await api.searchUsers(token, query.trim()); if (active && current.current()) setPeople(result); } }
      catch(e) { if (active) setError(userError(e)); } finally { if (active) setBusy(false); }
    }, 350);
    return () => { active = false; clearTimeout(timer); };
  }, [query, kind]);
  const poll = pollValidation(caption, options.map(option => option.value));
  const valid = kind === 'poll' ? !poll.error : media.length ? media.every(row => row.phase === 'ready') : Boolean(draft);
  const closeCircle = React.useCallback(() => setCircle(false), []);
  const send = () => {
    if (!valid || busy || sendingRef.current || !current.current()) return;
    const data: AttachmentDraft = kind === 'poll' ? { message_type: 'poll', content: caption.trim(), attachment: { options: poll.options } } : { ...draft!, content: caption.trim() };
    const key = JSON.stringify(data);
    if (attempt.current?.key !== key) attempt.current = { key, id: Crypto.randomUUID() };
    sendingRef.current = true; setSending(true); setError('');
    try {
      onSend(media.length ? media.map(row => ({ client_id: row.client_id, message_type: row.message_type, media_url: row.media_url, attachment: row.attachment, image_width: row.image_width, image_height: row.image_height, duration_ms: row.duration_ms, content: caption.trim() })) : [{ ...data, client_id: attempt.current.id }]);
      // Transfer captured-file ownership before unmount; the app outbox stages it privately.
      captured.current.uri = '';
      if (alive.current && current.current()) onClose();
    } catch(e) { if (alive.current && current.current()) setError(userError(e, t('ui.couldNotSendTheMessage'))); }
    finally { sendingRef.current = false; if (alive.current) setSending(false); }
  };
  const rotate = async () => {
    if (!selected || selected.message_type !== 'image' || busy || sending) return;
    setBusy(true); const context = ImageManipulator.manipulate(selected.media_url!); context.rotate(90);
    let image: Awaited<ReturnType<typeof context.renderAsync>> | undefined;
    try { image = await context.renderAsync(); const result = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.88 }); if (alive.current && current.current()) setMedia(previous => previous.map(row => row.client_id === selected.client_id ? { ...row, client_id: Crypto.randomUUID(), media_url: result.uri, image_width: result.width, image_height: result.height } : row)); }
    catch(e) { if (alive.current) setError(userError(e)); } finally { image?.release(); context.release(); if (alive.current) setBusy(false); }
  };
  if (circle) return <CircleRecorder onClose={closeCircle} onRecorded={uri => {
    if (captured.current.uri) { const file = new File(captured.current.uri); if (file.exists) file.delete(); }
    captured.current.uri = uri; setDraft({ message_type: 'video_circle', content: '', media_url: uri, attachment: { file_name: 'circle.mp4', mime_type: 'video/mp4' } }); setCircle(false);
  }} />;
  const preview = selected || draft;
  const previewHeight = Math.min(320, viewport.height * 0.36);
  return <Modal transparent statusBarTranslucent navigationBarTranslucent onRequestClose={() => { if (!sendingRef.current) onClose(); }} animationType={reduced ? 'none' : 'slide'}><KeyboardAvoidingView behavior="height" style={styles.overlay}>
    <Pressable style={styles.scrim} onPress={() => { if (!sendingRef.current) onClose(); }} accessibilityLabel={t('functional.cancel')} />
    <GlassSurface style={[styles.sheet, { maxHeight: viewport.height - insets.top - 24, marginBottom: Math.max(insets.bottom, 10) }]}>
      <View style={styles.handle} /><View style={styles.heading}><TouchableOpacity disabled={sending} style={styles.iconButton} onPress={onClose} accessibilityLabel={t('functional.cancel')}><Ionicons name="close" color={colors.text} size={22} /></TouchableOpacity><Text style={styles.title}>{t(media.length > 1 ? 'media.selection' : 'v2.attachments', { count: media.length })}</Text><Text style={styles.small}>{media.length ? `${Math.min(index + 1, media.length)} / ${media.length}` : ''}</Text></View>
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        {preview?.media_url && ['image', 'video', 'video_circle'].includes(preview.message_type) && <View style={[styles.preview, { height: previewHeight }]}>
          {preview.message_type === 'image' ? <Image source={{ uri: preview.media_url }} style={StyleSheet.absoluteFill} contentFit="contain" /> : <VideoBubble key={selected?.client_id || preview.media_url} uri={preview.media_url} circle={preview.message_type === 'video_circle'} width={preview.image_width} height={preview.image_height} durationMs={preview.duration_ms} disabled={sending} preview />}
          {selected?.phase === 'processing' && <View style={styles.processing}><ActivityIndicator color={colors.secondary} /><Text style={styles.small}>{t('media.processing')}</Text></View>}
          {selected?.phase === 'failed' && <View style={styles.processing}><Text style={styles.error}>{selected.error}</Text><TouchableOpacity style={styles.iconButton} onPress={() => { if (selected.asset && selected.message_type === 'image') { setMedia(previous => previous.map(row => row === selected ? { ...row, phase: 'processing' } : row)); void processPhoto(selected); } else void prepare(); }}><Text style={styles.title}>{t(selected.message_type === 'image' ? 'functional.retry' : 'media.change')}</Text></TouchableOpacity></View>}
        </View>}
        {!!media.length && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbnails}>{media.map((row, position) => <View key={row.client_id} style={styles.thumbWrap}><TouchableOpacity disabled={sending} onPress={() => setIndex(position)} style={[styles.thumb, position === index && { borderColor: colors.secondary }]} accessibilityLabel={`${position + 1}`}>
          {row.message_type === 'image' ? <Image source={{ uri: row.media_url }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <><Ionicons name="film" color={colors.secondary} size={24} /><Text style={styles.small}>{row.duration_ms ? Math.round(row.duration_ms / 1000) + 's' : 'VIDEO'}</Text></>}
        </TouchableOpacity><TouchableOpacity disabled={sending} style={styles.remove} hitSlop={8} accessibilityLabel={t('media.remove')} onPress={() => { setMedia(previous => previous.filter(item => item.client_id !== row.client_id)); setIndex(0); }}><Ionicons name="close-circle" size={20} color={colors.secondary} /></TouchableOpacity></View>)}<TouchableOpacity disabled={busy || sending || media.length >= MAX_SELECTION} onPress={() => { void prepare(true); }} accessibilityLabel={t('media.addMore')} style={styles.thumb}><Ionicons name="add" size={24} color={colors.secondary} /></TouchableOpacity></ScrollView>}
        {preview?.attachment?.file_name && !media.length && <View style={styles.document}><Ionicons name={kind === 'music' ? 'musical-notes' : 'document'} color={colors.secondary} size={34} /><View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={2} style={styles.title}>{mediaName(preview.attachment)}</Text><Text style={styles.small}>{mediaSize(preview.attachment.file_size)}</Text></View></View>}
        {preview?.message_type === 'location' && <Text style={styles.title}>{preview.attachment?.latitude.toFixed(5)}, {preview.attachment?.longitude.toFixed(5)}</Text>}
        {kind === 'contact' && <><TextInput editable={!sending} value={query} onChangeText={value => { setQuery(value); setPeople([]); }} placeholder={t('ui.searchUsers')} placeholderTextColor={colors.textSecondary} accessibilityLabel={t('ui.searchUsers')} style={styles.input} />{people.map(person => <TouchableOpacity disabled={sending} key={person.id} accessibilityRole="button" accessibilityLabel={person.nickname} style={styles.person} onPress={() => setDraft({ message_type: 'contact', content: '', attachment: { user_id: person.id, nickname: person.nickname } })}><Ionicons name="person-circle" color={colors.secondary} size={30} /><Text style={{ color: draft?.attachment?.user_id === person.id ? colors.primary : colors.text }}>{person.nickname}</Text></TouchableOpacity>)}{query.length >= 2 && !busy && !people.length && <Text style={styles.small}>{t('ui.nothingFound')}</Text>}</>}
        {['image', 'video', 'file', 'music', 'camera', 'location'].includes(kind) && <TouchableOpacity disabled={busy || sending} style={styles.choose} onPress={() => { void prepare(); }}><Ionicons name="add-circle-outline" size={20} color={colors.secondary} /><Text style={styles.title}>{t(preview ? 'media.change' : error ? 'functional.retry' : 'functional.choose')}</Text>{busy && <ActivityIndicator color={colors.secondary} />}</TouchableOpacity>}
        {kind === 'video_circle' && <TouchableOpacity disabled={sending} style={styles.choose} onPress={() => setCircle(true)}><Ionicons name="videocam" size={20} color={colors.secondary} /><Text style={styles.title}>{t('functional.record')}</Text></TouchableOpacity>}
        <TextInput editable={!sending && !media.some(row => attemptedMedia.current.has(row.client_id))} value={caption} onChangeText={setCaption} maxLength={kind === 'poll' ? 500 : 1000} multiline placeholder={t(kind === 'poll' ? 'functional.question' : 'functional.caption')} accessibilityLabel={t(kind === 'poll' ? 'functional.question' : 'functional.caption')} placeholderTextColor={colors.textSecondary} style={styles.input} />
        {kind === 'poll' && <>{options.map((option, position) => <View key={option.id} style={styles.option}><TextInput editable={!sending} value={option.value} onChangeText={value => setOptions(previous => previous.map(row => row.id === option.id ? { ...row, value } : row))} maxLength={100} placeholder={t('hotfix.option', { count: position + 1 })} accessibilityLabel={t('hotfix.option', { count: position + 1 })} placeholderTextColor={colors.textSecondary} style={[styles.input, { flex: 1 }]} />{options.length > 2 && <TouchableOpacity disabled={sending} accessibilityRole="button" accessibilityLabel={t('hotfix.removeOption', { count: position + 1 })} style={styles.iconButton} onPress={() => setOptions(previous => previous.filter(row => row.id !== option.id))}><Ionicons name="remove-circle-outline" size={22} color={colors.error} /></TouchableOpacity>}</View>)}<TouchableOpacity disabled={sending || options.length >= 10} accessibilityRole="button" accessibilityLabel={t('hotfix.addOption')} style={styles.choose} onPress={() => { const id = optionId.current++; setOptions(previous => [...previous, { id, value: '' }]); }}><Text style={styles.title}>{t('hotfix.addOption')}</Text></TouchableOpacity>{poll.error && <Text accessibilityLiveRegion="polite" style={styles.small}>{t(poll.error === 'duplicates' ? 'hotfix.duplicateOptions' : poll.error === 'question' ? 'hotfix.questionRequired' : 'hotfix.optionsRequired')}</Text>}</>}
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </ScrollView>
      <View style={styles.toolbar}>{selected?.message_type === 'image' && <TouchableOpacity disabled={busy || sending || selected.phase !== 'ready'} style={styles.iconButton} onPress={() => { void rotate(); }} accessibilityLabel={t('media.rotate')}><Ionicons name="sync-outline" size={22} color={colors.secondary} /></TouchableOpacity>}<Text style={[styles.small, { flex: 1 }]}>{sending ? t('hotfix.sending') : selected?.phase === 'processing' ? t('media.processing') : valid ? t('media.ready') : ''}</Text><TouchableOpacity accessibilityRole="button" accessibilityLabel={t('functional.send')} disabled={!valid || busy || sending} style={[styles.send, { opacity: valid && !busy && !sending ? 1 : 0.4 }]} onPress={() => { void send(); }}>{sending ? <ActivityIndicator color={colors.text} /> : <Ionicons name="send" size={22} color={colors.text} />}</TouchableOpacity></View>
    </GlassSurface>
  </KeyboardAvoidingView></Modal>;
}
const styles = StyleSheet.create({ overlay: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 10 }, scrim: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim }, sheet: { paddingHorizontal: 12, borderRadius: 24, width: '100%', maxWidth: 540, alignSelf: 'center', borderColor: colors.secondary }, handle: { alignSelf: 'center', width: 32, height: 3, borderRadius: 3, backgroundColor: colors.secondary, marginTop: 8 }, heading: { flexDirection: 'row', alignItems: 'center', height: 48, gap: 8 }, title: { color: colors.text, fontSize: 13, fontWeight: '600', flexShrink: 1 }, small: { color: colors.textSecondary, fontSize: 11 }, content: { gap: 10, paddingBottom: 8 }, input: { minHeight: 44, maxHeight: 110, color: colors.text, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 10, fontSize: 13 }, iconButton: { minWidth: 44, minHeight: 48, alignItems: 'center', justifyContent: 'center' }, choose: { minHeight: 44, flexDirection: 'row', gap: 8, alignItems: 'center', paddingHorizontal: 6 }, preview: { backgroundColor: colors.background, borderRadius: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, processing: { ...StyleSheet.absoluteFill, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.glass, padding: 12, gap: 8 }, thumbnails: { gap: 8, paddingTop: 4, paddingRight: 8 }, thumbWrap: { width: 54 }, thumb: { width: 54, height: 58, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.glass, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, remove: { position: 'absolute', right: -5, top: -6 }, document: { flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 76 }, person: { minHeight: 48, gap: 8, flexDirection: 'row', alignItems: 'center' }, option: { flexDirection: 'row', alignItems: 'center', gap: 4 }, error: { color: colors.error, fontSize: 12 }, toolbar: { height: 62, gap: 10, flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.border }, send: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.primaryDeep, borderWidth: 1, borderColor: colors.secondary, alignItems: 'center', justifyContent: 'center' } });
