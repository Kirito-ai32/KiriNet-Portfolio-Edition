import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, Text, View } from 'react-native';
import { adminAppearance, AdminAppearance } from '../../constants/theme';
import { useTranslation } from '../../localization';
import { GlassInput } from '../ui/primitives';
import { AdminAction, AdminPanel, adminStyles } from './AdminChrome';
import { StudioDialog, StudioMediaPreview, StudioThumbnail, studioErrorKey } from './StudioChrome';
import { StudioGallery } from './StudioGallery';
import { studioDate } from '../../services/updatesStudioContract';
import type { Publication, StudioKind } from '../../services/updatesStudioContract';
import type { StudioView, createUpdatesStudio } from '../../services/updatesStudio';

export function UpdatesStudio({ controller, view, back, appearance: a = adminAppearance }: {
  controller: ReturnType<typeof createUpdatesStudio>; view: StudioView; back: () => void; appearance?: AdminAppearance;
}) {
  const { t, locale } = useTranslation(), s = adminStyles(a);
  const [gallery, setGallery] = useState<'image' | 'video' | null>(null), [time, setTime] = useState(() => Date.now());
  useEffect(() => { if (!view.retryAt) return; const timer = setInterval(() => setTime(Date.now()), 1000); return () => clearInterval(timer); }, [view.retryAt]);
  const seconds = Math.max(0, Math.ceil((view.retryAt - time) / 1000));
  const kindKey = (kind: StudioKind) => `studio.${kind}` as const;
  const date = (row: Publication) => {
    const value = row.message?.timestamp || row.deleted_at;
    return value ? new Date(studioDate(value)).toLocaleString(locale === 'ru' ? 'ru-RU' : 'en-GB', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
  };
  const pending = view.busy || view.uncertain, draft = view.draft, row = view.detail, media = draft?.media;
  const title = view.screen === 'publications' ? 'studio.publications' : view.screen === 'details' ? 'studio.details' : view.screen === 'preview' ? 'studio.preview' : 'studio.editor';
  const select = (kind: 'image' | 'video') => Platform.OS === 'web' ? void controller.select(kind) : setGallery(kind);
  const showMedia = (r: Publication) => r.message?.media_url && r.message.message_type !== 'text' ? <StudioMediaPreview key={r.message_id}
    uri={r.message.media_url} poster={r.message.thumbnail_url} kind={r.message.message_type} width={r.message.image_width} height={r.message.image_height} duration={r.message.duration_ms} appearance={a} /> : null;
  return <View style={{ gap: a.sectionGap }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: a.gap }}>
      <View style={{ flex: 1, minWidth: 0 }}><Text accessibilityRole="header" style={s.title}>{t('studio.title')}</Text>
        <Text style={s.body}>{t('studio.channelName')}</Text><Text style={s.detail}>{t(title)}</Text></View>
      <AdminAction iconOnly title={t('studio.back')} icon="arrow-back-outline" onPress={back} appearance={a} />
    </View>
    {view.error && <AdminPanel appearance={a}><Text accessibilityRole="alert" style={[s.body, { color: a.error }]}>{t(studioErrorKey(view.error))}</Text></AdminPanel>}
    {view.uncertain && <AdminPanel appearance={a}>
      <Text accessibilityRole="alert" style={s.body}>{t('studio.pending')}</Text>
      {seconds > 0 && <Text accessibilityLiveRegion="polite" style={s.detail}>{t('studio.rate', { seconds })}</Text>}
      <AdminAction title={t('studio.retry')} busy={view.busy} disabled={seconds > 0} icon="refresh-outline" onPress={() => { void controller.retry(); }} appearance={a} />
    </AdminPanel>}
    {view.delivery && <AdminPanel appearance={a}><Text style={s.heading}>{t('studio.saved')}</Text>
      <Text accessibilityLiveRegion="polite" style={s.body}>{t(`studio.delivery.${view.delivery}`)}</Text><Text style={s.detail}>{t('studio.deliveryNote')}</Text></AdminPanel>}
    {view.screen === 'publications' && <>
      <AdminAction title={t('studio.new')} icon="add-outline" primary disabled={!view.channel || view.loading || view.busy} onPress={controller.create} appearance={a} />
      <AdminAction title={t('studio.refresh')} icon="refresh-outline" busy={view.loading} onPress={() => { void controller.load(); }} appearance={a} />
      {!view.loading && !view.error && !view.rows.length && <AdminPanel appearance={a}><Text style={s.heading}>{t('studio.empty')}</Text><Text style={s.body}>{t('studio.emptyBody')}</Text></AdminPanel>}
      {view.rows.map(item => <Pressable key={item.message_id} accessibilityRole="button" accessibilityLabel={`${t('studio.details')}: ${item.message?.content || t('studio.deleted')}`}
        onPress={() => { void controller.detail(item.message_id); }} style={{ minHeight: a.target }}>
        <AdminPanel appearance={a}><View style={{ flexDirection: 'row', alignItems: 'center', gap: a.gap }}>
          <StudioThumbnail uri={item.message?.thumbnail_url || (item.message?.message_type === 'image' ? item.message.media_url : null)} kind={item.message?.message_type} appearance={a} />
          <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={s.heading}>{item.message?.content.split('\n')[0] || t(item.state === 'deleted' ? 'studio.deleted' : kindKey(item.message!.message_type))}</Text>
            <Text style={s.detail}>{t(item.state === 'deleted' ? 'studio.deleted' : 'studio.published')}{' / '}{item.message ? t(kindKey(item.message.message_type)) + ' / ' : ''}{date(item)}</Text>
            {item.message?.content.includes('\n') && <Text numberOfLines={a.studio.maxPreviewLines} style={s.body}>{item.message.content.split('\n').slice(1).join('\n')}</Text>}
          </View></View></AdminPanel>
      </Pressable>)}
      {view.cursor && <AdminAction title={t('studio.more')} busy={view.loadingMore} disabled={view.loading} onPress={() => { void controller.load(true); }} appearance={a} />}
    </>}
    {view.loading && view.screen !== 'publications' && <ActivityIndicator accessibilityLabel={t('admin.checking')} color={a.accent} />}
    {view.error && view.screen === 'details' && !view.loading && !view.uncertain && !view.conflict && <AdminAction title={t('admin.retry')} onPress={() => { void controller.retryDetail(); }} appearance={a} />}
    {view.screen === 'details' && row && <AdminPanel appearance={a}>
      <Text style={s.heading}>{t(row.state === 'deleted' ? 'studio.deleted' : 'studio.published')}</Text><Text style={s.detail}>{date(row)}</Text>
      {showMedia(row)}{row.message && <Text selectable style={[s.body, { color: a.text, lineHeight: a.studio.contentLineHeight }]}>{row.message.content}</Text>}
      {row.state === 'published' && <><AdminAction title={t('studio.edit')} icon="create-outline" disabled={pending} onPress={controller.edit} appearance={a} />
        <AdminAction title={t('studio.delete')} icon="trash-outline" danger disabled={pending} onPress={controller.requestDelete} appearance={a} /></>}
    </AdminPanel>}
    {draft && (view.screen === 'editor' || view.screen === 'preview') && <AdminPanel appearance={a}>
      <Text accessibilityRole="header" style={s.heading}>{t(draft.target ? 'studio.edit' : 'studio.new')}</Text>
      {draft.target && row && showMedia(row)}
      {media && <><StudioMediaPreview key={media.uploadId} uri={media.uri} kind={media.kind} width={media.width} height={media.height} duration={media.duration} appearance={a} />
        <Text numberOfLines={2} style={s.detail}>{media.name}</Text>
        <Text accessibilityLiveRegion="polite" style={s.body}>{t(media.phase === 'ready' ? 'studio.ready' : media.phase === 'failed' ? 'studio.mediaError' : media.phase === 'uploading' ? media.progress === 1 ? 'studio.processing' : 'studio.uploading' : 'studio.selected')}
          {media.phase === 'uploading' && media.progress !== undefined ? ` ${Math.round(media.progress * 100)}%` : ''}</Text>
        {media.phase === 'uploading' ? <AdminAction title={t('studio.cancelUpload')} onPress={controller.cancelUpload} appearance={a} />
          : media.phase !== 'ready' && <AdminAction title={t(media.phase === 'failed' ? 'studio.retryUpload' : 'studio.upload')} disabled={pending} onPress={() => { void controller.upload(); }} appearance={a} />}
        <AdminAction title={t('studio.remove')} icon="close-outline" disabled={pending || media.phase === 'uploading'} onPress={controller.removeMedia} appearance={a} />
      </>}
      {view.screen === 'editor' ? <>
        <Text style={s.detail}>{t(draft.kind === 'text' ? 'studio.content' : 'studio.caption')}</Text>
        <GlassInput accessibilityLabel={t(draft.kind === 'text' ? 'studio.content' : 'studio.caption')} multiline value={draft.content}
          onChangeText={controller.setContent} editable={!pending && !view.conflict && !view.conflictMissing && media?.phase !== 'uploading'}
          maxLength={draft.kind === 'text' ? 10000 : 1000} textAlignVertical="top" autoCorrect={false}
          style={{ minHeight: a.studio.editorHeight, color: a.text, fontSize: a.body, lineHeight: a.studio.contentLineHeight, borderRadius: a.studio.previewRadius }} />
        <Text style={s.detail}>{t('studio.count', { count: draft.content.length, limit: draft.kind === 'text' ? 10000 : 1000 })}</Text>
        {!draft.target && <View style={{ gap: a.gap }}><AdminAction title={t('studio.photo')} icon="image-outline" disabled={pending || view.selecting || media?.phase === 'uploading'} onPress={() => select('image')} appearance={a} />
          <AdminAction title={t('studio.chooseVideo')} icon="videocam-outline" disabled={pending || view.selecting || media?.phase === 'uploading'} onPress={() => select('video')} appearance={a} /></View>}
        <AdminAction title={t('studio.preview')} icon="eye-outline" disabled={pending || !draft.content && !media || media?.phase === 'uploading'} onPress={controller.preview} appearance={a} />
      </> : <><Text style={s.body}>{draft.content}</Text><Text style={s.detail}>{t('studio.previewNote')}</Text></>}
      <AdminAction title={t(draft.target ? 'studio.save' : 'studio.publish')} primary busy={view.busy} disabled={!controller.canSubmit()} onPress={() => { void controller.submit(); }} appearance={a} />
      {!controller.canSubmit() && !pending && <Text style={s.detail}>{t('studio.invalid')}</Text>}
    </AdminPanel>}
    {(view.conflict || view.conflictMissing) && <AdminPanel appearance={a}>
      <Text accessibilityRole="alert" style={s.heading}>{t('studio.conflict')}</Text>
      {draft && <><Text style={s.detail}>{t('studio.yours')}</Text><Text selectable style={s.body}>{draft.content}</Text></>}
      <Text style={s.detail}>{t('studio.current')}</Text><Text selectable style={s.body}>{view.conflict?.message?.content || t(view.conflict?.state === 'deleted' ? 'studio.deleted' : 'studio.missing')}</Text>
      {view.conflict?.message && draft && <AdminAction title={t('studio.useLatest')} onPress={controller.useLatest} disabled={view.busy} appearance={a} />}
      {view.conflictMissing && <AdminAction title={t('studio.reloadCurrent')} onPress={() => { void controller.reloadConflict(); }} busy={view.busy} appearance={a} />}
    </AdminPanel>}
    {gallery && <StudioGallery appearance={a} kind={gallery} close={() => setGallery(null)} choose={asset => { controller.attach(asset); setGallery(null); }} />}
    {view.confirm && <StudioDialog appearance={a} title={t(view.confirm === 'delete' ? 'studio.deleteTitle' : 'studio.discardTitle')}
      body={t(view.confirm === 'delete' ? 'studio.deleteBody' : 'studio.discardBody')}
      identity={view.confirm === 'delete' ? row?.message?.content.slice(0, 160) || (row ? date(row) : '') : undefined}
      action={t(view.confirm === 'delete' ? 'studio.delete' : 'studio.discard')} cancel={controller.cancelConfirm}
      confirm={() => { if (view.confirm === 'delete') void controller.confirmDelete(); else controller.confirmDiscard(); }} />}
  </View>;
}
