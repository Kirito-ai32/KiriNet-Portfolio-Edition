import { Backdrop } from '../../components/ui/Backdrop';
import { ui } from '../../components/ui/primitives';
import { BlurTargetView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t, useTranslation, userError, previewText, translateUiText } from '../../localization';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useUserStore } from '../../stores/userStore';
import { api } from '../../services/api';
import { socketService } from '../../services/socket';
import { resolveMediaUrl } from '../../services/media';
import { ConversationContextMenu, DeleteScope } from '../../components/chat/ConversationContextMenu';
import { MessageAnchor } from '../../services/chatUx';
import { ConversationRemovals, conversationMessage, utcTime } from '../../services/conversationState';
import { ChannelAvatar } from '../../components/chat/OfficialChannel';
import { updatesPolicy, UPDATES_NAME } from '../../services/officialUpdates';
import { RefreshQueue } from '../../services/refreshQueue';
import { mergeMessage } from '../../services/messageState';
import * as Crypto from 'expo-crypto';
import { KeyboardController } from 'react-native-keyboard-controller';
import { changeChatControl, mergeChatControl, orderedChats, sessionGuard } from '../../services/functionalChat';
import { colors, fonts, spacing } from '../../constants/theme';
import { useMiniPlayerInset } from '../../components/media/MediaSessionHost';
import { chatFolders, useChatFolders } from '../../services/chatFolders';
import { folderChats } from '../../services/chatFoldersCore';
import { FolderRail, FolderIconButton } from '../../components/chat/FolderChrome';
import { ChatSwipeRow } from '../../components/chat/ChatSwipeRow';

export default function ChatsScreen() {
  useTranslation();
  const insets = useSafeAreaInsets();
  const miniInset = useMiniPlayerInset();
  const router = useRouter();
  const user = useUserStore(state => state.user);
  const getAccessToken = useUserStore(state => state.getAccessToken);
  const [conversations, setConversations] = useState<any[]>([]);
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchLoading, setSearchLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [openingUserId, setOpeningUserId] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [failedAvatars, setFailedAvatars] = useState<Record<string, boolean>>({});
  const requestRef = useRef(0);
  const removals = useRef(new ConversationRemovals());
  const cardRefs = useRef(new Map<string, View>());
  const menuRevision = useRef(0);
  const [selection, setSelection] = useState<{ id: string; anchor: MessageAnchor } | null>(null);
  const menuConversation = selection ? conversations.find(row => row.id === selection.id) : undefined;
  const [notice, setNotice] = useState<{ text: string; retry?: () => void } | null>(null);
  const [refreshQueue] = useState(() => new RefreshQueue(async () => {}));
  const menuBlurTarget = useRef<View>(null);
  const [archive, setArchive] = useState(false);
  const folders = useChatFolders();
  const [folderId, setFolderId] = useState<string | null>(null);
  const activeFolder = folders.folders.find(folder => folder.id === folderId);
  const controlJobs = useRef(new Set<string>());
  const [savingControls, setSavingControls] = useState<string[]>([]);
  const controlMounted = useRef(true);
  const swipeFocused = useRef(false);
  useEffect(() => { controlMounted.current = true; return () => { controlMounted.current = false; }; }, []);
  const control = async (id: string, changes: Record<string, boolean>) => {
    if (controlJobs.current.has(id)) return;
    const session = sessionGuard(), current = () => session() && controlMounted.current;
    controlJobs.current.add(id); setSavingControls([...controlJobs.current]); setNotice(null);
    try {
      const updated = await changeChatControl(id, changes);
      if (!current()) return;
      requestRef.current++;
      setConversations(prev => prev.map(row => row.id === id ? mergeChatControl(row, updated) : row));
      refreshQueue.schedule();
    }
    catch(error) { if (current()) setNotice({ text: userError(error), retry: () => { void control(id, changes); } }); }
    finally { controlJobs.current.delete(id); if (current()) setSavingControls([...controlJobs.current]); }
  };

  const loadConversations = useCallback(async () => {
    if (!user) return;

    const token = getAccessToken();
    if (!token) return;

    const requestId = ++requestRef.current;
    try {
      const data = await api.getConversations(token, user.id);
      if (requestId === requestRef.current) setConversations(previous => {
        const current = new Map(previous.map(item => [item.id, item]));
        return removals.current.filter(data.map((item: any) => {
          item = mergeChatControl(current.get(item.id), item);
          const latest = current.get(item.id)?.last_message_obj;
          return latest?.id === item.last_message_obj?.id && latest
            ? { ...item, last_message_obj: mergeMessage(latest, item.last_message_obj) } : item;
        }));
      });
    } catch (error) {
      if (requestId === requestRef.current) setNotice({ text: userError(error), retry: () => { refreshQueue.schedule(); } });
    }
  }, [getAccessToken, user, refreshQueue]);

  useEffect(() => { refreshQueue.setLoad(loadConversations); }, [loadConversations, refreshQueue]);
  useEffect(() => {
    const now = Date.now();
    const times = conversations.map(row => utcTime(row.last_message_obj?.expires_at)).filter(time => time > now);
    if (!times.length) return;
    const timer = setTimeout(() => refreshQueue.schedule(), Math.min(...times) - now + 20);
    return () => clearTimeout(timer);
  }, [conversations, refreshQueue]);
  useEffect(() => {
    refreshQueue.activate();
    if (!user) { router.replace('/'); return; }
    const newMessage = socketService.onNewMessage(message => {
      requestRef.current += 1;
      setConversations(prev => removals.current.filter(conversationMessage(prev, message, user.id,
        socketService.getActiveConversation() === message.conversation_id && socketService.isForeground())));
      refreshQueue.schedule();
    });
    const deleted = socketService.onMessageDeleted(() => { requestRef.current += 1; refreshQueue.schedule(); });
    const updated = socketService.onMessageUpdated(message => {
      setConversations(prev => prev.map(item => item.last_message_obj?.id === message.id
        ? { ...item, last_message_obj: mergeMessage(item.last_message_obj, message) } : item));
    });
    const read = socketService.onReadReceipt(event => {
      if (event.user_id !== user.id) return;
      requestRef.current += 1;
      setConversations(prev => prev.map(item => item.id === event.conversation_id && item.unread_count ? { ...item, unread_count: 0 } : item));
      refreshQueue.schedule();
    });
    const changed = socketService.onConversationChange(event => {
      requestRef.current += 1;
      if (event.event === 'conversation_hidden' || event.event === 'conversation_deleted') {
        removals.current.event(event);
        menuRevision.current += 1;
        setConversations(prev => removals.current.filter(prev));
        setSelection(prev => prev?.id === event.conversation_id ? null : prev);
      }
      refreshQueue.schedule();
    });
    const connection = socketService.onConnectionChange(connected => { if (connected) refreshQueue.schedule(); });
    refreshQueue.schedule();
    return () => { requestRef.current += 1; refreshQueue.dispose(); newMessage(); deleted(); updated(); read(); changed(); connection(); };
  }, [refreshQueue, router, user]);
  useFocusEffect(useCallback(() => { swipeFocused.current = true; refreshQueue.schedule(); void chatFolders.refresh(); return () => { swipeFocused.current = false; }; }, [refreshQueue]));
  useEffect(() => { void refreshQueue.flush().finally(() => setLoading(false)); }, [refreshQueue]);

  useEffect(() => {
    const searchText = query.trim();

    if (searchText.length < 2) {
      setSearchResults([]);
      setHasSearched(false);
      setSearchLoading(false);
      return;
    }

    let active = true;
    setSearchLoading(true);
    const timeout = setTimeout(async () => {
      const token = getAccessToken();
      if (!token || !user) {
        return;
      }

      try {
        setSearchLoading(true);
        const data = await api.searchUsers(token, searchText);
        if (!active) return;
        setSearchResults(data.filter((item: any) => item.id !== user.id));
        setHasSearched(true);
      } catch (error: any) {
        if (active) Alert.alert(t('ui.error'), userError(error, t('ui.couldNotSearchUsers')));
      } finally {
        if (active) setSearchLoading(false);
      }
    }, 400);

    return () => { active = false; clearTimeout(timeout); };
  }, [getAccessToken, query, user]);

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshQueue.flush();
    setRefreshing(false);
  };

  const openConversation = (conversation: any) => {
    const otherUser = conversation.other_user;

    router.push({
      pathname: '/chat/[id]',
      params: {
        id: conversation.id,
        name: conversation.name || otherUser?.nickname || t('ui.chat'),
        type: conversation.type,
        otherUserId: otherUser?.id || '',
        otherUserAvatar: otherUser?.avatar || '',
        otherUserStatus: otherUser?.status || '',
      },
    });
  };

  const openChatWithUser = async (selectedUser: any) => {
    if (!user || openingUserId) return;

    const token = getAccessToken();
    if (!token) return;

    try {
      setOpeningUserId(selectedUser.id);
      const latestConversations = await api.getConversations(token, user.id);
      setConversations(removals.current.filter(latestConversations));

      const existing = latestConversations.find(
        (conversation: any) =>
          conversation.type === 'direct' &&
          conversation.participants.includes(user.id) &&
          conversation.participants.includes(selectedUser.id)
      );

      const conversation =
        existing ||
        (await api.createConversation(token, {
          type: 'direct',
          participants: [user.id, selectedUser.id],
        }));

      router.push({
        pathname: '/chat/[id]',
        params: {
          id: conversation.id,
          name: selectedUser.nickname,
          type: 'direct',
          otherUserId: selectedUser.id,
          otherUserAvatar: selectedUser.avatar || '',
          otherUserStatus: selectedUser.status || '',
        },
      });
    } catch (error: any) {
      Alert.alert(t('ui.error'), userError(error, t('ui.couldNotOpenTheChat')));
    } finally {
      setOpeningUserId(null);
    }
  };

  const openProfile = (profileId: string) => {
    router.push({
      pathname: '/profile/[id]',
      params: { id: profileId },
    });
  };

  const formatTime = (timestamp: string) => {
    if (!timestamp) return '';

    const date = new Date(utcTime(timestamp));
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const hours = Math.floor(diff / (1000 * 60 * 60));

    if (hours < 1) return t('ui.now');
    if (hours < 24) return t('ui.valueh', { p0: hours });
    return t('ui.valued', { p0: Math.floor(hours / 24) });
  };

  const renderAvatar = (
    avatar: string | undefined,
    size: number,
    iconSize: number,
    isGlobal = false
  ) => {
    const avatarUri = resolveMediaUrl(avatar);
    const avatarStyle = {
      width: size,
      height: size,
      borderRadius: size / 2,
    };

    if (avatarUri && !isGlobal && !failedAvatars[avatarUri]) {
      return (
        <Image
          source={{ uri: avatarUri }}
          style={[styles.avatarImage, avatarStyle]}
          onError={() =>
            setFailedAvatars((prev) =>
              prev[avatarUri] ? prev : { ...prev, [avatarUri]: true }
            )
          }
        />
      );
    }

    return (
      <View style={[styles.avatar, avatarStyle, isGlobal && styles.avatarGlobal]}>
        <Ionicons
          name={isGlobal ? 'globe' : 'person'}
          size={iconSize}
          color={colors.text}
        />
      </View>
    );
  };

  const showConversationMenu = async (conversation: any) => {
    const revision = ++menuRevision.current;
    await KeyboardController.dismiss().catch(() => undefined);
    requestAnimationFrame(() => cardRefs.current.get(conversation.id)?.measureInWindow((x, y, width, height) => {
      if (revision === menuRevision.current && width && height) setSelection({ id: conversation.id, anchor: { x, y, width, height } });
    }));
  };

  const deleteConversation = async (conversation: any, scope: DeleteScope, operationId = Crypto.randomUUID()) => {
    const token = getAccessToken();
    if (!token || !removals.current.begin(conversation.id)) return;
    requestRef.current += 1;
    setConversations(prev => removals.current.filter(prev));
    setNotice(null);
    try {
      const result = await api.deleteConversation(token, conversation.id, scope, operationId);
      removals.current.event({ ...result, event: scope === 'all' ? 'conversation_deleted' : 'conversation_hidden' });
    } catch (error) {
      // Reload the current server state instead of rolling back an obsolete list snapshot.
      setNotice({ text: userError(error, t('ui.couldNotDeleteTheChat')), retry: () => { void deleteConversation(conversation, scope, operationId); } });
    } finally {
      removals.current.finish(conversation.id);
      requestRef.current += 1;
      refreshQueue.schedule();
    }
  };

  const renderConversation = ({ item }: any) => {
    const official = updatesPolicy(item).official;
    const isGlobal = item.type === 'global';
    const displayName = official ? UPDATES_NAME : isGlobal
      ? t('ui.globalChat')
      : item.other_user?.nickname || t('ui.user');
    const isOnline = isGlobal || item.other_user?.is_online;
    const unreadCount = item.unread_count || 0;
    const hasUnread = unreadCount > 0;

    return (
      <ChatSwipeRow id={item.id} pinned={item.pinned} archived={item.archived} official={official}
        enabled={!selection && !savingControls.includes(item.id)}
        allowed={() => swipeFocused.current && !controlJobs.current.has(item.id)}
        onControl={changes => { void control(item.id, changes); }}>
      {pressAllowed => (
      <TouchableOpacity
        ref={node => { if (node) cardRefs.current.set(item.id, node); else cardRefs.current.delete(item.id); }}
        style={[styles.conversationItem, selection?.id === item.id && { borderColor: colors.secondary }]}
        onPress={() => { if (pressAllowed()) openConversation(item); }}
        onLongPress={official ? undefined : () => { if (pressAllowed() && !controlJobs.current.has(item.id)) void showConversationMenu(item); }}
        accessibilityState={{ busy: savingControls.includes(item.id) }}
      >
        <View style={styles.avatarContainer}>
          {official ? <ChannelAvatar /> : renderAvatar(item.other_user?.avatar, 46, 22, isGlobal)}
          {!isGlobal && !official && (
            <View
              style={[
                styles.statusDot,
                { backgroundColor: isOnline ? colors.online : colors.offline },
              ]}
            />
          )}
        </View>

        <View style={styles.conversationContent}>
          <View style={styles.conversationHeader}>
            <Text
              style={[styles.conversationName, hasUnread && styles.conversationNameUnread]}
              numberOfLines={1}
            >
              {displayName}
            </Text>
            {official && <Ionicons name="checkmark-circle" size={14} color={colors.secondary} accessibilityLabel={t('updates.official')} />}
            {savingControls.includes(item.id) ? <ActivityIndicator size="small" color={colors.secondary} /> : item.pinned && <Ionicons name="pin" size={14} color={colors.secondary} />}
            {item.muted && <Ionicons name="notifications-off-outline" size={14} color={colors.textSecondary} />}
            {item.last_message_time && (
              <Text style={styles.conversationTime}>
                {formatTime(item.last_message_time)}
              </Text>
            )}
          </View>
          <Text
            style={[styles.conversationMessage, hasUnread && styles.conversationMessageUnread]}
            numberOfLines={1}
          >
            {hasUnread ? t('ui.newMessage') : ''}
            {previewText(item.last_message_obj, item.last_message || t('ui.noMessagesYet'))}
          </Text>
        </View>

        {hasUnread && (
          <View style={styles.unreadBadge}>
            <Text style={styles.unreadBadgeText}>
              {unreadCount > 99 ? '99+' : unreadCount}
            </Text>
          </View>
        )}
      </TouchableOpacity>
      )}
      </ChatSwipeRow>
    );
  };

  const renderSearchUser = ({ item }: any) => {
    const isOpening = openingUserId === item.id;

    return (
      <TouchableOpacity
        style={styles.searchItem}
        onPress={() => openChatWithUser(item)}
        disabled={isOpening}
      >
        <View style={styles.avatarContainer}>
          {renderAvatar(item.avatar, 46, 22)}
          <View
            style={[
              styles.statusDot,
              { backgroundColor: item.is_online ? colors.online : colors.offline },
            ]}
          />
        </View>

        <View style={styles.conversationContent}>
          <Text style={styles.conversationName} numberOfLines={1}>
            {item.nickname}
          </Text>
          <Text style={styles.conversationMessage} numberOfLines={1}>
            {item.status || t('ui.noStatus')}
          </Text>
        </View>

        {isOpening ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <View style={styles.searchActions}>
            <TouchableOpacity
              style={styles.profileButton}
              onPress={(event) => {
                event.stopPropagation();
                openProfile(item.id);
              }}
            >
              <Ionicons name="person-circle-outline" size={24} color={colors.textSecondary} />
            </TouchableOpacity>
            <Ionicons name="chatbubble-ellipses" size={22} color={colors.primary} />
          </View>
        )}
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const searchActive = query.trim().length >= 2;

  return (
    <BlurTargetView ref={menuBlurTarget} style={styles.container}>
      <Backdrop subtle />
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={styles.headerTitle}>{t('ui.chats')}</Text>
          <FolderIconButton icon="folder-open-outline" label={t('folders.manage')} onPress={() => router.push('/folders')} />
        </View>

        <View style={styles.searchWrap}>
          <Ionicons name="search" size={20} color={colors.textSecondary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('ui.searchUsers')}
            placeholderTextColor={colors.textSecondary}
            style={styles.searchInput}
            autoCapitalize="none"
            autoCorrect={false}
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={() => setQuery('')} hitSlop={14}>
              <Ionicons name="close-circle" size={20} color={colors.textSecondary} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {notice && <View style={{ padding: spacing.md }}><Text style={{ color: colors.error }}>{translateUiText(notice.text)}</Text>
        {notice.retry && <TouchableOpacity onPress={notice.retry}><Text style={{ color: colors.secondary }}>{t('ui.retry')}</Text></TouchableOpacity>}
      </View>}
      {selection && menuConversation && <ConversationContextMenu anchor={selection.anchor} direct={menuConversation.type === 'direct'}
        blurTarget={menuBlurTarget} avatar={resolveMediaUrl(menuConversation.other_user?.avatar)} global={menuConversation.type === 'global'}
        preview={<View style={{ paddingVertical: 10, gap: 4 }}><Text numberOfLines={1} style={{ color: colors.text, fontSize: 14, fontWeight: '600' }}>{menuConversation.type === 'global' ? t('ui.globalChat') : menuConversation.other_user?.nickname || t('ui.chat')}</Text>
          <Text numberOfLines={2} style={{ color: colors.textSecondary, fontSize: 12, lineHeight: 16 }}>{previewText(menuConversation.last_message_obj, menuConversation.last_message || t('ui.noMessagesYet'))}</Text></View>}
        pinned={menuConversation.pinned} muted={menuConversation.muted} archived={menuConversation.archived} markedUnread={menuConversation.marked_unread} onControl={changes => { void control(menuConversation.id, changes); }}
        onDismiss={() => { menuRevision.current += 1; setSelection(null); }} onDelete={scope => { void deleteConversation(menuConversation, scope); }} />}
      {searchActive ? (
        <View style={styles.listSection}>
          <Text style={styles.sectionTitle}>{t('ui.searchResults')}</Text>
          {searchLoading ? (
            <View style={styles.centerState}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={styles.stateText}>{t('ui.searchingUsers')}</Text>
            </View>
          ) : (
            <FlatList
              data={searchResults}
              renderItem={renderSearchUser}
              keyExtractor={(item) => item.id}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={[styles.listContent, { paddingBottom: 90 + miniInset }]}
              ListEmptyComponent={
                <View style={styles.centerState}>
                  <Ionicons
                    name={hasSearched ? 'person-remove-outline' : 'search-outline'}
                    size={48}
                    color={colors.textSecondary}
                  />
                  <Text style={styles.emptyText}>
                    {hasSearched ? t('ui.nothingFound') : t('ui.startSearching')}
                  </Text>
                  <Text style={styles.emptySubtext}>
                    {t('ui.tryAnotherNickname')}</Text>
                </View>
              }
            />
          )}
        </View>
      ) : (
        <View style={styles.listSection}>
          {!archive && <FolderRail folders={folders.folders} selected={activeFolder?.id || null} onSelect={setFolderId} />}
          {Boolean(folders.error) && <TouchableOpacity style={{ paddingHorizontal: spacing.md, minHeight: 48, justifyContent: 'center' }} onPress={() => { void chatFolders.refresh(); }}>
            <Text style={{ color: colors.error }}>{t('folders.loadFailed')} {t('ui.retry')}</Text>
          </TouchableOpacity>}
          <FlatList
            data={orderedChats(folderChats(conversations, activeFolder, archive))}
            ListHeaderComponent={<TouchableOpacity accessibilityRole="button" onPress={() => setArchive(value => !value)} style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 16 }}><Text style={{ color: colors.secondary }}>{archive ? t('ui.chats') : t('functional.archive')}</Text></TouchableOpacity>}
            renderItem={renderConversation}
            keyExtractor={(item) => item.id}
            contentContainerStyle={[styles.listContent, { paddingBottom: 90 + miniInset }]}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                tintColor={colors.primary}
              />
            }
            ListEmptyComponent={
              <View style={styles.centerState}>
                <Ionicons
                  name="chatbubbles-outline"
                  size={48}
                  color={colors.textSecondary}
                />
                <Text style={styles.emptyText}>{t(activeFolder ? 'folders.empty' : 'ui.noChatsYet')}</Text>
                <Text style={styles.emptySubtext}>
                  {t(activeFolder ? 'folders.emptyHint' : 'ui.searchForAUserToStartAConversation')}</Text>
              </View>
            }
          />
        </View>
      )}
    </BlurTargetView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background,
  },
  header: { paddingTop: spacing.xl + 20, borderBottomColor: colors.border, padding: 14, paddingBottom: 10, borderBottomWidth: 0 },
  headerTitle: { ...ui.title, fontWeight: 'bold', color: colors.text, fontSize: 24, letterSpacing: -0.8 },
  headerSubtitle: { color: colors.textSecondary, marginTop: spacing.xs, letterSpacing: 0, fontSize: 12 },
  searchWrap: { paddingHorizontal: spacing.md, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', minHeight: 48, backgroundColor: colors.glass, borderRadius: 16, marginTop: 12 },
  searchInput: { flex: 1, color: colors.text, marginHorizontal: spacing.sm, minHeight: 48, fontSize: 15 },
  listSection: {
    flex: 1,
  },
  sectionTitle: {
    fontSize: fonts.sizes.sm,
    color: colors.textSecondary,
    marginHorizontal: spacing.lg,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  listContent: { paddingBottom: 90 },
  conversationItem: { ...ui.row, flexDirection: 'row', padding: spacing.md, borderColor: colors.border, backgroundColor: 'transparent', borderWidth: 0, borderBottomWidth: 1, borderRadius: 0, paddingVertical: 9, paddingHorizontal: 0, marginHorizontal: 14, marginVertical: 0 },
  searchItem: { ...ui.row, flexDirection: 'row', padding: spacing.md, marginVertical: spacing.xs, borderColor: colors.border, alignItems: 'center', backgroundColor: 'transparent', borderWidth: 0, borderBottomWidth: 1, borderRadius: 0, marginHorizontal: 20, paddingHorizontal: 0 },
  avatarContainer: {
    position: 'relative',
  },
  avatar: {
    backgroundColor: colors.surfaceLight,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  avatarImage: {
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
  },
  avatarGlobal: { backgroundColor: colors.outgoing, borderColor: colors.primary },
  statusDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    position: 'absolute',
    bottom: 0,
    right: 0,
    borderWidth: 2,
    borderColor: colors.surface,
  },
  conversationContent: {
    flex: 1,
    marginLeft: 0,
    justifyContent: 'center',
  },
  conversationHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 3,
    gap: spacing.sm,
  },
  conversationName: {
    flexShrink: 1,
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  conversationNameUnread: { color: colors.text, fontWeight: '700' },
  conversationTime: {
    fontSize: fonts.sizes.xs,
    color: colors.textSecondary,
  },
  conversationMessage: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  conversationMessageUnread: {
    color: colors.text,
    fontWeight: '700',
  },
  unreadBadge: { borderRadius: 12, paddingHorizontal: spacing.xs, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginLeft: spacing.sm, backgroundColor: colors.primaryDeep, minWidth: 22, height: 22 },
  unreadBadgeText: { fontSize: fonts.sizes.xs, fontWeight: '800', color: colors.text },
  searchActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginLeft: spacing.sm,
  },
  profileButton: {
    padding: spacing.xs,
  },
  centerState: {
    flex: 1,
    minHeight: 300,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  emptyText: {
    fontSize: fonts.sizes.md,
    color: colors.text,
    marginTop: spacing.md,
    textAlign: 'center',
  },
  emptySubtext: {
    fontSize: fonts.sizes.sm,
    color: colors.textSecondary,
    marginTop: spacing.xs,
    textAlign: 'center',
  },
  stateText: {
    color: colors.textSecondary,
    fontSize: fonts.sizes.sm,
    marginTop: spacing.sm,
    textAlign: 'center',
  },
});
