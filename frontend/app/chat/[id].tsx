import { BlurTargetView } from 'expo-blur';
import { Backdrop } from '../../components/ui/Backdrop';
import { changeChatControl, mergeChatControl, sessionGuard, toggleSelection, mediaPlayback } from '../../services/functionalChat';
import { saveChatMedia } from '../../services/saveMedia';
import { AttachmentComposer, AttachmentDraft, AttachmentKind } from '../../components/chat/AttachmentComposer';
import { StickerPicker } from '../../components/chat/StickerPicker';
import { StickerImage } from '../../components/chat/StickerImage';
import { stickerDraft } from '../../services/stickers';
import { distanceFromLatest, HISTORY_PAGE_SIZE, newestFirst, refreshHistoryWindow, historyPageIsOlder } from '../../services/androidIntegration';
import { AudioMessagePlayer } from '../../components/chat/AudioMessagePlayer';
import { FileMessage, ContactMessage, LocationMessage, PollMessage } from '../../components/chat/MediaCards';
import { audioSession } from '../../services/audioSession';
import { useInteractionBlocker } from '../../hooks/useInteractionBlocker';
import { messageOutbox } from '../../services/messageOutbox';
import { OutboxMessage } from '../../services/outboxCore';
import { MessagingRestrictionNotice } from '../../components/chat/MessagingRestrictionNotice';
import type { MessagingDenial } from '../../services/messagingRestriction';
import { dateLabel, DateRow, historyFeed, textLinks, senderLabels, latestControlVisible } from '../../services/historyPresentation';
import { ensureTargetHistory, MessageNavigator } from '../../services/messageNavigation';
import { LatestControl, PinnedMessageBar, SenderLabel, messageChrome } from '../../components/chat/MessageChrome';
import { SwipeReply } from '../../components/chat/SwipeReply';
import { VideoBubble } from '../../components/chat/VideoBubble';
import { ActionsSheet } from '../../components/ui/ActionsSheet';
import { GlassSurface, MessageSurface, ui } from '../../components/ui/primitives';
import { useAppearanceStore } from '../../stores/appearanceStore';
import { wallpaperFor, bubbleStyleFor } from '../../services/appearance';
import { resolveBubbleAppearance } from '../../services/bubbleAppearance';
import { t, useTranslation, userError, translateUiText } from '../../localization';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Keyboard,
  Linking,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { api, ApiError } from '../../services/api';
import { socketService } from '../../services/socket';
import { resolveMediaUrl } from '../../services/media';
import { isMessageDeleted, mergeMessage, rememberDeletion, messageKey, reconcileHistory } from '../../services/messageState';
import { getComposerSize, MessageAction, MessageAnchor } from '../../services/chatUx';
import { ComposerSafeArea } from '../../components/chat/ComposerSafeArea';
import { MessageContextMenu } from '../../components/chat/MessageContextMenu';
import { ReplyReference } from '../../components/chat/ReplyReference';
import { MessageReactions } from '../../components/chat/MessageReactions';
import { ImageBubble } from '../../components/chat/ImageBubble';
import { ImageViewer } from '../../components/chat/ImageViewer';
import { Image as PreviewImage } from 'expo-image';
import { ImagePhase, PreparedPhoto } from '../../services/imageMessages';
import { markReplyUnavailable, MessageInteractions, normalizeInteractions, ReactionEmoji, replyPreview, ReplyPreview } from '../../services/messageInteractions';
import { useUserStore } from '../../stores/userStore';
import { borderRadius, colors, fonts, spacing, chatAppearance, channelAppearance, stickerAppearance } from '../../constants/theme';
import { ReactionQueue, optimisticReaction } from '../../services/optimisticReactions';
import { RefreshQueue } from '../../services/refreshQueue';
import { utcTime } from '../../services/conversationState';
import { HistoryScope, validateHistoryPage, confirmEmptyHistory } from '../../services/historySafety';
import { historyCache } from '../../services/historyCache';
import { ReadingPosition, fallbackAnchor } from '../../services/historyCacheCore';
import { ReadingIntent, restoredOffset } from '../../services/readingPosition';
import { mediaSession, playableMessage } from '../../services/mediaSession';
import { circleSession } from '../../services/circleSession';
import { updatesPolicy, conversationActions, UPDATES_ID, UPDATES_NAME, ReleaseMetadata } from '../../services/officialUpdates';
import { useReportAvailability, UpdatesInfo } from '../../components/reports/ReportFlow';
import { userReports } from '../../stores/userReportsStore';
import { reportableMessage } from '../../services/userReports';
import { ChannelAvatar, ChannelLabel, ChannelReadOnlyFooter, ReleaseMetadataCard } from '../../components/chat/OfficialChannel';

type MessageStatus = 'sending' | 'sent' | 'failed';
type MessageType = AttachmentDraft['message_type'] | 'text' | 'voice' | 'sticker';

type ChatMessage = MessageInteractions & {
  id: string;
  client_id?: string;
  conversation_id: string;
  sender_id: string;
  sender_nickname: string;
  sender_avatar?: string;
  content: string;
  message_type?: MessageType;
  media_url?: string;
  thumbnail_url?: string;
  image_width?: number;
  image_height?: number;
  image_phase?: ImagePhase;
  attachment?: Record<string, any>;
  release?: ReleaseMetadata | null;
  release_id?: string | null;
  expires_at?: string;
  duration_ms?: number;
  timestamp: string;
  row_key?: string;
  sort_timestamp?: string;
  layout_width?: number; layout_height?: number;
  upload_phase?: OutboxMessage['upload_phase'];
  outbox_error?: string;
  messaging_denial?: MessagingDenial;
  upload_progress?: number;
  is_read?: boolean;
  read_by?: string[];
  status: MessageStatus;
};


const createClientId = (): string => {
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.randomUUID === 'function'
  ) {
    return globalThis.crypto.randomUUID();
  }

  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    const value = char === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
};

const getMessageDate = (timestamp?: string): number => {
  if (!timestamp) {
    return 0;
  }

  const value = utcTime(timestamp);
  return Number.isFinite(value) ? value : 0;
};

const formatDuration = (durationMs?: number): string => {
  const totalSeconds = Math.max(0, Math.round((durationMs || 0) / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
};

const normalizeMessage = (raw: any): ChatMessage => ({
  ...normalizeInteractions(raw || {}),
  id:
    typeof raw?.id === 'string' && raw.id.length > 0
      ? raw.id
      : `local-${raw?.client_id ?? createClientId()}`,
  client_id: raw?.client_id,
  row_key: raw?.row_key || raw?.client_id || raw?.id,
  sort_timestamp: raw?.sort_timestamp || raw?.timestamp,
  layout_width: raw?.layout_width || raw?.image_width || 4,
  layout_height: raw?.layout_height || raw?.image_height || 3,
  conversation_id: raw?.conversation_id ?? '',
  sender_id: raw?.sender_id ?? '',
  sender_nickname: raw?.sender_nickname ?? '',
  sender_avatar: raw?.sender_avatar,
  content: raw?.content ?? '',
  message_type: ['voice', 'image', 'video', 'video_circle', 'file', 'music', 'contact', 'location', 'poll', 'sticker'].includes(raw?.message_type) ? raw.message_type : 'text',
  attachment: raw?.attachment, release: raw?.release, release_id: raw?.release_id, expires_at: raw?.expires_at,
  media_url: raw?.media_url,
  thumbnail_url: raw?.thumbnail_url,
  image_width: typeof raw?.image_width === 'number' ? raw.image_width : undefined,
  image_height: typeof raw?.image_height === 'number' ? raw.image_height : undefined,
  image_phase: raw?.image_phase,
  duration_ms:
    typeof raw?.duration_ms === 'number' && Number.isFinite(raw.duration_ms)
      ? raw.duration_ms
      : undefined,
  timestamp:
    typeof raw?.timestamp === 'string' && raw.timestamp.length > 0
      ? raw.timestamp
      : new Date().toISOString(),
  is_read: Boolean(raw?.is_read),
  read_by: Array.isArray(raw?.read_by) ? raw.read_by : [],
  status:
    raw?.status === 'sending' || raw?.status === 'failed' ? raw.status : 'sent',
});

type RowProps = {
  reactEnabled: boolean;
  visual: typeof chatAppearance;
  official: boolean;
  item: ChatMessage; avatar?: string; own: boolean; showSender: boolean; selected: boolean; highlighted: boolean; read: boolean; voiceDisabled: boolean; playbackVisible: boolean; visibilityEpoch: number;
  onLayout: (id: string) => void;
  bubbleRefs: React.RefObject<Map<string, View>>;
  onMenu: (item: ChatMessage) => void; onRetry: (item: ChatMessage) => void; onReply: (item: ChatMessage) => void;
  onReaction: (item: ChatMessage, emoji: ReactionEmoji) => void; onOriginal: (id: string) => void; onOpen: (id: string) => void; onSelect?: (id: string) => void; onProfile: (id: string) => void; onVote: (item: ChatMessage, option: number) => void;
};
const MemoMessageRow = React.memo(function MemoMessageRow({ reactEnabled, visual, official, item, avatar, own, showSender, selected, highlighted, read, voiceDisabled, playbackVisible, visibilityEpoch, bubbleRefs, onLayout, onMenu, onRetry, onReply, onReaction, onOriginal, onOpen, onSelect, onProfile, onVote }: RowProps) {
  const { locale } = useTranslation();
  const playbackSource = playableMessage({ ...item, sender_avatar: item.sender_avatar || avatar });
  const lastTap = useRef(0);
  const renderOwnStatus = () => {
    const phase = item.upload_phase || (item.image_phase === 'uploading' ? 'uploading' : undefined);
    const phaseKey = phase && ({ queued: 'pass3.queued', staging: 'pass3.preparing', uploading: 'media.uploading', processing: 'pass3.waitingServer', creating: 'pass3.confirming', ready: 'media.ready', interrupted: 'pass3.interrupted', cancelled: 'pass3.cancelled' } as const)[phase];
    const label = item.status === 'failed' ? t('functional.retry') : item.status === 'sending' ? phaseKey ? t(phaseKey) : t('ui.sending') : '';
    return <TouchableOpacity disabled={item.status === 'sent'} onPress={() => item.status === 'sending' && item.client_id ? messageOutbox.cancel(item.client_id) : onRetry(item)} hitSlop={{ top: 12, bottom: 12 }} style={{ width: 74, height: 24, flexDirection: 'row', gap: 4, alignItems: 'center', justifyContent: 'flex-start' }} accessibilityRole="button" accessibilityLabel={t(item.status === 'failed' ? 'ui.retry' : item.status === 'sending' ? 'pass3.cancelSend' : read ? 'ui.read' : 'ui.delivered')} accessibilityHint={item.outbox_error}>
      {item.status === 'sending' ? <ActivityIndicator size="small" color={colors.secondary} /> : <Ionicons name={item.status === 'failed' ? 'refresh' : read ? 'checkmark-done' : 'checkmark'} size={14} color={item.status === 'failed' ? colors.error : read ? colors.secondary : colors.textSecondary} />}
      {label ? <Text numberOfLines={2} style={{ width: 48, color: item.status === 'failed' ? colors.error : colors.textSecondary, fontSize: 9, lineHeight: 11 }}>{label}{item.status === 'sending' && item.upload_progress !== undefined ? ' ' + Math.round(item.upload_progress * 100) + '%' : ''}</Text> : null}
    </TouchableOpacity>;
  };
  const renderMeta = () => (<View style={styles.messageMeta}>
          <MessageReactions reactions={item.reactions} disabled={Boolean(onSelect) || !reactEnabled} onReact={emoji => { onReaction(item, emoji); }} />
          <Text style={[styles.messageTime, styles.metaTime]}>{new Date(utcTime(item.timestamp)).toLocaleTimeString(locale === 'ru' ? 'ru-RU' : 'en-GB', { hour: '2-digit', minute: '2-digit' })}</Text>
          {item.edited_at && <Text style={styles.messageTime}>{t('ui.edited')}</Text>}
          {own && renderOwnStatus()}
        </View>);


  const isOwnMessage = own;

    return (
      <SwipeReply enabled={!official && !onSelect && item.status === 'sent' && !item.id.startsWith('local-')} onReply={() => onReply(item)}
        testID={'message-' + messageKey(item)}
        style={[
          styles.messageContainer,
          isOwnMessage ? styles.ownMessage : styles.otherMessage,
          official && { maxWidth: channelAppearance.post.bubble.maxWidth, alignSelf: 'center', width: channelAppearance.post.bubble.maxWidth },
        ]}
      >
        {showSender && item.message_type === 'video_circle' && <SenderLabel name={item.sender_nickname} onPress={() => onProfile(item.sender_id)} />}
        <MessageSurface own={own} appearance={visual}
          onLayout={() => onLayout(item.id)}
          ref={node => {
            const key = messageKey(item);
            if (node) bubbleRefs.current.set(key, node);
            else bubbleRefs.current.delete(key);
          }}
          activeOpacity={1}
          delayLongPress={300}
          onLongPress={() => onMenu(item)}
          onPress={() => {
            if (onSelect) { onSelect(item.id); return; }
            // Media, reply previews, seek and links have their own touch semantics.
            if (!reactEnabled || item.status !== 'sent' || item.message_type && item.message_type !== 'text') return;
            const now = Date.now(); if (now - lastTap.current < 280) { lastTap.current = 0; onReaction(item, '\u2764\uFE0F'); } else lastTap.current = now;
          }}
          accessibilityHint={t('ui.longPressForMessageActions')}
          style={[
            item.message_type === 'video_circle' && styles.circleBubble,
            item.message_type === 'sticker' && stickerAppearance.bubble,
            item.reply_to_id && { minWidth: 176 },
            ['voice', 'music', 'file', 'contact', 'location', 'poll'].includes(item.message_type || '') && styles.mediaBubble,
            ['music', 'file', 'contact', 'location', 'poll', 'video', 'image'].includes(item.message_type || '') && styles.mediaCard,
            selected && styles.selectedBubble,
            highlighted && styles.highlightedBubble,
          ]}
        >
          {official ? <ChannelLabel /> : showSender && item.message_type !== 'video_circle' && <SenderLabel name={item.sender_nickname} onPress={() => onProfile(item.sender_id)} />}
          {item.forwarded_from && <Text style={styles.forwardedLabel}>{t('ui.forwardedFrom')}{item.forwarded_from.sender_nickname || t('ui.aUser')}</Text>}
          {item.reply_to_id && <ReplyReference preview={item.reply_preview} onPress={() => onOriginal(item.reply_to_id!)} />}
          {item.message_type === 'voice' ? (
            <AudioMessagePlayer source={playbackSource} messageKey={messageKey(item)} uri={item.media_url} durationMs={item.duration_ms} attachment={item.attachment} disabled={voiceDisabled || Boolean(onSelect)} onLongPress={() => onMenu(item)} />
          ) : item.message_type === 'image' ? <ImageBubble mediaUrl={item.media_url} thumbnailUrl={item.thumbnail_url} width={item.layout_width} height={item.layout_height} caption={item.content}
            onSelect={onSelect ? () => onSelect(item.id) : undefined} onOpen={item.status === 'sent' && !item.id.startsWith('local-') ? () => onOpen(item.id) : undefined} onLongPress={() => onMenu(item)} /> : item.message_type === 'video' || item.message_type === 'video_circle' ? <VideoBubble source={playbackSource} visible={playbackVisible} visibilityEpoch={visibilityEpoch} uri={item.media_url || ''} poster={item.thumbnail_url} durationMs={item.duration_ms} width={item.layout_width} height={item.layout_height} circle={item.message_type === 'video_circle'} disabled={voiceDisabled || Boolean(onSelect)} onLongPress={() => onMenu(item)} onSelect={onSelect ? () => onSelect(item.id) : undefined} />
          : item.message_type === 'music' ? <AudioMessagePlayer source={playbackSource} messageKey={messageKey(item)} uri={item.media_url} durationMs={item.duration_ms} attachment={item.attachment} music disabled={voiceDisabled || Boolean(onSelect)} onLongPress={() => onMenu(item)} />
          : item.message_type === 'sticker' ? <StickerImage reference={item.attachment} />
          : item.message_type === 'file' ? <FileMessage message={item} onSelect={onSelect ? () => onSelect(item.id) : undefined} />
          : item.message_type === 'contact' ? <ContactMessage attachment={item.attachment} onOpen={() => onSelect ? onSelect(item.id) : onProfile(item.attachment?.user_id)} />
          : item.message_type === 'location' ? <LocationMessage attachment={item.attachment} onSelect={onSelect ? () => onSelect(item.id) : undefined} />
          : item.message_type === 'poll' ? <PollMessage question={item.content} attachment={item.attachment} disabled={item.status !== 'sent'} onVote={index => onSelect ? onSelect(item.id) : onVote(item, index)} />
          : <Text
            style={[
              styles.messageText,
              isOwnMessage ? styles.ownMessageText : styles.otherMessageText,
            ]}
          >
            {textLinks(item.content).map((part, index) => part.url ? <Text key={index} accessibilityRole="link" onPress={event => { event.stopPropagation(); if (onSelect) onSelect(item.id); else void Linking.openURL(part.url!).catch(() => Alert.alert(t('ui.error'), t('pass3.linkFailed'))); }} style={{ color: colors.secondary, textDecorationLine: 'underline' }}>{part.text}</Text> : part.text)}
          </Text>}
          {['video', 'video_circle', 'music', 'file', 'location', 'contact'].includes(item.message_type || '') && item.content ? <Text style={styles.messageText}>{item.content}</Text> : null}
          {official && item.release && <ReleaseMetadataCard metadata={item.release} disabled={item.status !== 'sent' || item.id.startsWith('local-')} onDownload={item.release_id ? async () => { await saveChatMedia(item); } : undefined} />}
          {item.message_type && item.message_type !== 'text' && item.message_type !== 'video_circle' && renderMeta()}
        </MessageSurface>
        {(!item.message_type || item.message_type === 'text' || item.message_type === 'video_circle') && renderMeta()}
      </SwipeReply>
    );

});

export default function ChatScreen() {
  const params = useLocalSearchParams();
  const identity = useUserStore(state => `${state.user?.id || ''}:${state.sessionRevision}`);
  // Navigation may reuse a route instance. Never reuse state across chats/accounts/sessions.
  return <ConversationScreen key={`${identity}:${String(params.id || '')}`} />;
}

function ConversationScreen() {
  const { locale } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams();
  const user = useUserStore(state => state.user);
  const getAccessToken = useUserStore(state => state.getAccessToken);
  const insets = useSafeAreaInsets();
  const { height: viewportHeight } = useWindowDimensions();

  const conversationId = (params.id as string) || '';
  const [conversation, setConversation] = useState<any>(null);
  const channel = updatesPolicy(conversation, conversationId);
  const canCompose = !channel.official || channel.publish;
  const conversationType = conversation?.type || (params.type as string) || 'direct';
  const conversationName = channel.official ? UPDATES_NAME : conversationType === 'global' ? t('ui.globalChat') : conversation?.other_user?.nickname || (params.name as string) || t('ui.chat');
  const otherUserId = conversation?.other_user?.id || (params.otherUserId as string) || '';
  const otherUserAvatar = conversation?.other_user?.avatar || (params.otherUserAvatar as string) || '';
  const peer = conversation?.other_user;
  const peerPresence = peer?.is_online ? t('ui.online') : peer?.last_seen && Number.isFinite(utcTime(peer.last_seen))
    ? t('pass3.lastSeen', { time: new Date(utcTime(peer.last_seen)).toLocaleString(locale === 'ru' ? 'ru-RU' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) }) : t('ui.tapToOpenProfile');

  const [initialHistory] = useState(() => historyCache.peek(conversationId));
  const [messages, setMessages] = useState<ChatMessage[]>(() => (initialHistory?.rows || []).map(normalizeMessage));
  const cacheHydrated = useRef(Boolean(initialHistory));
  const serverHydrated = useRef(false);
  const [publicationsLoaded, setPublicationsLoaded] = useState(false);
  const appearance = useAppearanceStore(state => state.appearance);
  const bubbleStyle = useMemo(() => bubbleStyleFor(appearance, conversationId, user?.id), [appearance, conversationId, user?.id]);
  const bubbleVisual = useMemo(() => resolveBubbleAppearance(bubbleStyle, channel.official ? channelAppearance.post : chatAppearance), [bubbleStyle, channel.official]);
  const wallpaperTarget = useRef<View>(null);
  const [inputText, setInputText] = useState('');
  const [inputContentHeight, setInputContentHeight] = useState(48);
  const [selection, setSelection] = useState<{ key: string; anchor: MessageAnchor } | null>(null);
  const [replyTo, setReplyTo] = useState<{ id: string; preview: ReplyPreview } | null>(null);
  const [editTarget, setEditTarget] = useState<{ id: string; version: number; original: string } | null>(null);
  const [editSaving, setEditSaving] = useState(false);
  const [reactionViews, setReactionViews] = useState<Record<string, ReactionEmoji | null>>({});
  const [optimisticEdits, setOptimisticEdits] = useState<Record<string, { content: string; edited_at: string }>>({});
  const [pendingDeletes, setPendingDeletes] = useState<Record<string, boolean>>({});
  const visibleMessages = useMemo(() => messages.filter(item => !pendingDeletes[item.id]).map(item => {
    const view = item.id in reactionViews ? optimisticReaction(item, reactionViews[item.id]) as ChatMessage : item;
    return optimisticEdits[item.id] ? { ...view, ...optimisticEdits[item.id] } : view;
  }), [messages, pendingDeletes, reactionViews, optimisticEdits]);
  const listMessages = useMemo(() => newestFirst(visibleMessages), [visibleMessages]);
  const [interactionNotice, setInteractionNotice] = useState<{ text: string; retry?: () => void; actionLabel?: string; outboxId?: string; network?: boolean; restriction?: MessagingDenial } | null>(null);
  const [photoDraft, setPhotoDraft] = useState<PreparedPhoto | null>(null);
  const [photoPreparing] = useState(false);
  const [photoPreviewOpen, setPhotoPreviewOpen] = useState(false);
  const [viewerId, setViewerId] = useState<string | null>(null);
  const viewerMessage = viewerId ? visibleMessages.find(message => message.id === viewerId && message.message_type === 'image') : undefined;
  const composerSize = getComposerSize(inputText ? inputContentHeight : 48, viewportHeight);
  const selectedMessage = selection ? visibleMessages.find(message => messageKey(message) === selection.key) : undefined;
  const editingMessage = editTarget ? messages.find(message => message.id === editTarget.id) : undefined;
  const canSendText = Boolean((inputText.trim() || photoDraft) && !editSaving && !photoPreparing && (!editTarget || (editingMessage && inputText.trim() !== editTarget.original)));
  const reportAccess = useReportAvailability();
  const [channelInfo, setChannelInfo] = useState(false);
  const [socketConnected, setSocketConnected] = useState(socketService.isConnected());
  const [typingUser, setTypingUser] = useState<string | null>(null);
  const [headerAvatarFailed, setHeaderAvatarFailed] = useState(false);
  const [voiceUploading, setVoiceUploading] = useState(false);
  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(audioRecorder, 250);
  useInteractionBlocker('recording', recorderState.isRecording || voiceUploading);
  const selectedActions: MessageAction[] = selectedMessage ? [...conversationActions(selectedMessage, user?.id, channel), ...(reportAccess.available && reportableMessage(selectedMessage, user?.id) && (conversationType === 'direct' || conversationType === 'global' || conversation?.official_channel === true) ? ['report' as const] : [])].filter(action =>
    !(editSaving && action !== 'copy') && !((recorderState.isRecording || voiceUploading) && (action === 'edit' || action === 'forward')) && !((photoDraft || photoPreparing) && action === 'edit')
  ) : [];

  const flatListRef = useRef<FlatList>(null);
  const messageViewportRef = useRef<View>(null);
  const readingPosition = useRef<ReadingPosition | undefined>(initialHistory?.position);
  const readingTarget = useRef<ReadingPosition | undefined>(undefined);
  const [readingIntent] = useState(() => { const intent = new ReadingIntent(); if (initialHistory?.position && !initialHistory.position.latest && !params.focusMessage) intent.begin(); return intent; });
  const [restoringReading, setRestoringReading] = useState(Boolean(initialHistory?.position && !initialHistory.position.latest && !params.focusMessage));
  const readingGeometry = useRef({ offset: 0, extent: 0, viewport: 0 });
  const visibleReadingIds = useRef<string[]>([]);
  const restoreReadingAction = useRef<() => void>(() => {});
  const completeReadingAction = useRef<() => void>(() => {});
  const captureReadingAction = useRef<() => void>(() => {});
  const awaitingReadingOffset = useRef<number | null>(null);
  const inputRef = useRef<TextInput>(null);
  const navigationRevision = useRef(0);
  const feedRef = useRef<(ChatMessage | DateRow)[]>([]);
  const bubbleRefs = useRef(new Map<string, React.ComponentRef<typeof TouchableOpacity>>());
  const nearBottomRef = useRef(true);
  const incomingIds = useRef(new Set<string>());
  const [showLatest, setShowLatest] = useState(false), [newCount, setNewCount] = useState(0), [loadingOlder, setLoadingOlder] = useState(false);
  const olderLock = useRef(false), hasOlder = useRef(initialHistory?.hasOlder ?? true), historyCursor = useRef<{ timestamp: string; id: string } | undefined>(initialHistory?.cursor);
  const olderRequest = useRef<Promise<ChatMessage[] | null> | null>(null);
  const menuRequestRef = useRef(0);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingSentAtRef = useRef(0);
  const recordingLockRef = useRef(false);


  const mountedRef = useRef(true);

  const deletedKeysRef = useRef(new Set<string>(initialHistory?.deleted || []));
  const deletingRef = useRef(new Set<string>());
  const reactionQueueRef = useRef<ReactionQueue | null>(null);
  const retiredRef = useRef(false);
  const editLockRef = useRef(false);
  const editOperationRef = useRef<{ id: string; content: string; version: number; operation_id: string } | null>(null);
  const previousDraftRef = useRef<{ text: string; reply: typeof replyTo } | null>(null);
  const messagesRef = useRef(messages);
  const mutationRef = useRef(0);
  const [historyScope] = useState(() => new HistoryScope());
  const historyFloor = useRef<{ id: string; timestamp: string; client_id?: string } | null>(initialHistory?.floor || null);
  const [historyRefresh] = useState(() => new RefreshQueue(async () => {}));
  const [readRefresh] = useState(() => new RefreshQueue(async () => {}, 80));
  const [sheet, setSheet] = useState<'attachments' | 'chat' | null>(null);
  const [stickersOpen, setStickersOpen] = useState(false);
  const [attachmentKind, setAttachmentKind] = useState<AttachmentKind | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selecting, setSelecting] = useState(false);
  const [selectionBusy, setSelectionBusy] = useState(false);
  const [expirationOpen, setExpirationOpen] = useState(false);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const highlightTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [networkBusy, setNetworkBusy] = useState(false);
  const [dayClock, setDayClock] = useState(() => Date.now());
  const [pinIndex, setPinIndex] = useState(0);
  const [navigatingPin, setNavigatingPin] = useState(false);
  const pinIds: string[] = conversation?.pinned_message_ids || (conversation?.pinned_message_id ? [conversation.pinned_message_id] : []);
  const activePin = pinIds.length ? pinIds[pinIndex % pinIds.length] : undefined;
  useEffect(() => { const clock = setInterval(() => setDayClock(Date.now()), 60000); return () => { clearInterval(clock); if (highlightTimer.current) clearTimeout(highlightTimer.current); }; }, []);
  const feed = useMemo(() => historyFeed(listMessages), [listMessages]);
  const senderLabelIds = useMemo(() => senderLabels(listMessages, conversationType, user?.id), [listMessages, conversationType, user?.id]);
  const [navigator] = useState(() => new MessageNavigator());
  useEffect(() => { feedRef.current = feed; navigator.layout(); }, [feed, navigator]);
  const layoutFrame = useRef(false);
  const listLayout = useCallback(() => {
    if (layoutFrame.current) return;
    layoutFrame.current = true;
    requestAnimationFrame(() => { layoutFrame.current = false; if (mountedRef.current) { navigator.layout(); completeReadingAction.current(); captureReadingAction.current(); circleSession.updateInline(); } });
  }, [navigator]);
  const rowLayout = useCallback((id: string) => { navigator.measured(id); listLayout(); }, [navigator, listLayout]);
  const [visibility, setVisibility] = useState(() => new Map<string, { visible: boolean; epoch: number }>());
  const visibilityRef = useRef(visibility);
  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: { item: ChatMessage | DateRow }[] }) => {
    visibleReadingIds.current = viewableItems.filter(({ item }) => !('kind' in item)).map(({ item }) => item.id);
    navigator.visible(viewableItems.map(({ item }) => item.id));
    listLayout();
    const visible = new Set(viewableItems.filter(({ item }) => !('kind' in item) && ['video', 'video_circle'].includes(item.message_type || '')).map(({ item }) => 'kind' in item ? item.id : messageKey(item) || item.id));
    const next = new Map(visibilityRef.current); let changed = false;
    for (const [key, state] of next) if (state.visible && !visible.has(key)) { next.set(key, { visible: false, epoch: state.epoch + 1 }); changed = true; }
    for (const key of visible) if (!next.get(key)?.visible) { next.set(key, { visible: true, epoch: next.get(key)?.epoch || 0 }); changed = true; }
    if (changed) { visibilityRef.current = next; setVisibility(next); }
  }, [navigator, listLayout]);

  const voteLock = useRef(new Set<string>());
  const selectId = (id: string) => { if (!id.startsWith('local-')) setSelectedIds(prev => toggleSelection(prev, id)); };
  const control = async (changes: Record<string, boolean | string | string[]>) => {
    try { const updated = await changeChatControl(conversationId, changes); if (mountedRef.current) setConversation((previous: any) => mergeChatControl(previous, updated)); }
    catch(error) { setInteractionNotice({ text: userError(error), retry: () => { void control(changes); } }); }
  };
  const hideSelected = async (ids: string[]) => {
    if (selectionBusy) return;
    const token = getAccessToken(); if (!token) return;
    const current = sessionGuard(); setSelectionBusy(true);
    try { const result = await api.hideMessages(token, conversationId, ids); if (!current() || !mountedRef.current) return; result.hidden.forEach(applyDeletion); setSelectedIds([]); setSelecting(false); }
    catch(error) { if (current()) setInteractionNotice({ text: userError(error), retry: () => { void hideSelected(ids); } }); }
    finally { if (current() && mountedRef.current) setSelectionBusy(false); }
  };
  const saveMedia = async (message: ChatMessage) => {
    const current = sessionGuard(); setInteractionNotice({ text: t('functional.saving') });
    try { const saved = await saveChatMedia(message); if (current() && mountedRef.current) setInteractionNotice({ text: t(saved ? 'functional.saved' : 'functional.alreadySaved') }); }
    catch(error) { if (current() && mountedRef.current) setInteractionNotice({ text: userError(error), retry: () => { void saveMedia(message); } }); }
  };
  const vote = async (message: ChatMessage, option: number) => {
    const token = getAccessToken(); if (!token || voteLock.current.has(message.id)) return;
    const current = sessionGuard(); voteLock.current.add(message.id);
    const request = { option: message.attachment?.own_vote === option ? null : option, expected_version: message.attachment?.vote_version || 0, operation_id: createClientId() };
    const send = async () => { const result = await api.vote(token, message.id, request); if (current()) upsertMessage(result, true); };
    try { await send(); } catch(error) { if (current()) setInteractionNotice({ text: userError(error), retry: () => { void send().catch(e => setInteractionNotice({ text: userError(e) })); } }); }
    finally { voteLock.current.delete(message.id); }
  };
  useEffect(() => { const timer = setInterval(() => setMessages(prev => {
    const remaining = prev.filter(item => !item.expires_at || utcTime(item.expires_at) > Date.now());
    if (remaining.length !== prev.length) historyScope.record('expiry', { before: prev.length, after: remaining.length });
    return remaining.length === prev.length ? prev : remaining;
  }), 1000); return () => clearInterval(timer); }, [historyScope]);
  useFocusEffect(useCallback(() => () => { setSelectedIds([]); setSelecting(false); }, []));

  useEffect(() => {
    return () => {
      void setAudioModeAsync({ allowsRecording: false }).catch(() => undefined);
    };
  }, []);
  useEffect(() => { messagesRef.current = messages; }, [messages]);
  useEffect(() => {
    const current = sessionGuard(); let active = true;
    void historyCache.hydrate(conversationId).then(cached => {
      if (!active || !current() || serverHydrated.current || retiredRef.current) return;
      cacheHydrated.current = true;
      if (!cached || initialHistory) return;
      readingPosition.current = cached.position;
      cached.deleted.forEach(key => deletedKeysRef.current.add(key));
      hasOlder.current = cached.hasOlder; historyCursor.current = cached.cursor; historyFloor.current = cached.floor;
      setMessages(previous => {
        const rows = new Map(cached.rows.map(row => { const normalized = normalizeMessage(row); return [messageKey(normalized), normalized]; }));
        for (const row of previous) {
          const old = [...rows.values()].find(value => value.id === row.id || value.client_id && value.client_id === row.client_id);
          rows.set(old ? messageKey(old) : messageKey(row), old ? mergeMessage(old, row) : row);
        }
        return [...rows.values()].filter(row => !isMessageDeleted(deletedKeysRef.current, row)).sort((a, b) => getMessageDate(a.sort_timestamp || a.timestamp) - getMessageDate(b.sort_timestamp || b.timestamp));
      });
    });
    return () => { active = false; };
  }, [conversationId, initialHistory]);
  useEffect(() => {
    if (!retiredRef.current && (cacheHydrated.current || serverHydrated.current || messages.some(row => row.status !== 'sent')))
      historyCache.save(conversationId, messages, { floor: historyFloor.current, hasOlder: hasOlder.current, cursor: historyCursor.current });
    mediaSession.register(conversationId, messages.map(row => ({ ...row, sender_avatar: row.sender_avatar || (row.sender_id === user?.id ? user?.avatar : row.sender_id === otherUserId ? otherUserAvatar : undefined) })), serverHydrated.current);
  }, [messages, conversationId, user?.id, user?.avatar, otherUserId, otherUserAvatar]);
  useEffect(() => { mountedRef.current = true; return () => { mountedRef.current = false; historyScope.invalidate(); }; }, [historyScope]);
  useEffect(() => { historyScope.record('visible', { after: visibleMessages.length }); }, [visibleMessages.length, historyScope]);
  useEffect(() => () => { navigationRevision.current++; navigator.cancel(); }, [navigator]);

  const otherUserReadOwnMessages = useMemo(() => {
    if (!otherUserId) {
      return false;
    }

    return messages.some(
      (message) =>
        message.sender_id === user?.id && message.read_by?.includes(otherUserId)
    );
  }, [messages, otherUserId, user?.id]);

  const scrollToBottom = useCallback((animated: boolean) => {
    readingIntent.latest(); readingTarget.current = undefined; awaitingReadingOffset.current = null; setRestoringReading(false);
    readingPosition.current = { latest: true, offset: 0, absolute: 0, savedAt: Date.now() };
    historyCache.position(conversationId, readingPosition.current);
    nearBottomRef.current = true;
    setShowLatest(false); setNewCount(0);
    requestAnimationFrame(() => { if (mountedRef.current) flatListRef.current?.scrollToOffset({ offset: 0, animated }); });
  }, [conversationId, readingIntent]);

  const upsertMessage = useCallback((rawMessage: any, existingOnly = false) => {
    if (retiredRef.current) return;
    let nextMessage = normalizeMessage(rawMessage);
    if (nextMessage.expires_at && utcTime(nextMessage.expires_at) <= Date.now()) return;
    if (isMessageDeleted(deletedKeysRef.current, nextMessage)) return;
    if (nextMessage.reply_to_id && isMessageDeleted(deletedKeysRef.current, { id: nextMessage.reply_to_id })) {
      nextMessage = markReplyUnavailable(nextMessage, nextMessage.reply_to_id);
    }
    mutationRef.current += 1;

    setMessages((prev) => {
      const existingIndex = prev.findIndex(
        (item) =>
          (nextMessage.client_id &&
            item.client_id &&
            item.client_id === nextMessage.client_id) ||
          item.id === nextMessage.id
      );

      if (existingIndex === -1) {
        if (existingOnly) return prev;
        return [...prev, nextMessage].sort(
          (a, b) => getMessageDate(a.sort_timestamp || a.timestamp) - getMessageDate(b.sort_timestamp || b.timestamp)
        );
      }

      const merged = mergeMessage(prev[existingIndex], nextMessage);

      const updated = [...prev];
      updated[existingIndex] = merged;

      return JSON.stringify(merged) === JSON.stringify(prev[existingIndex]) ? prev : updated;
    });
  }, [setMessages]);

  useEffect(() => {
    const current = sessionGuard(); let subscribed = true;
    const unsubscribe = messageOutbox.subscribe(message => {
      if (!subscribed || !current() || !mountedRef.current || message.conversation_id !== conversationId || retiredRef.current) return;
      historyScope.record('outbox', { before: messagesRef.current.length });
      upsertMessage(message);
      if (message.status === 'failed') setInteractionNotice({ text: message.outbox_error || t(message.upload_phase === 'cancelled' ? 'pass3.cancelled' : 'pass3.interrupted'), retry: () => messageOutbox.retry(message.client_id), outboxId: message.client_id, restriction: message.messaging_denial });
      else setInteractionNotice(previous => previous?.outboxId === message.client_id ? null : previous);
    });
    return () => { subscribed = false; unsubscribe(); };
  }, [conversationId, upsertMessage, historyScope]);
  useEffect(() => {
    // REST history is authoritative even if both the POST response and WS ACK were lost.
    for (const message of messages) if (message.status === 'sent' && message.client_id && !message.id.startsWith('local-')) messageOutbox.acknowledge(message as OutboxMessage, 'history');
  }, [messages]);

  const setMessageStatus = useCallback((clientId: string, status: MessageStatus) => {
    setMessages((prev) =>
      prev.map((message) =>
        message.client_id === clientId && !(message.status === 'sent' && !message.id.startsWith('local-'))
          ? { ...message, status }
          : message
      )
    );
  }, [setMessages]);

  const applyReadReceipt = useCallback((receipt: any) => {
    if (receipt?.conversation_id !== conversationId || !receipt?.user_id) {
      return;
    }

    const messageIds: string[] = Array.isArray(receipt.message_ids)
      ? receipt.message_ids
      : [];
    mutationRef.current += 1;

    setMessages((prev) =>
      prev.map((message) => {
        const shouldMark =
          message.sender_id !== receipt.user_id &&
          (messageIds.length === 0 || messageIds.includes(message.id));

        if (!shouldMark || message.read_by?.includes(receipt.user_id)) {
          return message;
        }

        return {
          ...message,
          is_read: true,
          read_by: [...(message.read_by || []), receipt.user_id],
        };
      })
    );
  }, [conversationId, setMessages]);

  const markConversationRead = useCallback(async () => {
    if (!user || !conversationId || socketService.getActiveConversation() !== conversationId || !socketService.isForeground()) {
      return;
    }

    const token = getAccessToken();
    if (!token) {
      return;
    }

    const session = sessionGuard(), live = historyScope.ticket();
    try {
      const receipt = await api.markConversationRead(token, conversationId, user.id);
      if (session() && live() && mountedRef.current && !retiredRef.current) applyReadReceipt(receipt);
    } catch (error) {
      console.error('Mark read failed:', error);
    }
  }, [applyReadReceipt, conversationId, getAccessToken, user, historyScope]);

  const loadMessages = useCallback(async () => {
    if (!user || !conversationId || retiredRef.current) {
      return;
    }

    const token = getAccessToken();
    if (!token) {
      return;
    }

    const session = sessionGuard(), live = historyScope.ticket(true);
    const current = () => session() && live() && mountedRef.current && !retiredRef.current;
    if (!current()) return;
    const mutation = mutationRef.current;
    historyScope.record('history-start', { before: messagesRef.current.length });
    try {
      const history = await refreshHistoryWindow<ChatMessage>(async page => validateHistoryPage<ChatMessage>(await api.getMessages(token, conversationId, page), conversationId), messagesRef.current, current, { floor: historyFloor.current });
      if (!history || !current()) { historyScope.record('history-stale'); return; }
      const raw = history.messages;
      historyScope.record('history-received', { received: raw.length });
      // A newer WS/ACK update must not be overwritten by an older HTTP snapshot.
      if (mutation !== mutationRef.current) {
        historyScope.record('history-superseded');
        historyRefresh.schedule();
        return;
      }
      const confirmed = await confirmEmptyHistory(raw, messagesRef.current, conversationId, () => api.getConversation(token, conversationId), () => current() && mutation === mutationRef.current);
      if (!current()) return;
      if (mutation !== mutationRef.current) { historyScope.record('history-superseded'); historyRefresh.schedule(); return; }
      if (!confirmed) return;
      const snapshot: ChatMessage[] = raw.map((message: any) =>
        normalizeMessage({ ...message, status: 'sent' })
      ).filter((message: ChatMessage) => !isMessageDeleted(deletedKeysRef.current, message) && (!message.expires_at || utcTime(message.expires_at) > Date.now()));
      historyCache.rememberMissing(conversationId, snapshot, historyFloor.current);
      historyCache.peek(conversationId)?.deleted.forEach(key => deletedKeysRef.current.add(key));
      hasOlder.current = history.hasOlder;
      historyCursor.current = history.cursor;
      historyFloor.current = history.floor;
      serverHydrated.current = true;
      if (conversationId === UPDATES_ID) setPublicationsLoaded(true);

      setMessages(prev => {
        if (!current()) return prev;
        const next = reconcileHistory(prev, snapshot, (a, b) => getMessageDate(a.sort_timestamp || a.timestamp) - getMessageDate(b.sort_timestamp || b.timestamp));
        historyScope.record('history-apply', { before: prev.length, received: snapshot.length, after: next.length });
        return next;
      });
      setInteractionNotice(previous => previous?.network ? null : previous);

      await markConversationRead();
    } catch (error) {
      console.error('Error loading messages:', error);
      historyScope.record(current() ? 'history-failed' : 'history-stale-error', { before: messagesRef.current.length });
      if (current()) setInteractionNotice({
        text: error instanceof Error && error.message === 'History cursor did not advance' ? t('hotfix.historyUpdateRequired') : userError(error, t('ui.couldNotLoadMessages')), network: true, retry: () => { void historyRefresh.flush(); },
      });
    }
  }, [conversationId, getAccessToken, markConversationRead, user, historyRefresh, historyScope, setPublicationsLoaded, setMessages, setInteractionNotice]);

  const loadOlder = (manual = false): Promise<ChatMessage[] | null> => {
    if (olderRequest.current) return olderRequest.current;
    const run = async () => {
    const token = getAccessToken(), before = historyCursor.current;
    if (!token || !before || !hasOlder.current || olderLock.current || (!manual && nearBottomRef.current)) return null;
    olderLock.current = true; setLoadingOlder(true);
    const session = sessionGuard(), live = historyScope.ticket();
    const current = () => session() && live() && mountedRef.current && !retiredRef.current;
    try {
      const page = validateHistoryPage<ChatMessage>(await api.getMessages(token, conversationId, { limit: HISTORY_PAGE_SIZE, before }), conversationId);
      if (!current() || !mountedRef.current || retiredRef.current) return null;
      // A simultaneous refresh has a newer cursor; do not overwrite it with an older request.
      if (historyCursor.current !== before) return null;
      if (!historyPageIsOlder(page, before)) {
        hasOlder.current = false;
        setInteractionNotice({ text: t('hotfix.historyUpdateRequired') });
        return null;
      }
      mutationRef.current += 1;
      hasOlder.current = page.length === HISTORY_PAGE_SIZE;
      historyCursor.current = page.length ? { timestamp: page[0].timestamp, id: page[0].id } : undefined;
      if (page.length) historyFloor.current = page[0];
      setMessages(previous => {
        if (!current()) return previous;
        const rows = new Map(previous.map(message => [message.id, message]));
        for (const raw of page) {
          const message = normalizeMessage({ ...raw, status: 'sent' });
          if (!isMessageDeleted(deletedKeysRef.current, message)) rows.set(message.id, rows.has(message.id) ? mergeMessage(rows.get(message.id)!, message) : message);
        }
        return [...rows.values()].sort((a, b) => getMessageDate(a.sort_timestamp || a.timestamp) - getMessageDate(b.sort_timestamp || b.timestamp) || a.id.localeCompare(b.id));
      });
      return page.filter(message => !isMessageDeleted(deletedKeysRef.current, message));
    } catch(error) { if (current() && mountedRef.current) setInteractionNotice({ text: userError(error), network: true, retry: () => { void loadOlder(); } }); return null; }
    finally { olderLock.current = false; if (mountedRef.current) setLoadingOlder(false); }
    };
    const pending = run().finally(() => { if (olderRequest.current === pending) olderRequest.current = null; });
    olderRequest.current = pending;
    return pending;
  };

  useEffect(() => { historyRefresh.setLoad(loadMessages); }, [historyRefresh, loadMessages]);
  useEffect(() => { readRefresh.setLoad(markConversationRead); }, [markConversationRead, readRefresh]);
  useEffect(() => {
    historyRefresh.activate(); readRefresh.activate();
    return () => { historyRefresh.dispose(); readRefresh.dispose(); };
  }, [historyRefresh, readRefresh]);

  useEffect(() => {
    const actor = user?.id;
    const queue = new ReactionQueue({
      read: id => !retiredRef.current ? messagesRef.current.find(item => item.id === id && !isMessageDeleted(deletedKeysRef.current, item)) : undefined,
      uuid: createClientId, apply: message => upsertMessage(message, true),
      send: async (id, request) => {
        if (useUserStore.getState().user?.id !== actor) throw new Error(t('ui.accountChangedTryAgain'));
        const token = getAccessToken(); if (!token) throw new Error(t('ui.yourSessionExpiredSignInAgain'));
        return api.setReaction(token, id, request);
      },
      changed: () => setReactionViews(queue.snapshot()),
      failed: (error, retry) => setInteractionNotice({ text: userError(error, t('ui.couldNotChangeTheReaction')), retry }),
      resync: async id => { const token = getAccessToken(); if (token) upsertMessage(await api.getMessage(token, id), true); },
    });
    reactionQueueRef.current = queue;
    return () => { queue.dispose(); };
  }, [conversationId, getAccessToken, upsertMessage, user?.id]);

  const applyDeletion = useCallback((event: any) => {
    if (event?.conversation_id !== conversationId || !event?.id) return;
    rememberDeletion(deletedKeysRef.current, event);
    historyCache.remove(conversationId, event);
    setSelectedIds(prev => prev.filter(id => id !== event.id));
    reactionQueueRef.current?.remove(event.id);
    mutationRef.current += 1;
    setMessages(prev => prev.filter(item => item.id !== event.id && (!event.client_id || item.client_id !== event.client_id))
      .map(item => markReplyUnavailable(item, event.id)));
    setReplyTo(prev => prev && prev.id === event.id ? { ...prev, preview: { ...prev.preview, available: false, content: '', sender_nickname: '' } } : prev);
  }, [conversationId, setMessages, setReplyTo]);

  useFocusEffect(useCallback(() => {
    historyScope.activate();
    socketService.setActiveConversation(conversationId);
    retiredRef.current = false;
    historyRefresh.schedule();
    let active = true;
    const current = sessionGuard();
    const refreshConversation = () => {
      const token = getAccessToken();
      if (!token || !active || !current() || !socketService.isForeground()) return;
      void api.getConversation(token, conversationId).then(data => {
      if (active && current()) setConversation((previous: any) => mergeChatControl(previous, data));
    }).catch(error => {
      if (active && current() && error instanceof ApiError && (error.status === 403 || error.status === 404 || error.status === 410)) {
        retiredRef.current = true;
        Alert.alert(t('ui.chatUnavailable'), userError(error));
        router.replace('/(tabs)/chats');
      }
    });
    };
    refreshConversation();
    // Server-filtered presence only, while focused; no new privacy-bypassing WS event.
    const presenceTimer = setInterval(refreshConversation, 30000);
    return () => {
      active = false;
      if (current() && readingPosition.current) historyCache.position(conversationId, readingPosition.current);
      readingIntent.explicit(); readingTarget.current = undefined;
      historyScope.invalidate();
      clearInterval(presenceTimer);
      menuRequestRef.current += 1;
      setSelection(null);
      if (socketService.getActiveConversation() === conversationId) socketService.setActiveConversation(null);
    };
  }, [conversationId, getAccessToken, historyRefresh, router, historyScope, readingIntent, setSelection]));

  useEffect(() => {
    if (!user) {
      router.replace('/');
      return;
    }

    socketService.connect(user.id);
    const session = sessionGuard(); let subscribed = true;
    const current = () => subscribed && session() && mountedRef.current && !retiredRef.current;

    const unsubscribeMessages = socketService.onNewMessage((message: any) => {
      if (!current() || message.conversation_id !== conversationId) {
        return;
      }

      const alreadyPresent = incomingIds.current.has(message.id) || messagesRef.current.some(row => row.id === message.id || (message.client_id && row.client_id === message.client_id));
      incomingIds.current.add(message.id);
      if (incomingIds.current.size > 1000) incomingIds.current.delete(incomingIds.current.values().next().value!);
      upsertMessage({ ...message, status: 'sent' });
      // Native anchoring owns realtime insertions. ACK/metadata never trigger a scroll command.
      if (!nearBottomRef.current && !alreadyPresent) setNewCount(count => count + 1);

      if (message.sender_id !== user.id) {
        readRefresh.schedule();
      }
    });

    const unsubscribeTyping = socketService.onTyping((event: any) => {
      if (
        !current() ||
        event?.conversation_id !== conversationId ||
        !event?.sender_id ||
        event.sender_id === user.id
      ) {
        return;
      }

      setTypingUser(event.sender_nickname || t('ui.chatPartner'));
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      typingTimeoutRef.current = setTimeout(() => setTypingUser(null), 1800);
    });

    const unsubscribeReadReceipt = socketService.onReadReceipt(event => { if (current()) applyReadReceipt(event); });
    const unsubscribeDeleted = socketService.onMessageDeleted(event => { if (current()) applyDeletion(event); });
    const unsubscribeUpdated = socketService.onMessageUpdated(message => {
      if (current() && message.conversation_id === conversationId) upsertMessage(message, true);
    });
    const unsubscribeConversation = socketService.onConversationChange(event => {
      if (!current()) return;
      if (event.conversation_id === conversationId && event.event === 'conversation_updated') {
        const access = getAccessToken();
        if (access) void api.getConversation(access, conversationId).then(data => {
          if (current() && mountedRef.current && !retiredRef.current) setConversation((previous: any) => mergeChatControl(previous, data));
        }).catch(() => undefined);
      }
      if (event.conversation_id === conversationId && (event.event === 'conversation_hidden' || event.event === 'conversation_deleted')) {
        if (event.event === 'conversation_hidden' && event.cleared_at && messagesRef.current.some(item => !item.id.startsWith('local-') && utcTime(item.timestamp) > utcTime(event.cleared_at))) return;
        historyScope.record('conversation-removed', { before: messagesRef.current.length, after: 0 });
        historyScope.invalidate();
        retiredRef.current = true;
        menuRequestRef.current += 1;
        setMessages([]);
        setSelection(null); setViewerId(null); setPhotoDraft(null); setReplyTo(null); setEditTarget(null);
        if (socketService.getActiveConversation() === conversationId) router.replace('/(tabs)/chats');
      }
    });

    const unsubscribeConnection = socketService.onConnectionChange(
      (connected: boolean) => {
        if (!current()) return;
        setSocketConnected(connected);
      if (connected) { setInteractionNotice(previous => previous?.network ? null : previous); historyRefresh.schedule(); }
      }
    );

    return () => {
      subscribed = false;
      unsubscribeMessages();
      unsubscribeTyping();
      unsubscribeReadReceipt();
      unsubscribeConnection();
      unsubscribeDeleted();
      unsubscribeUpdated();
      unsubscribeConversation();
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
    };
  }, [
    applyDeletion,
    applyReadReceipt,
    conversationId,
    getAccessToken,
    historyRefresh,
    historyScope,
    readRefresh,
    router,
    upsertMessage,
    user,
  ]);

  useEffect(() => {
    setHeaderAvatarFailed(false);
  }, [otherUserAvatar]);

  const sendMessageWithClientId = async (message: ChatMessage) => {
    messageOutbox.enqueue({ ...message, client_id: message.client_id || createClientId(), message_type: message.message_type || 'text' } as OutboxMessage);
  };

  const handleStartVoiceRecording = async () => {
    if (!user || !conversationId || recordingLockRef.current || audioRecorder.isRecording || photoDraft || photoPreparing) return;
    recordingLockRef.current = true;
    setVoiceUploading(true);
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(t('ui.permissionRequired'), t('ui.allowKirinetToUseTheMicrophoneInPhoneSettings'));
        return;
      }
      Keyboard.dismiss();
      mediaPlayback.stop(); audioSession.pause();
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await audioRecorder.prepareToRecordAsync();
      await audioRecorder.record();
    } catch (error) {
      await setAudioModeAsync({ allowsRecording: false }).catch(() => undefined);
      Alert.alert(t('ui.error'), userError(error, t('ui.couldNotStartRecording')));
    } finally {
      recordingLockRef.current = false;
      setVoiceUploading(false);
    }
  };

  const handleStopVoiceRecording = async (send: boolean) => {
    if (!user || !conversationId || recordingLockRef.current || !audioRecorder.isRecording) return;
    recordingLockRef.current = true;
    setVoiceUploading(true);
    let clientId: string | undefined;
    try {
      const durationMs = audioRecorder.getStatus().durationMillis;
      await audioRecorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      if (!send) return;
      const audioUri = audioRecorder.uri;
      if (!audioUri) throw new Error(t('ui.couldNotSaveTheRecording'));
      if (durationMs < 700) {
        Alert.alert(t('ui.recordingTooShort'), t('ui.recordAVoiceMessageAtLeastOneSecondLong'));
        return;
      }
      clientId = createClientId();
      const optimisticMessage: ChatMessage = {
        id: `local-${clientId}`,
        client_id: clientId,
        conversation_id: conversationId,
        sender_id: user.id,
        sender_nickname: user.nickname,
        content: t('ui.voiceMessage'),
        message_type: 'voice',
        media_url: audioUri,
        duration_ms: durationMs,
        timestamp: new Date().toISOString(),
        read_by: [user.id],
        status: 'sending',
        reply_to_id: replyTo?.id,
        reply_preview: replyTo?.preview,
      };
      setReplyTo(null);
      upsertMessage(optimisticMessage);

      await sendMessageWithClientId(optimisticMessage);
    } catch (error) {
      if (clientId) setMessageStatus(clientId, 'failed');
      Alert.alert(t('ui.error'), userError(error, t('ui.couldNotSendTheVoiceMessage')));
    } finally {
      await setAudioModeAsync({ allowsRecording: false }).catch(() => undefined);
      recordingLockRef.current = false;
      setVoiceUploading(false);
    }
  };

  const handleInputChange = (value: string) => {
    setInputText(value);
    if (!value) setInputContentHeight(48);

    if (channel.official || !user || !conversationId || !value.trim() || editTarget) {
      return;
    }

    const now = Date.now();
    if (now - lastTypingSentAtRef.current < 1200) {
      return;
    }

    lastTypingSentAtRef.current = now;
    socketService.sendTyping({
      conversation_id: conversationId,
      sender_id: user.id,
      sender_nickname: user.nickname,
    });
  };

  const cancelEditing = () => {
    if (editLockRef.current) return;
    const draft = previousDraftRef.current;
    setInputText(draft?.text || '');
    const reply = draft?.reply;
    setReplyTo(reply && isMessageDeleted(deletedKeysRef.current, { id: reply.id })
      ? { ...reply, preview: { ...reply.preview, available: false, content: '', sender_nickname: '' } } : reply || null);
    setInputContentHeight(48);
    setEditTarget(null);
    editOperationRef.current = null;
    previousDraftRef.current = null;
    setInteractionNotice(null);
  };

  const saveEdit = async () => {
    if (!editTarget || !user || !editingMessage || !inputText.trim() || editLockRef.current) return;
    const token = getAccessToken();
    if (!token) return;
    const content = inputText.trim();
    let operation = editOperationRef.current;
    if (!operation || operation.id !== editTarget.id || operation.content !== content || operation.version !== editTarget.version) {
      operation = { id: editTarget.id, content, version: editTarget.version, operation_id: createClientId() };
      editOperationRef.current = operation;
    }
    editLockRef.current = true;
    setEditSaving(true);
    setOptimisticEdits(prev => ({ ...prev, [editTarget.id]: { content, edited_at: new Date().toISOString() } }));
    setInteractionNotice(null);
    try {
      const updated = await api.editMessage(token, editTarget.id, {
        operation_id: operation.operation_id, expected_content_version: operation.version, content: operation.content,
      });
      upsertMessage(updated, true);
      editLockRef.current = false;
      cancelEditing();
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        try {
          const current = await api.getMessage(token, editTarget.id);
          upsertMessage(current, true);
          setEditTarget(prev => prev && prev.id === current.id ? { ...prev, version: current.content_version || 0, original: current.content } : prev);
          editOperationRef.current = null;
        } catch { /* Keep the draft and its original operation if resync is unavailable. */ }
      }
      setInteractionNotice({ text: userError(error, t('ui.couldNotSaveTheEditTrySavingAgain')) });
    } finally {
      setOptimisticEdits(prev => { const next = { ...prev }; delete next[editTarget.id]; return next; });
      editLockRef.current = false;
      setEditSaving(false);
    }
  };

  const sendReaction = (message: ChatMessage, emoji: ReactionEmoji) => {
    if (!channel.react || !user || message.status !== 'sent' || message.id.startsWith('local-') || retiredRef.current) return;
    setInteractionNotice(null);
    reactionQueueRef.current?.toggle(message.id, emoji);
  };

  const handleSendMessage = async () => {
    if (!canCompose) return;
    if (editTarget) { await saveEdit(); return; }
    if (!user || !conversationId || retiredRef.current || photoPreparing || (!inputText.trim() && !photoDraft)) return;

    const content = inputText.trim();
    const clientId = photoDraft?.client_id || createClientId();
    const optimisticMessage: ChatMessage = {
      id: `local-${clientId}`,
      client_id: clientId,
      conversation_id: conversationId,
      sender_id: user.id,
      sender_nickname: user.nickname,
      content,
      message_type: photoDraft ? 'image' : 'text',
      media_url: photoDraft?.uri,
      image_width: photoDraft?.width,
      image_height: photoDraft?.height,
      image_phase: photoDraft ? 'uploading' : undefined,
      timestamp: new Date().toISOString(),
      read_by: [user.id],
      status: 'sending',
      reply_to_id: replyTo?.id,
      reply_preview: replyTo?.preview,
    };

    setInputText('');
    setPhotoDraft(null);
    setPhotoPreviewOpen(false);
    setReplyTo(null);
    setInputContentHeight(48);
    upsertMessage(optimisticMessage);


    try {
      await sendMessageWithClientId(optimisticMessage);
    } catch (error) {
      console.error('Error sending message:', error);
      setMessageStatus(clientId, 'failed');
      const message =
        userError(error, t('ui.couldNotSendTheMessage'));
      if (optimisticMessage.message_type === 'image') setInteractionNotice({ text: message });
      else Alert.alert(t('ui.error'), message);
    }
  };

  const handleRetryMessage = async (message: ChatMessage) => {
    if (!message.client_id) return;
    if (messageOutbox.messages(conversationId).some(row => row.client_id === message.client_id)) messageOutbox.retry(message.client_id);
    else await sendMessageWithClientId(message);
  };

  const openProfile = () => {
    if (channel.official && conversation?.official_channel === true) { setChannelInfo(true); return; }
    if (conversationType !== 'direct' || !otherUserId) {
      return;
    }

    router.push({
      pathname: '/profile/[id]',
      params: { id: otherUserId, conversationId },
    });
  };

  const renderAvatar = () => {
    if (channel.official) return <ChannelAvatar />;
    const avatarUri = resolveMediaUrl(otherUserAvatar);

    if (conversationType === 'global') {
      return (
        <View style={styles.headerAvatar}>
          <Ionicons name="globe" size={22} color={colors.text} />
        </View>
      );
    }

    if (avatarUri && !headerAvatarFailed) {
      return (
        <Image
          source={{ uri: avatarUri }}
          style={styles.headerAvatarImage}
          onError={() => setHeaderAvatarFailed(true)}
        />
      );
    }

    return (
      <View style={styles.headerAvatar}>
        <Ionicons name="person" size={22} color={colors.text} />
      </View>
    );
  };

  const showMessageMenu = useCallback(async (message: ChatMessage) => {
    const key = messageKey(message);
    const request = ++menuRequestRef.current;
    // In-tree overlay does not steal TextInput/IME focus or alter the draft/caret.
    requestAnimationFrame(() => {
      if (request !== menuRequestRef.current) return;
      bubbleRefs.current.get(key)?.measureInWindow((x, y, width, height) => {
        if (request !== menuRequestRef.current || !width || !height || isMessageDeleted(deletedKeysRef.current, message)) return;
        setSelection({ key, anchor: { x, y, width, height } });
      });
    });
  }, [setSelection]);

  const handleMessageAction = async (message: ChatMessage, action: MessageAction) => {
    if (action === 'report') {
      if (reportAccess.available && reportAccess.userId && reportableMessage(message, user?.id) && !isMessageDeleted(deletedKeysRef.current, message)) {
        userReports.open({ kind: 'message', id: message.id, label: t('report.selectedMessage') }, reportAccess.userId, reportAccess.revision);
      }
      return;
    }
    if (!conversationActions(message, user?.id, channel).includes(action)) return;
    if (action === 'edit' && (photoDraft || photoPreparing)) return;
    if ((editLockRef.current && action !== 'copy') || ((action === 'edit' || action === 'forward') && (recorderState.isRecording || voiceUploading))) return;
    if (action === 'select') { setSelecting(true); setSelectedIds([message.id]); return; }
    if (action === 'hide') { await hideSelected([message.id]); return; }
    if (action === 'pin') { await control({ pinned_message_ids: pinIds.includes(message.id) ? pinIds.filter(id => id !== message.id) : [...pinIds, message.id].slice(-20) }); return; }
    if (action === 'save') { await saveMedia(message); return; }
    if (action === 'reply') {
      if (editTarget) cancelEditing();
      setReplyTo({ id: message.id, preview: replyPreview(message) });
      setInteractionNotice(null);
      requestAnimationFrame(() => inputRef.current?.focus());
    } else if (action === 'edit') {
      if (!editTarget) previousDraftRef.current = { text: inputText, reply: replyTo };
      setReplyTo(null);
      setEditTarget({ id: message.id, version: message.content_version || 0, original: message.content });
      editOperationRef.current = null;
      setInputText(message.content);
      setInputContentHeight(48);
      setInteractionNotice(null);
      requestAnimationFrame(() => inputRef.current?.focus());
    } else if (action === 'forward') {
      router.push({ pathname: '/forward/[id]', params: { id: message.id } });
    } else if (action === 'copy') {
      try { await Clipboard.setStringAsync(message.content); }
      catch { Alert.alert(t('ui.error'), t('ui.couldNotCopyTheText')); }
    } else if (action === 'retry') {
      await handleRetryMessage(message);
    } else {
      if (deletingRef.current.has(message.id)) return;
      const token = getAccessToken();
      if (!token) return;
      deletingRef.current.add(message.id);
      setPendingDeletes(prev => ({ ...prev, [message.id]: true }));
      try { applyDeletion(await api.deleteMessage(token, message.id)); }
      catch (error) { Alert.alert(t('ui.error'), userError(error, t('ui.couldNotDeleteTheMessage'))); }
      finally { deletingRef.current.delete(message.id); setPendingDeletes(prev => { const next = { ...prev }; delete next[message.id]; return next; }); }
    }
  };

  const scrollToOriginal = (id: string) => {
    readingIntent.explicit(); readingTarget.current = undefined; awaitingReadingOffset.current = null; setRestoringReading(false);
    const revision = ++navigationRevision.current, session = sessionGuard(), live = historyScope.ticket();
    const current = () => revision === navigationRevision.current && session() && live() && mountedRef.current && !retiredRef.current;
    navigator.cancel();
    if (!current()) return;
    nearBottomRef.current = false; setShowLatest(true); setNavigatingPin(true);
    void ensureTargetHistory(id, {
      current, contains: target => messagesRef.current.some(row => row.id === target && !isMessageDeleted(deletedKeysRef.current, row) && !deletingRef.current.has(target)),
      authorize: async target => {
        const token = getAccessToken(); if (!token) throw new Error(t('ui.yourSessionExpiredSignInAgain'));
        const message = await api.getMessage(token, target);
        if (message.conversation_id !== conversationId) throw new Error(t('ui.messageUnavailable'));
      },
      refresh: () => historyRefresh.flush(), hasOlder: () => hasOlder.current, page: () => loadOlder(true),
    }).then(found => {
      if (found && current()) navigator.start(id, current, () => { highlight(id); setNavigatingPin(false); });
      else if (mountedRef.current && revision === navigationRevision.current) setNavigatingPin(false);
    }).catch(error => { if (current()) { setNavigatingPin(false); setInteractionNotice({ text: userError(error, t('ui.messageUnavailable')), retry: () => scrollToOriginal(id) }); } });
  };
  const highlight = (id: string) => { if (highlightTimer.current) clearTimeout(highlightTimer.current); setHighlightedId(id); highlightTimer.current = setTimeout(() => setHighlightedId(null), 1400); };

  useFocusEffect(useCallback(() => { if (params.focusMessage) scrollToOriginal(String(params.focusMessage)); return () => { navigationRevision.current++; navigator.cancel(); setNavigatingPin(false); }; }
    // One navigation target; callbacks always read current rows through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  , [params.focusMessage, navigator]));

  const rowActions = useRef({ retry: handleRetryMessage, reaction: sendReaction, original: scrollToOriginal, menu: showMessageMenu, select: selectId, vote, reply: (item: ChatMessage) => { void handleMessageAction(item, 'reply'); } });
  useEffect(() => { rowActions.current = { retry: handleRetryMessage, reaction: sendReaction, original: scrollToOriginal, menu: showMessageMenu, select: selectId, vote, reply: (item: ChatMessage) => { void handleMessageAction(item, 'reply'); } }; });
  useEffect(() => { navigator.bind({
    rows: () => feedRef.current,
    scroll: index => flatListRef.current?.scrollToIndex({ index, animated: !readingIntent.restoring, viewPosition: 0.5 }),
    estimate: offset => flatListRef.current?.scrollToOffset({ offset, animated: false }),
    failed: id => { readingIntent.complete(); readingTarget.current = undefined; setRestoringReading(false); setNavigatingPin(false); setInteractionNotice({ text: t('ui.messageUnavailable'), retry: () => rowActions.current.original(id) }); },
  }); }, [navigator, readingIntent]);
  const captureReading = useCallback(() => {
    const live = historyScope.ticket();
    if (!live() || readingIntent.restoring || readingIntent.latestPending || !mountedRef.current) return;
    if (nearBottomRef.current) { if (!readingPosition.current?.latest) { readingPosition.current = { latest: true, offset: 0, absolute: 0, savedAt: Date.now() }; historyCache.position(conversationId, readingPosition.current); } return; }
    const row = messagesRef.current.find(row => visibleReadingIds.current.includes(row.id));
    const bubble = row && bubbleRefs.current.get(messageKey(row)), viewport = messageViewportRef.current;
    const current = sessionGuard(), revision = navigationRevision.current, distance = readingGeometry.current.offset;
    if (!row || !bubble || !viewport) return;
    viewport.measureInWindow((_x, top, _w, height) => bubble.measureInWindow((_bx, y, _bw, h) => {
      if (!height || !h || y + h <= top || y >= top + height || !current() || !live() || readingIntent.restoring || readingIntent.latestPending || revision !== navigationRevision.current || Math.abs(distance - readingGeometry.current.offset) > 1 || !mountedRef.current) return;
      readingPosition.current = { id: row.id, key: messageKey(row), timestamp: row.timestamp, offset: y - top, absolute: readingGeometry.current.offset, latest: false, savedAt: Date.now() };
      historyCache.position(conversationId, readingPosition.current);
    }));
  }, [readingIntent, conversationId, historyScope]);
  useEffect(() => { captureReadingAction.current = captureReading; }, [captureReading]);
  useEffect(() => { completeReadingAction.current = () => {
    const target = readingTarget.current;
    if (!target || !readingIntent.restoring || awaitingReadingOffset.current !== null || !readingGeometry.current.extent) return;
    const row = messagesRef.current.find(row => row.id === target.id), bubble = row && bubbleRefs.current.get(messageKey(row)), viewport = messageViewportRef.current;
    if (!bubble || !viewport || !visibleReadingIds.current.includes(target.id || '')) return;
    const current = sessionGuard();
    viewport.measureInWindow((_x, top, _w, height) => bubble.measureInWindow((_bx, y, _bw, h) => {
      if (!height || !h || !current() || readingTarget.current !== target || !readingIntent.restoring || awaitingReadingOffset.current !== null) return;
      const geometry = readingGeometry.current, offset = restoredOffset(geometry.offset, y - top, target.offset, geometry.extent, height);
      navigator.cancel();
      if (Math.abs(offset - geometry.offset) < 2) { readingIntent.complete(); readingTarget.current = undefined; setRestoringReading(false); captureReading(); }
      else { awaitingReadingOffset.current = offset; flatListRef.current?.scrollToOffset({ offset, animated: false }); }
    }));
  }; });
  useEffect(() => {
  restoreReadingAction.current = () => {
    const saved = readingPosition.current;
    if (!saved || saved.latest || params.focusMessage || retiredRef.current) { readingIntent.complete(); setRestoringReading(false); return; }
    const valid = readingIntent.begin(), session = sessionGuard(), live = historyScope.ticket();
    const current = () => valid() && session() && live() && mountedRef.current && !retiredRef.current;
    setRestoringReading(true); nearBottomRef.current = false; setShowLatest(true);
    const start = (id: string) => { if (current()) { readingTarget.current = { ...saved, id }; navigator.start(id, current, () => completeReadingAction.current()); } };
    if (messagesRef.current.some(row => row.id === saved.id || messageKey(row) === saved.key)) { const row = fallbackAnchor(saved, messagesRef.current); if (row) start(row.id); return; }
    void ensureTargetHistory(saved.id || '', {
      current, contains: id => messagesRef.current.some(row => row.id === id),
      authorize: async id => { const token = getAccessToken(); if (!token) throw new Error('No session'); const row = await api.getMessage(token, id); if (row.conversation_id !== conversationId) throw new Error('Message unavailable'); },
      refresh: () => historyRefresh.flush(), hasOlder: () => hasOlder.current, page: () => loadOlder(true),
    }).then(found => { if (found) start(saved.id!); else if (current()) { const fallback = fallbackAnchor(saved, messagesRef.current); if (fallback) start(fallback.id); else { readingIntent.complete(); setRestoringReading(false); } } }).catch(() => {
      if (!current()) return;
      const fallback = fallbackAnchor(saved, messagesRef.current);
      if (fallback) start(fallback.id); else { readingIntent.complete(); readingTarget.current = undefined; setRestoringReading(false); }
    });
  }; });
  useFocusEffect(useCallback(() => {
    let active = true; const current = sessionGuard();
    void historyCache.hydrate(conversationId).then(() => { if (active && current() && mountedRef.current && !params.focusMessage) restoreReadingAction.current(); });
    return () => { active = false; if (current() && readingPosition.current) historyCache.position(conversationId, readingPosition.current); readingIntent.explicit(); };
  }, [conversationId, params.focusMessage, readingIntent]));
  const retryRow = useCallback((item: ChatMessage) => { void rowActions.current.retry(item); }, []);
  const replyRow = useCallback((item: ChatMessage) => { rowActions.current.reply(item); }, []);
  const reactRow = useCallback((item: ChatMessage, emoji: ReactionEmoji) => { rowActions.current.reaction(item, emoji); }, []);
  const originalRow = useCallback((id: string) => { rowActions.current.original(id); }, []);
  const menuRow = useCallback((item: ChatMessage) => { void rowActions.current.menu(item); }, []);
  const selectRow = useCallback((id: string) => { rowActions.current.select(id); }, []);
  const voteRow = useCallback((item: ChatMessage, option: number) => { void rowActions.current.vote(item, option); }, []);
  const profileRow = useCallback((id: string) => router.push({ pathname: '/profile/[id]', params: { id, conversationId } }), [router, conversationId]);
  const renderMessage = ({ item }: { item: ChatMessage | DateRow }) => 'kind' in item ? <View style={styles.dateDivider}><Text style={styles.dateText}>{dateLabel(item.timestamp, locale, t('pass3.today'), t('pass3.yesterday'), new Date(dayClock))}</Text></View> : <MemoMessageRow reactEnabled={channel.react} visual={bubbleVisual} official={channel.official} item={item} own={item.sender_id === user?.id} showSender={bubbleStyle.senderLabels && senderLabelIds.has(item.id)} highlighted={highlightedId === item.id} onLayout={rowLayout}
    playbackVisible={visibility.get(messageKey(item))?.visible || false} visibilityEpoch={visibility.get(messageKey(item))?.epoch || 0}
    avatar={item.sender_id === user?.id ? user?.avatar : item.sender_id === otherUserId ? otherUserAvatar : undefined} selected={selectedMessage === item || selectedIds.includes(item.id)} read={Boolean(otherUserId && item.read_by?.includes(otherUserId)) || Boolean(item.is_read && otherUserReadOwnMessages)}
    voiceDisabled={recorderState.isRecording || voiceUploading} bubbleRefs={bubbleRefs} onMenu={menuRow} onRetry={retryRow}
    onReply={replyRow} onReaction={reactRow} onOriginal={originalRow} onOpen={setViewerId} onSelect={selecting ? selectRow : undefined} onProfile={profileRow} onVote={voteRow} />;

  const sendAttachment = (drafts: (AttachmentDraft | ReturnType<typeof stickerDraft>)[]) => {
    if (!canCompose || channel.official && drafts.some(draft => !['image', 'video'].includes(draft.message_type))) throw new Error(t('updates.readOnly'));
    if (!user || retiredRef.current) throw new Error(t('ui.chatUnavailable'));
    messageOutbox.enqueueMany(drafts.map(draft => {
      const clientId = draft.client_id || createClientId();
      return { ...draft, id: 'local-' + clientId, client_id: clientId, conversation_id: conversationId, sender_id: user.id, sender_nickname: user.nickname, timestamp: new Date().toISOString(), status: 'sending', read_by: [user.id], reply_to_id: replyTo?.id, reply_preview: replyTo?.preview } as OutboxMessage;
    }));
    setReplyTo(null);
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior="height"
      keyboardVerticalOffset={0}
    >
      <BlurTargetView ref={wallpaperTarget} style={StyleSheet.absoluteFill} pointerEvents="none"><Backdrop wallpaper={wallpaperFor(appearance, conversationId, user?.id)} /></BlurTargetView>
      <GlassSurface blurTarget={wallpaperTarget} style={[styles.header, { paddingTop: insets.top + 4 }]}>
        <TouchableOpacity style={styles.backButton} accessibilityLabel={t('ui.back')} hitSlop={2} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.headerProfile}
          onPress={openProfile}
          disabled={!channel.official && (conversationType !== 'direct' || !otherUserId)}
        >
          {renderAvatar()}
          <View style={styles.headerContent}>
            <Text style={styles.headerTitle} numberOfLines={1}>{conversationName}</Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {channel.official ? t(channel.publish ? 'updates.publishAccess' : 'updates.official') : !socketConnected ? t('ui.reconnecting') : typingUser
                ? t('ui.valueIsTyping', { p0: typingUser })
                : conversationType === 'global'
                ? t('ui.globalChat')
                : peerPresence}
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => setSheet('chat')} hitSlop={2} style={styles.backButton} accessibilityLabel={t('v2.chatMenu')}>
          <Ionicons name="ellipsis-horizontal" size={24} color={colors.textSecondary} />
        </TouchableOpacity>
      </GlassSurface>
      {activePin && <PinnedMessageBar snippet={conversation?.pinned_messages?.find((row: { id: string }) => row.id === activePin)?.snippet || t('functional.pinnedMessage')}
        index={pinIndex % pinIds.length} count={pinIds.length} busy={navigatingPin} onNavigate={() => scrollToOriginal(activePin)}
        onManage={!channel.official || channel.manage ? () => { void control({ pinned_message_ids: pinIds.filter(id => id !== activePin) }); } : undefined} onNext={() => setPinIndex(index => index + 1)} />}



      <View ref={messageViewportRef} style={{ flex: 1 }}><FlatList
        testID="chat-history"
        ref={flatListRef}
        data={feed}
        inverted
        initialNumToRender={12}
        maxToRenderPerBatch={8}
        windowSize={7}
        maintainVisibleContentPosition={{ minIndexForVisible: 0, ...(restoringReading ? {} : { autoscrollToTopThreshold: 80 }) }}
        onEndReached={() => { void loadOlder(); }}
        onEndReachedThreshold={0.3}
        ListFooterComponent={loadingOlder ? <ActivityIndicator color={colors.secondary} /> : null}
        ListEmptyComponent={channel.official && publicationsLoaded ? <Text style={{ color: colors.textSecondary, padding: channelAppearance.inset, textAlign: 'center', transform: [{ scaleY: -1 }] }}>{t('updates.empty')}</Text> : null}
        renderItem={renderMessage}
        keyExtractor={item => 'kind' in item ? item.id : messageKey(item)}
        showsVerticalScrollIndicator={false}
        onViewableItemsChanged={onViewableItemsChanged}
        onContentSizeChange={(_, height) => { readingGeometry.current.extent = height; navigator.contentSize(height); listLayout(); }}
        onLayout={event => { readingGeometry.current.viewport = event.nativeEvent.layout.height; listLayout(); }}
        onMomentumScrollEnd={() => { listLayout(); captureReading(); if (historyScope.ticket()() && readingPosition.current) historyCache.position(conversationId, readingPosition.current); }}
        onScrollEndDrag={captureReading}
        onScrollBeginDrag={() => { readingIntent.explicit(); readingTarget.current = undefined; awaitingReadingOffset.current = null; setRestoringReading(false); navigationRevision.current++; navigator.cancel(); setNavigatingPin(false); }}
        viewabilityConfig={{ itemVisiblePercentThreshold: 5 }}
        style={[styles.messageViewport, restoringReading && { opacity: 0 }]}
        contentContainerStyle={styles.messagesList}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onScroll={event => {
          const distance = distanceFromLatest(event.nativeEvent.contentOffset.y);
          readingIntent.scrolled(distance);
          readingGeometry.current = { offset: distance, extent: event.nativeEvent.contentSize.height, viewport: event.nativeEvent.layoutMeasurement.height };
          if (awaitingReadingOffset.current !== null && Math.abs(distance - awaitingReadingOffset.current) < 2) awaitingReadingOffset.current = null;
          const near = distance < 80;
          nearBottomRef.current = near;
          setShowLatest(latestControlVisible(distance, false));
          if (near) setNewCount(0);
          const { contentSize, layoutMeasurement } = event.nativeEvent;
          if (!near && contentSize.height - distance - layoutMeasurement.height < layoutMeasurement.height * 0.4) void loadOlder();
          captureReading();
          listLayout();
        }}
        scrollEventThrottle={16}
        onScrollToIndexFailed={info => navigator.unmeasured(info)}
      />
      <LatestControl visible={showLatest && !sheet && !attachmentKind && !stickersOpen && !selection && !viewerId && !expirationOpen && !photoPreviewOpen} count={newCount} onPress={() => { navigationRevision.current++; navigator.cancel(); setNavigatingPin(false); scrollToBottom(true); }} />
      {restoringReading && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', gap: spacing.sm }]}><ActivityIndicator color={colors.primary} /><Text style={{ color: colors.textSecondary, fontSize: fonts.sizes.sm }}>{t('pass5.restoringPosition')}</Text></View>}
      {interactionNotice && (interactionNotice.restriction ? <MessagingRestrictionNotice denial={interactionNotice.restriction} retry={interactionNotice.retry} dismiss={() => setInteractionNotice(null)} /> : <View style={styles.notice}>
        <Text numberOfLines={2} style={styles.noticeText}>{translateUiText(interactionNotice.text)}</Text>
        {interactionNotice.retry && <TouchableOpacity disabled={networkBusy} style={styles.noticeTarget} onPress={() => {
          if (!interactionNotice.network) { interactionNotice.retry?.(); return; }
          setNetworkBusy(true);
          void (async () => { try { if (user && !socketService.isConnected()) await socketService.connect(user.id); await historyRefresh.flush(); } finally { if (mountedRef.current) setNetworkBusy(false); } })();
        }} accessibilityRole="button" accessibilityLabel={t('ui.retryAction')}>{networkBusy ? <ActivityIndicator color={colors.secondary} /> : <Text style={styles.noticeAction}>{interactionNotice.actionLabel || t('ui.retry2')}</Text>}</TouchableOpacity>}
        <TouchableOpacity style={styles.noticeTarget} onPress={() => setInteractionNotice(null)} accessibilityRole="button" accessibilityLabel={t('ui.dismissNotice')}><Ionicons name="close" size={20} color={colors.textSecondary} /></TouchableOpacity>
      </View>)}</View>



      {selecting && <GlassSurface style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 }}>
        <Text numberOfLines={1} style={{ flex: 1, color: colors.text }}>{t('functional.selected', { count: selectedIds.length })}</Text>
        {!channel.official && <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('ui.deleteForMe')} disabled={selectionBusy || !selectedIds.length} style={{ minHeight: 48, minWidth: 48, justifyContent: 'center', alignItems: 'center' }} onPress={() => { void hideSelected(selectedIds); }}><Ionicons name="trash-outline" color={colors.error} size={22} /></TouchableOpacity>}
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('ui.forward')} disabled={selectionBusy || !selectedIds.length} style={{ minHeight: 48, minWidth: 48, justifyContent: 'center', alignItems: 'center' }} onPress={() => router.push({ pathname: '/forward/[id]', params: { id: selectedIds[0], ids: JSON.stringify(selectedIds) } })}><Ionicons name="arrow-redo-outline" color={colors.secondary} size={22} /></TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" disabled={selectionBusy} style={{ minHeight: 48, minWidth: 48, justifyContent: 'center', alignItems: 'center' }} onPress={() => { setSelecting(false); setSelectedIds([]); }} accessibilityLabel={t('functional.cancel')}><Ionicons name="close-outline" color={colors.text} size={24} /></TouchableOpacity>
      </GlassSurface>}
      {!canCompose ? <ComposerSafeArea><ChannelReadOnlyFooter /></ComposerSafeArea> : <ComposerSafeArea><GlassSurface blurTarget={wallpaperTarget} style={styles.composerGlass}>
      {(replyTo || editTarget) && <View style={styles.composerContext}>
        <View style={styles.contextBody}>
          {editTarget ? <>
            <Text style={styles.contextTitle}>{editingMessage ? t('ui.editMessage') : t('ui.messageDeletedOrUnavailable')}</Text>
            <Text style={styles.messageTime} numberOfLines={1}>{editTarget.original}</Text>
          </> : <ReplyReference preview={replyTo!.preview} />}
        </View>
        <TouchableOpacity disabled={editSaving} onPress={() => editTarget ? cancelEditing() : setReplyTo(null)} accessibilityLabel={editTarget ? t('ui.cancelEdit') : t('ui.cancelReply')} style={styles.contextCancel}>
          <Ionicons name="close" size={22} color={colors.textSecondary} />
        </TouchableOpacity>
      </View>}
      {photoPreparing && <View style={styles.photoDraft}><ActivityIndicator color={colors.secondary} /><Text style={styles.noticeText}>{t('ui.preparingPhoto')}</Text></View>}
      {photoDraft && <View style={styles.photoDraft}>
        <TouchableOpacity onPress={() => setPhotoPreviewOpen(true)} accessibilityLabel={t('ui.viewSelectedPhoto')}>
          <PreviewImage source={{ uri: photoDraft.uri }} contentFit="contain" allowDownscaling style={styles.photoDraftImage} onError={() => { setPhotoDraft(null); setInteractionNotice({ text: t('ui.selectedPhotoUnavailableSelectItAgain') }); }} />
        </TouchableOpacity>
        <View style={styles.contextBody}><Text style={styles.contextTitle}>{t('ui.photo')}</Text><Text style={styles.messageTime}>{t('ui.addACaptionOrSendWithoutOne')}</Text><Text style={styles.photoHint}>{t('ui.uploadsOnlyWhenYouSend')}</Text></View>
        <TouchableOpacity onPress={() => { setPhotoDraft(null); setPhotoPreviewOpen(false); }} style={styles.contextCancel} accessibilityLabel={t('ui.removeSelectedPhoto')}><Ionicons name="close" size={22} color={colors.textSecondary} /></TouchableOpacity>
      </View>}
      {recorderState.isRecording ? <View style={styles.inputContainer}>
        <View style={styles.recordingInfo}>
          <Ionicons name="radio-button-on" size={18} color={colors.error} />
          <Text style={styles.recordingText}>{t('ui.recording')}{formatDuration(recorderState.durationMillis)}</Text>
        </View>
        <TouchableOpacity hitSlop={2} style={styles.micButton} onPress={() => handleStopVoiceRecording(false)} disabled={voiceUploading} accessibilityLabel={t('ui.cancelRecording')}>
          <Ionicons name="close" size={24} color={colors.textSecondary} />
        </TouchableOpacity>
        <TouchableOpacity hitSlop={2} style={styles.sendButton} onPress={() => handleStopVoiceRecording(true)} disabled={voiceUploading} accessibilityLabel={t('ui.sendVoiceMessage')}>
          {voiceUploading ? <ActivityIndicator color={colors.text} /> : <Ionicons name="send" size={20} color={colors.text} />}
        </TouchableOpacity>
      </View> : <View style={styles.inputContainer}>
        {!editTarget && <TouchableOpacity hitSlop={4} style={styles.attachmentButton} onPress={() => setSheet('attachments')} disabled={voiceUploading || photoPreparing} accessibilityLabel={t('v2.attachments')}><Ionicons name="add-circle-outline" size={24} color={photoPreparing ? colors.textSecondary : colors.secondary} /></TouchableOpacity>}
        {!channel.official && !editTarget && !photoDraft && <TouchableOpacity style={[styles.attachmentButton, { minWidth: stickerAppearance.target }]} onPress={() => setStickersOpen(true)} disabled={voiceUploading || photoPreparing} accessibilityRole="button" accessibilityLabel={t('stickers.title')}><Ionicons name="happy-outline" size={22} color={colors.secondary} /></TouchableOpacity>}
        {!channel.official && !editTarget && !photoDraft && <TouchableOpacity hitSlop={2} style={styles.micButton} onPress={handleStartVoiceRecording} disabled={voiceUploading || photoPreparing} accessibilityLabel={t('ui.recordVoiceMessage')}>
          {voiceUploading ? <ActivityIndicator size="small" color={colors.textSecondary} /> : <Ionicons name="mic" size={24} color={colors.primary} />}
        </TouchableOpacity>}
        <TextInput
          ref={inputRef}
          style={[styles.input, { height: composerSize.height }]}
          placeholder={photoDraft ? t('ui.photoCaption') : t('ui.message')}
          placeholderTextColor={colors.textSecondary}
          value={inputText}
          onChangeText={handleInputChange}
          multiline
          textAlignVertical="top"
          scrollEnabled={composerSize.scrollEnabled}
          onContentSizeChange={event => setInputContentHeight(event.nativeEvent.contentSize.height)}
          accessibilityLabel={t('ui.message2')}
          maxLength={editTarget || channel.official && !photoDraft ? 10000 : 1000}
          editable={!editSaving}
        />
        <TouchableOpacity
          hitSlop={2}
          style={[styles.sendButton, !canSendText && styles.sendButtonDisabled]}
          onPress={handleSendMessage}
          disabled={!canSendText}
          accessibilityLabel={editTarget ? t('ui.saveEdit') : photoDraft ? t('ui.sendPhoto') : t('ui.sendMessage')}
        >
          {editSaving ? <ActivityIndicator color={colors.text} /> : <Ionicons
            name={editTarget ? 'checkmark' : 'send'}
            size={20}
            color={canSendText ? colors.text : colors.textSecondary}
          />}
        </TouchableOpacity>
      </View>}
      </GlassSurface></ComposerSafeArea>}
      {attachmentKind && <AttachmentComposer kind={attachmentKind} onClose={() => setAttachmentKind(null)} onSend={sendAttachment} />}
      {stickersOpen && <StickerPicker onClose={() => setStickersOpen(false)} onSend={draft => sendAttachment([draft])} />}
      {expirationOpen && <ActionsSheet title={t('functional.expirationHint')} onClose={() => setExpirationOpen(false)} items={([0, 3600, 86400, 604800] as const).map((seconds, index) => ({ icon: 'timer-outline' as const, label: t((['functional.expirationOff', 'functional.expirationHour', 'functional.expirationDay', 'functional.expirationWeek'] as const)[index]), onPress: () => { setExpirationOpen(false); const token = getAccessToken(); const current = sessionGuard(); if (token) void api.expiration(token, conversationId, seconds).then(data => { if (current() && mountedRef.current) setConversation((previous: any) => mergeChatControl(previous, data)); }).catch(error => { if (current() && mountedRef.current) setInteractionNotice({ text: userError(error) }); }); } }))} />}
      {sheet && <ActionsSheet layout={sheet === 'attachments' ? 'grid' : 'list'} title={t(sheet === 'attachments' ? 'v2.attachments' : 'v2.chatMenu')} onClose={() => setSheet(null)} items={sheet === 'attachments' ? [
        ...(['image', 'video', 'video_circle', 'file', 'music', 'contact', 'location', 'poll'] as const).map((key, index) => ({ key, label: t((['media.photo', 'refine.video', 'functional.circle', 'refine.file', 'refine.music', 'refine.contact', 'refine.location', 'refine.poll'] as const)[index]), icon: (['image-outline', 'film-outline', 'videocam-outline', 'document-outline', 'musical-notes-outline', 'person-outline', 'location-outline', 'stats-chart-outline'] as const)[index], onPress: () => { setSheet(null); setAttachmentKind(key); } })).filter(item => ['image', 'video', 'music', 'file'].includes(item.key) && (!channel.official || ['image', 'video'].includes(item.key))),
      ] : [
        ...(conversationType === 'direct' && otherUserId ? [{ label: t('ui.profile'), icon: 'person-outline' as const, onPress: () => { setSheet(null); openProfile(); } }] : []),
        { label: t('functional.search'), icon: 'search-outline', onPress: () => { setSheet(null); router.push({ pathname: '/chat-search/[id]', params: { id: conversationId } }); } },
        { label: t(conversation?.muted ? 'functional.unmute' : 'refine.mute'), icon: conversation?.muted ? 'notifications-outline' : 'notifications-off-outline', onPress: () => { setSheet(null); void control({ muted: !conversation?.muted }); } },
      ]} />}
      {channelInfo && channel.official && <UpdatesInfo close={() => setChannelInfo(false)} />}
      {selectedMessage && selection && (
        <MessageContextMenu
          blurTarget={wallpaperTarget}
          pinned={pinIds.includes(selectedMessage.id)}
          key={selection.key}
          anchor={selection.anchor}
          own={selectedMessage.sender_id === user?.id}
          actions={selectedActions}
          onDismiss={() => setSelection(null)}
          onAction={action => { void handleMessageAction(selectedMessage, action); }}
          ownReaction={selectedMessage.own_reaction?.emoji}
          onReact={channel.react && selectedMessage.status === 'sent' && !selectedMessage.id.startsWith('local-')
            ? emoji => { void sendReaction(selectedMessage, emoji); } : undefined}
          preview={
            <View style={[ui.bubble, selectedMessage.sender_id === user?.id ? ui.outgoing : ui.incoming]}>
              {selectedMessage.forwarded_from && <Text style={styles.forwardedLabel}>{t('ui.forwardedFrom')}{selectedMessage.forwarded_from.sender_nickname}</Text>}
              {selectedMessage.reply_to_id && <ReplyReference preview={selectedMessage.reply_preview} />}
              {selectedMessage.message_type === 'voice' ? (
                <View style={styles.voiceBubble}>
                  <Ionicons name="mic-outline" size={22} color={colors.secondary} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.messageText}>{t('ui.voiceMessage')}</Text>
                    <Text style={styles.messageTime}>{formatDuration(selectedMessage.duration_ms)}</Text>
                  </View>
                </View>
              ) : selectedMessage.message_type === 'image' ? <ImageBubble key={selectedMessage.media_url} mediaUrl={selectedMessage.media_url} thumbnailUrl={selectedMessage.thumbnail_url} width={selectedMessage.image_width} height={selectedMessage.image_height} caption={selectedMessage.content} /> : <Text style={styles.messageText}>{selectedMessage.content}</Text>}
            </View>
          }
        />
      )}
      {viewerMessage?.media_url && <ImageViewer key={viewerMessage.id} mediaUrl={viewerMessage.media_url} width={viewerMessage.image_width} height={viewerMessage.image_height} caption={viewerMessage.content} author={viewerMessage.sender_nickname} onSave={async () => { await saveChatMedia(viewerMessage); }} onClose={() => setViewerId(null)} />}
      {photoPreviewOpen && photoDraft && <ImageViewer key={photoDraft.client_id} mediaUrl={photoDraft.uri} width={photoDraft.width} height={photoDraft.height} caption={inputText} author={t('ui.photoPreview')} onClose={() => setPhotoPreviewOpen(false)} />}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  dateDivider: { height: 34, alignItems: 'center', justifyContent: 'center' },
  dateText: { color: colors.textSecondary, backgroundColor: colors.glass, fontSize: 11, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  highlightedBubble: { borderColor: colors.secondary, backgroundColor: colors.outgoing },
  composerGlass: { marginHorizontal: 8, marginBottom: 6, borderRadius: 25, backgroundColor: colors.glass },
  attachmentButton: { paddingVertical: spacing.sm, minWidth: 40, minHeight: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 0 },
  photoDraft: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderTopColor: colors.border, backgroundColor: 'transparent', borderTopWidth: 0, padding: 12 },
  photoDraftImage: { width: 88, height: 88, borderRadius: 8, backgroundColor: '#080a10' },
  photoHint: { color: colors.textSecondary, fontSize: 10, marginTop: 6 },
  notice: { position: 'absolute', bottom: 8, left: 12, right: 70, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.surfaceLight, paddingHorizontal: 8, borderRadius: 12, borderWidth: 1, borderColor: colors.border, elevation: 4 },
  noticeTarget: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  noticeText: { flex: 1, color: colors.textSecondary, fontSize: 12 },
  noticeAction: { color: colors.secondary, fontSize: 12, fontWeight: '600' },
  composerContext: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md, borderTopColor: colors.border, backgroundColor: 'transparent', borderTopWidth: 0, paddingTop: 12 },
  contextBody: { flex: 1 }, contextTitle: { color: colors.secondary, fontSize: 13, fontWeight: '600', marginBottom: 4 },
  contextCancel: { padding: 8, minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  forwardedLabel: { color: colors.secondary, fontSize: 11, marginBottom: spacing.sm },
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: { flexDirection: 'row', alignItems: 'center', padding: 8, borderBottomColor: colors.border, backgroundColor: colors.glass, borderWidth: 0, borderBottomWidth: 1, borderRadius: 0 },
  backButton: { marginRight: 2, minHeight: 48, width: 44, justifyContent: 'center', alignItems: 'center' },
  headerProfile: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    marginRight: spacing.md,
  },
  headerAvatarImage: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.surfaceLight,
    marginRight: spacing.md,
  },
  headerContent: {
    flex: 1,
  },
  headerTitle: { color: colors.text, fontSize: 16, fontWeight: '600' },
  headerSubtitle: {
    fontSize: fonts.sizes.xs,
    color: colors.textSecondary,
    marginTop: 2,
  },
  connectionBanner: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.warning,
  },
  connectionBannerText: {
    color: colors.background,
    fontSize: fonts.sizes.xs,
    fontWeight: '600',
  },
  messagesList: { padding: spacing.md, paddingHorizontal: 12, paddingVertical: 12 },
  messageViewport: { flex: 1 },
  messageContainer: messageChrome.row,
  ownMessage: {
    alignSelf: 'flex-end',
    alignItems: 'flex-end',
  },
  otherMessage: {
    alignSelf: 'flex-start',
    alignItems: 'flex-start',
  },
  messageText: { fontSize: 15, color: colors.text, lineHeight: 21 },
  selectedBubble: { borderColor: colors.secondary, shadowColor: colors.secondary, shadowOpacity: 0.35, shadowRadius: 8, shadowOffset: { width: 0, height: 0 }, elevation: 3 },
  voiceBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minWidth: 160,
    minHeight: 48,
  },
  voicePlayButton: { width: 36, height: 36, borderRadius: 18, justifyContent: 'center', alignItems: 'center', borderWidth: 1, backgroundColor: colors.text, borderColor: colors.text },
  voicePlayButtonActive: { backgroundColor: colors.secondary },
  voiceWave: { flexDirection: 'row', alignItems: 'center', flex: 1, gap: 3 },
  voiceBar: { borderRadius: 2, backgroundColor: colors.secondary, width: 3 },
  voiceBarActive: { backgroundColor: colors.secondary },
  voiceDuration: { fontSize: fonts.sizes.sm },
  ownMessageText: {
    color: colors.text,
  },
  otherMessageText: {
    color: colors.text,
  },
  circleBubble: { padding: 0, backgroundColor: 'transparent', borderWidth: 0, borderColor: 'transparent', borderRadius: 96 },
  mediaBubble: { width: 252, maxWidth: '100%' },
  mediaCard: { backgroundColor: colors.incoming, borderColor: colors.border },
  messageMeta: { height: 24, maxWidth: '100%', paddingHorizontal: 2, flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2, marginHorizontal: 2 },
  metaTime: { backgroundColor: colors.glass, borderRadius: 5, paddingHorizontal: 3, fontSize: 10 },
  messageTime: {
    fontSize: fonts.sizes.xs,
    color: colors.textSecondary,
  },
  readStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  statusSending: {
    fontSize: fonts.sizes.xs,
    color: colors.warning,
  },
  statusSent: {
    fontSize: fonts.sizes.xs,
    color: colors.textSecondary,
  },
  statusRead: {
    color: colors.secondary,
  },
  statusFailed: {
    fontSize: fonts.sizes.xs,
    color: colors.error,
  },
  retryButton: {
    minHeight: 44,
    minWidth: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  typingBar: { paddingHorizontal: spacing.md, paddingBottom: spacing.xs, backgroundColor: colors.glass, marginHorizontal: 12, borderRadius: 12, paddingTop: 6 },
  typingText: {
    color: colors.secondary,
    fontSize: fonts.sizes.xs,
  },
  inputContainer: { flexDirection: 'row', borderTopColor: colors.border, alignItems: 'flex-end', padding: 4, borderTopWidth: 0, backgroundColor: 'transparent', gap: 2 },
  input: { flex: 1, paddingVertical: 10, fontSize: 15, lineHeight: 22, color: colors.text, borderColor: colors.border, backgroundColor: colors.glass, borderRadius: 20, borderWidth: 0, paddingHorizontal: 10 },
  micButton: { height: 44, justifyContent: 'center', alignItems: 'center', borderRadius: borderRadius.md, backgroundColor: 'transparent', marginRight: 0, width: 44, minHeight: 44 },
  recordingInfo: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  recordingText: { color: colors.text, fontSize: fonts.sizes.md },
  sendButton: { justifyContent: 'center', alignItems: 'center', width: 44, height: 44, marginLeft: 0, borderRadius: 22, padding: 10, backgroundColor: colors.primaryDeep },
  sendButtonDisabled: {
    backgroundColor: colors.surfaceLight,
  },
});
