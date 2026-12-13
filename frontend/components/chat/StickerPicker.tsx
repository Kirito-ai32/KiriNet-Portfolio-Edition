import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import AsyncStorage from '../../portfolio/storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { api, ApiError, getFreshAccessToken } from '../../services/api';
import { useUserStore } from '../../stores/userStore';
import { parseStickerCatalog, rememberSticker, Sticker, stickerDraft, stickerKey, StickerPack, StickerPreferences, StickerPreferenceSession, toggleStickerFavorite } from '../../services/stickers';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { t, useTranslation, userError } from '../../localization';
import { colors, stickerAppearance as tokens } from '../../constants/theme';
import { ConceptPanel } from '../ui/ConceptPanel';
import { PrimaryButton } from '../ui/primitives';
import { StickerImage } from './StickerImage';
import { useInteractionBlocker } from '../../hooks/useInteractionBlocker';

type Props = { onClose(): void; onSend(draft: ReturnType<typeof stickerDraft>): void };
export function StickerPicker(props: Props) {
  useInteractionBlocker('modal');
  const owner = useUserStore(state => state.user?.id), revision = useUserStore(state => state.sessionRevision);
  return owner ? <PickerSession key={`${owner}:${revision}`} owner={owner} revision={revision} {...props} /> : null;
}
function PickerSession({ owner, revision, onClose, onSend }: Props & { owner: string; revision: number }) {
  const { locale } = useTranslation(), reduced = useReducedMotion(), { height } = useWindowDimensions(), insets = useSafeAreaInsets();
  const mounted = useRef(true), request = useRef(0), lock = useRef(false);
  const current = useCallback(() => useUserStore.getState().user?.id === owner && useUserStore.getState().sessionRevision === revision, [owner, revision]);
  const [session] = useState(() => new StickerPreferenceSession(owner, current, AsyncStorage));
  const [packs, setPacks] = useState<StickerPack[]>([]), [prefs, setPrefs] = useState<StickerPreferences>(session.value);
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState(''), [ready, setReady] = useState(false);
  const [tab, setTab] = useState<'mine' | 'all' | 'recent' | 'favorites'>('mine'), [packId, setPackId] = useState(''), [preview, setPreview] = useState<Sticker>();
  const alive = () => mounted.current && current();
  const load = useCallback(() => {
    const ticket = ++request.current;
    return Promise.all([getFreshAccessToken().then(token => api.getStickerPacks(token)).then(parseStickerCatalog), session.load()]).then(([catalog, preferences]) => {
      if (!mounted.current || !current() || ticket !== request.current) return;
      setPacks(catalog); setPrefs(preferences); setReady(true);
    }).catch(cause => {
      if (mounted.current && current() && ticket === request.current) setError(cause instanceof ApiError && cause.status === 404 ? t('stickers.backendRequired') : userError(cause, t('stickers.loadFailed')));
    }).finally(() => { if (mounted.current && current() && ticket === request.current) setLoading(false); });
  }, [session, current]);
  useEffect(() => { mounted.current = true; void load(); return () => { mounted.current = false; }; }, [load]);
  const update = async (change: (value: StickerPreferences) => StickerPreferences) => {
    if (lock.current || !ready || !alive()) return;
    lock.current = true; setBusy(true); setError('');
    try { const next = await session.update(change); if (alive()) setPrefs(next); }
    catch (cause) { if (alive()) setError(userError(cause, t('stickers.saveFailed'))); }
    finally { lock.current = false; if (alive()) setBusy(false); }
  };
  const send = async () => {
    if (!preview || !ready || lock.current || !alive()) return;
    lock.current = true; setBusy(true); setError('');
    try {
      // Record local usage before enqueue; a failed preference write does not leave an ambiguous send.
      const next = await session.update(value => rememberSticker(value, preview));
      if (!alive()) return;
      setPrefs(next); onSend(stickerDraft(preview)); onClose();
    } catch (cause) { if (alive()) setError(userError(cause, t('ui.couldNotSendTheMessage'))); }
    finally { lock.current = false; if (alive()) setBusy(false); }
  };
  const language = locale === 'ru' ? 'ru' : 'en';
  const index = new Map(packs.flatMap(pack => pack.stickers.map(row => [stickerKey(row), row] as const)));
  const refs = tab === 'favorites' ? prefs.favorites : tab === 'recent' ? prefs.recent : [];
  const available = refs.flatMap(ref => { const row = index.get(stickerKey(ref)); return row ? [row] : []; });
  const pack = packs.find(row => row.id === packId), rows = pack ? pack.stickers : available;
  const listed = tab === 'all' ? packs : packs.filter(row => prefs.installed.includes(row.id));
  const favorite = Boolean(preview && prefs.favorites.some(ref => stickerKey(ref) === stickerKey(preview)));
  return <Modal transparent visible animationType={reduced ? 'none' : 'slide'} onRequestClose={onClose} statusBarTranslucent>
    <View style={styles.overlay} testID="sticker-picker" accessibilityViewIsModal onAccessibilityEscape={onClose}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('ui.close')} />
      <ConceptPanel style={{ height: Math.max(220, Math.min(height * tokens.sheetRatio, height - insets.top - tokens.target)), maxWidth: tokens.maxWidth, width: '100%', alignSelf: 'center', padding: tokens.inset, paddingBottom: Math.max(tokens.inset, insets.bottom), gap: tokens.gap }}>
        <View style={styles.header}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={preview || pack ? t('ui.back') : t('ui.close')} style={styles.control} onPress={() => preview ? setPreview(undefined) : pack ? setPackId('') : onClose()}><Ionicons name={preview || pack ? 'arrow-back' : 'close'} color={colors.text} size={tokens.icon} /></TouchableOpacity>
          <Text style={styles.title}>{preview ? preview.label[language] : pack ? pack.title[language] : t('stickers.title')}</Text>
        </View>
        {!preview && <View style={styles.tabs}>{(['mine', 'all', 'recent', 'favorites'] as const).map(value => <TouchableOpacity key={value} accessibilityRole="tab" accessibilityState={{ selected: tab === value }} style={[styles.tab, tab === value && styles.selected]} onPress={() => { setTab(value); setPackId(''); }}><Text style={styles.label}>{t(`stickers.${value}`)}</Text></TouchableOpacity>)}</View>}
        {loading ? <View style={styles.center}><ActivityIndicator color={tokens.accent} /><Text style={styles.label}>{t('v2.loading')}</Text></View> : !ready ? <View style={styles.center}><Text accessibilityLiveRegion="polite" style={styles.detail}>{error}</Text><PrimaryButton onPress={() => { setLoading(true); setReady(false); setError(''); void load(); }}><Text style={styles.label}>{t('ui.retry')}</Text></PrimaryButton></View> : <>
          {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
          {preview ? <View style={[styles.center, { gap: tokens.inset }]}>
            <StickerImage reference={preview} size={tokens.preview} description={preview.label[language]} />
            <Text style={styles.detail}>{packs.find(row => row.id === preview.pack_id)?.title[language]}</Text>
            <TouchableOpacity accessibilityRole="button" accessibilityState={{ selected: favorite, disabled: busy }} disabled={busy} style={styles.action} onPress={() => { void update(value => toggleStickerFavorite(value, preview)); }}><Ionicons name={favorite ? 'star' : 'star-outline'} color={tokens.accent} size={tokens.icon} /><Text style={styles.label}>{t(favorite ? 'stickers.unfavorite' : 'stickers.favorite')}</Text></TouchableOpacity>
            <PrimaryButton style={styles.action} disabled={busy} accessibilityLabel={t('stickers.send')} onPress={() => { void send(); }}>{busy ? <ActivityIndicator color={colors.text} /> : <Text style={styles.label}>{t('stickers.send')}</Text>}</PrimaryButton>
          </View> : <ScrollView contentContainerStyle={{ gap: tokens.gap }}>
            {pack || tab === 'recent' || tab === 'favorites' ? <>
              <View style={styles.grid}>{rows.map(row => <TouchableOpacity key={stickerKey(row)} style={styles.tile} accessibilityRole="button" accessibilityLabel={row.label[language]} onPress={() => setPreview(row)}><View pointerEvents="none"><StickerImage reference={row} size={tokens.thumbnail} description={row.label[language]} /></View><Text numberOfLines={1} style={styles.detail}>{row.label[language]}</Text></TouchableOpacity>)}</View>
              {!rows.length && <Text style={styles.detail}>{t('stickers.empty')}</Text>}
              {refs.length > available.length && <Text style={styles.detail}>{t('stickers.unavailableEntries')}</Text>}
              {!pack && refs.length > 0 && <TouchableOpacity style={styles.action} accessibilityRole="button" disabled={busy} onPress={() => { void update(value => ({ ...value, [tab]: [] })); }}><Text style={styles.detail}>{t('stickers.clearList')}</Text></TouchableOpacity>}
            </> : <>
              {listed.map(row => { const installed = prefs.installed.includes(row.id); return <View key={row.id} style={styles.pack}>
                <TouchableOpacity style={styles.packContent} accessibilityRole="button" accessibilityLabel={row.title[language]} onPress={() => setPackId(row.id)}><View pointerEvents="none"><StickerImage reference={row.stickers.find(item => item.sticker_id === row.cover_sticker_id)} size={tokens.thumbnail} /></View><View style={{ flex: 1 }}><Text style={styles.label}>{row.title[language]}</Text><Text style={styles.detail}>{t('stickers.count', { count: row.stickers.length })}</Text></View></TouchableOpacity>
                <TouchableOpacity style={styles.control} accessibilityRole="button" accessibilityLabel={t(installed ? 'stickers.removePack' : 'stickers.installPack')} accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => { void update(value => ({ ...value, installed: installed ? value.installed.filter(item => item !== row.id) : [...value.installed, row.id] })); }}><Ionicons name={installed ? 'remove-circle-outline' : 'add-circle-outline'} color={tokens.accent} size={tokens.icon} /></TouchableOpacity>
              </View>; })}
              {!listed.length && <View style={styles.center}><Text style={styles.detail}>{t('stickers.empty')}</Text><TouchableOpacity style={styles.action} accessibilityRole="button" onPress={() => setTab('all')}><Text style={styles.label}>{t('stickers.browse')}</Text></TouchableOpacity></View>}
            </>}
          </ScrollView>}
        </>}
      </ConceptPanel>
    </View>
  </Modal>;
}
const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: tokens.scrim },
  header: { flexDirection: 'row', alignItems: 'center', gap: tokens.gap },
  control: { width: tokens.target, height: tokens.target, justifyContent: 'center', alignItems: 'center' },
  title: { flex: 1, color: colors.text, fontSize: tokens.title, fontWeight: '600' },
  label: { color: colors.text, fontSize: tokens.body }, detail: { color: colors.textSecondary, fontSize: tokens.label },
  error: { color: colors.error, fontSize: tokens.label },
  tabs: { flexDirection: 'row', gap: 4 }, tab: { flex: 1, minHeight: tokens.target, alignItems: 'center', justifyContent: 'center', borderRadius: tokens.radius },
  selected: { backgroundColor: tokens.selected }, center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: tokens.gap },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.gap }, tile: { width: tokens.thumbnail + tokens.gap, alignItems: 'center', gap: tokens.gap },
  action: { minHeight: tokens.target, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: tokens.gap, paddingHorizontal: tokens.inset },
  pack: { flexDirection: 'row', alignItems: 'center', gap: tokens.gap, backgroundColor: tokens.surface, borderWidth: 1, borderColor: tokens.border, borderRadius: tokens.radius },
  packContent: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: tokens.gap, padding: tokens.gap },
});
