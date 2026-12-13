import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import * as Library from 'expo-media-library/legacy';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { adminAppearance, AdminAppearance } from '../../constants/theme';
import { useTranslation } from '../../localization';
import { AdminAction, adminStyles } from './AdminChrome';
import type { StudioAsset } from '../../services/updatesStudio';

// In-app selection avoids backgrounding the administrative session for an Android picker Activity.
export function StudioGallery({ kind, choose, close, appearance: a = adminAppearance }: { kind: 'image' | 'video'; choose: (asset: StudioAsset) => void; close: () => void; appearance?: AdminAppearance }) {
  const { t } = useTranslation(), s = adminStyles(a), insets = useSafeAreaInsets();
  const [rows, setRows] = useState<Library.Asset[]>([]), [busy, setBusy] = useState(true), [error, setError] = useState<'permission' | 'media' | null>(null);
  const [cursor, setCursor] = useState<string | undefined>(), [more, setMore] = useState(false);
  const alive = useRef(true), lock = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const load = React.useCallback(async (after?: string) => {
    if (lock.current) return; lock.current = true; setBusy(true); setError(null);
    try {
      const permission = await Library.requestPermissionsAsync(false, [kind === 'image' ? 'photo' : 'video']);
      if (!permission.granted && permission.accessPrivileges !== 'limited') throw Object.assign(Error('Permission unavailable'), { permissionDenied: true });
      const page = await Library.getAssetsAsync({ first: 36, after, mediaType: kind === 'image' ? 'photo' : 'video', sortBy: [['creationTime', false]] });
      if (alive.current) { setRows(previous => after ? [...previous, ...page.assets.filter(asset => !previous.some(old => old.id === asset.id))] : page.assets); setCursor(page.endCursor); setMore(page.hasNextPage); }
    } catch (e) { if (alive.current) setError((e as { permissionDenied?: boolean })?.permissionDenied ? 'permission' : 'media'); }
    finally { lock.current = false; if (alive.current) setBusy(false); }
  }, [kind]);
  useEffect(() => { let current = true; void Promise.resolve().then(() => { if (current) void load(); }); return () => { current = false; }; }, [load]);
  const select = async (asset: Library.Asset) => {
    if (lock.current) return; lock.current = true; setBusy(true); setError(null);
    try {
      const info = await Library.getAssetInfoAsync(asset, { shouldDownloadFromNetwork: false });
      const uri = info.localUri || info.uri;
      if (!/^(file:|content:)/i.test(uri)) throw Error('Local media unavailable');
      if (alive.current) choose({ uri, kind, name: info.filename, width: info.width, height: info.height, duration: Math.round(info.duration * 1000) });
    } catch { if (alive.current) setError('media'); }
    finally { lock.current = false; if (alive.current) setBusy(false); }
  };
  return <Modal animationType="none" onRequestClose={close}>
    <View style={{ flex: 1, backgroundColor: a.background, paddingHorizontal: a.inset, paddingTop: insets.top + a.inset, paddingBottom: insets.bottom + a.inset, gap: a.gap }}>
      <Text accessibilityRole="header" style={s.title}>{t('studio.gallery')}</Text>
      <AdminAction title={t('studio.cancel')} onPress={close} />
      {busy && <ActivityIndicator color={a.accent} />}
      {error && <><Text accessibilityRole="alert" style={s.body}>{t(error === 'permission' ? 'studio.mediaPermission' : 'studio.mediaError')}</Text><AdminAction title={t('admin.retry')} onPress={() => { void load(); }} /></>}
      {!rows.length && !busy && <Text style={s.body}>{t('studio.galleryEmpty')}</Text>}
      <ScrollView showsVerticalScrollIndicator={false}><View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {rows.map(asset => <Pressable key={asset.id} disabled={busy} accessibilityRole="button" accessibilityLabel={asset.filename}
          onPress={() => { void select(asset); }} style={{ width: `${100 / a.studio.galleryColumns}%`, padding: a.gap / 2 }}>
          <Image source={{ uri: asset.uri }} style={{ width: '100%', aspectRatio: 1, minHeight: a.studio.galleryTile, borderRadius: a.studio.previewRadius }} contentFit="cover" cachePolicy="none" />
          <Text numberOfLines={1} style={s.detail}>{asset.filename}</Text>
        </Pressable>)}
      </View>{more && <AdminAction title={t('studio.galleryMore')} busy={busy} onPress={() => { void load(cursor); }} />}</ScrollView>
    </View>
  </Modal>;
}
