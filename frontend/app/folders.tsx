import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Crypto from 'expo-crypto';
import { SettingsPage } from '../components/ui/SettingsPage';
import { GlassSurface, PrimaryButton, ui } from '../components/ui/primitives';
import { FolderIconButton, folderStyles } from '../components/chat/FolderChrome';
import { folderAppearance, colors, spacing } from '../constants/theme';
import { chatFolders, useChatFolders } from '../services/chatFolders';
import { ChatFolder, FolderSnapshot, moveFolder } from '../services/chatFoldersCore';
import { api } from '../services/api';
import { sessionGuard } from '../services/functionalChat';
import { useUserStore } from '../stores/userStore';
import { useTranslation, userError, previewText } from '../localization';
import { UPDATES_NAME, updatesPolicy } from '../services/officialUpdates';
import { showNotice } from '../stores/noticeStore';

const styles = folderStyles();
type Editor = { folder: ChatFolder; base: FolderSnapshot; creating: boolean };
export default function FoldersScreen() {
  const { t } = useTranslation(), state = useChatFolders();
  const [editor, setEditor] = useState<Editor | null>(null), [chats, setChats] = useState<any[]>([]);
  const [chatError, setChatError] = useState<unknown>(), [chatsLoading, setChatsLoading] = useState(false);
  const user = useUserStore(value => value.user);
  const lifetime = useRef(true), chatRequest = useRef(0);
  useEffect(() => { lifetime.current = true; return () => { lifetime.current = false; }; }, []);
  const loadChats = useCallback(() => {
    const session = sessionGuard(), request = ++chatRequest.current; let active = true;
    const current = () => active && session() && lifetime.current && request === chatRequest.current;
    const account = useUserStore.getState(), token = account.getAccessToken();
    if (!token || !account.user) return () => { active = false; };
    setChatsLoading(true); setChatError(undefined);
    void api.getConversations(token, account.user.id).then(rows => { if (current()) setChats(rows); })
      .catch(error => { if (current()) setChatError(error); }).finally(() => { if (current()) setChatsLoading(false); });
    return () => { active = false; };
  }, []);
  useFocusEffect(useCallback(() => { void chatFolders.refresh(); return loadChats(); }, [loadChats]));
  const label = (chat: any) => updatesPolicy(chat).official ? UPDATES_NAME : chat.type === 'global' ? t('ui.globalChat') : chat.other_user?.nickname || chat.name || t('ui.chat');
  const openEditor = (folder?: ChatFolder) => setEditor({ creating: !folder, folder: folder ? { ...folder, conversation_ids: [...folder.conversation_ids] } :
    { id: Crypto.randomUUID(), name: '', conversation_ids: [] }, base: { version: state.version, folders: state.folders } });
  const save = async () => {
    if (!editor || !editor.folder.name.trim()) return;
    const current = sessionGuard(), folder = { ...editor.folder, name: editor.folder.name.trim() };
    const folders = editor.creating ? [...editor.base.folders, folder] : editor.base.folders.map(item => item.id === folder.id ? folder : item);
    if (await chatFolders.save(folders, editor.base.version) && current() && lifetime.current) setEditor(null);
  };
  const remove = () => {
    if (!editor) return;
    const current = sessionGuard(), draft = editor;
    showNotice({ titleKey: 'folders.delete', messageKey: 'folders.deleteConfirm', confirmKey: 'ui.delete', onConfirm: () => {
      if (!current() || !lifetime.current) return;
      void chatFolders.save(draft.base.folders.filter(folder => folder.id !== draft.folder.id), draft.base.version).then(ok => {
        if (ok && current() && lifetime.current) setEditor(null);
      });
    } });
  };
  const reload = async () => {
    const current = sessionGuard(); await chatFolders.refresh();
    if (!current() || !lifetime.current || chatFolders.getSnapshot().error) return;
    const latest = chatFolders.getSnapshot();
    setEditor(previous => {
      if (!previous) return null;
      const saved = latest.folders.find(folder => folder.id === previous.folder.id);
      return previous.creating ? { ...previous, base: latest } : saved ? { ...previous, folder: saved, base: latest } : null;
    });
  };
  return <SettingsPage title={t(editor ? (editor.creating ? 'folders.create' : 'folders.edit') : 'folders.title')}>
    {state.loading && <ActivityIndicator color={colors.primary} />}
    {Boolean(state.error) && <GlassSurface style={{ padding: spacing.sm, gap: spacing.sm }}>
      <Text style={{ color: colors.error }}>{userError(state.error, t('folders.loadFailed'))}</Text>
      <TouchableOpacity accessibilityRole="button" style={styles.target} onPress={() => { void reload(); }} disabled={state.loading || state.saving}><Text style={styles.title}>{t('folders.reload')}</Text></TouchableOpacity>
    </GlassSurface>}
    {editor ? <>
      <GlassSurface style={{ padding: spacing.md, gap: spacing.sm }}>
        <Text style={styles.title}>{t('folders.name')}</Text>
        <TextInput accessibilityLabel={t('folders.name')} value={editor.folder.name} maxLength={32} autoFocus style={ui.input}
          placeholder={t('folders.namePlaceholder')} placeholderTextColor={colors.textSecondary}
          editable={!state.saving} onChangeText={name => setEditor(previous => previous ? { ...previous, folder: { ...previous.folder, name } } : null)} />
        <Text style={styles.detail}>{t('folders.chooseChats')}</Text>
        {chatsLoading && <ActivityIndicator color={colors.primary} />}
        {Boolean(chatError) && <><Text style={{ color: colors.error }}>{userError(chatError)}</Text><TouchableOpacity accessibilityRole="button" style={styles.target} onPress={loadChats}><Text style={styles.title}>{t('ui.retry')}</Text></TouchableOpacity></>}
        {!chatsLoading && !chatError && !chats.length && <Text style={styles.detail}>{t('ui.noChatsYet')}</Text>}
        {chats.map(chat => {
          const selected = editor.folder.conversation_ids.includes(chat.id);
          return <TouchableOpacity key={chat.id} accessibilityRole="checkbox" accessibilityLabel={label(chat)} accessibilityState={{ checked: selected }} disabled={state.saving}
            style={styles.row} onPress={() => setEditor(previous => previous ? { ...previous, folder: { ...previous.folder, conversation_ids: selected ?
              previous.folder.conversation_ids.filter(id => id !== chat.id) : [...previous.folder.conversation_ids, chat.id] } } : null)}>
            <Ionicons name={chat.type === 'global' ? 'globe-outline' : updatesPolicy(chat).official ? 'megaphone-outline' : 'chatbubble-outline'} size={folderAppearance.icon} color={colors.secondary} />
            <View style={{ flex: 1, gap: spacing.xs }}><Text numberOfLines={1} style={styles.title}>{label(chat)}</Text>
              <Text numberOfLines={1} style={styles.detail}>{chat.archived ? t('functional.archive') : previewText(chat.last_message_obj, t('ui.noMessagesYet'))}</Text></View>
            <Ionicons name={selected ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={selected ? colors.primary : colors.border} />
          </TouchableOpacity>;
        })}
        <Text style={styles.detail}>{t('folders.selected', { count: editor.folder.conversation_ids.length })}</Text>
      </GlassSurface>
      <PrimaryButton disabled={state.saving || !editor.folder.name.trim()} onPress={() => { void save(); }}><Text style={styles.title}>{state.saving ? t('folders.saving') : t('ui.save')}</Text></PrimaryButton>
      <TouchableOpacity accessibilityRole="button" disabled={state.saving} style={styles.target} onPress={() => setEditor(null)}><Text style={[styles.title, { textAlign: 'center' }]}>{t('ui.cancel')}</Text></TouchableOpacity>
      {!editor.creating && <TouchableOpacity accessibilityRole="button" disabled={state.saving} style={styles.target} onPress={remove}><Text style={{ color: colors.error, textAlign: 'center' }}>{t('folders.delete')}</Text></TouchableOpacity>}
    </> : <>
      <Text style={styles.detail}>{t('folders.hint')}</Text>
      {state.folders.map((folder, index) => <GlassSurface key={folder.id} style={styles.row}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={folder.name} disabled={state.saving} onPress={() => openEditor(folder)} style={[styles.row, { flex: 1, padding: 0 }]}>
          <Ionicons name="folder-outline" size={folderAppearance.icon} color={folderAppearance.primary} />
          <View style={{ flex: 1 }}><Text numberOfLines={1} style={styles.title}>{folder.name}</Text><Text style={styles.detail}>{t('folders.chatCount', { count: chats.filter(chat => folder.conversation_ids.includes(chat.id)).length })}</Text></View>
        </TouchableOpacity>
        <FolderIconButton icon="chevron-up" label={t('folders.moveUp', { name: folder.name })} disabled={state.saving || index === 0} onPress={() => { void chatFolders.save(moveFolder(state.folders, folder.id, -1), state.version); }} />
        <FolderIconButton icon="chevron-down" label={t('folders.moveDown', { name: folder.name })} disabled={state.saving || index === state.folders.length - 1} onPress={() => { void chatFolders.save(moveFolder(state.folders, folder.id, 1), state.version); }} />
      </GlassSurface>)}
      {state.loaded && !state.error && !state.folders.length && <Text style={styles.detail}>{t('folders.none')}</Text>}
      <PrimaryButton disabled={!user || !state.loaded || state.saving || state.folders.length >= 50} onPress={() => openEditor()}><Text style={styles.title}>{t('folders.create')}</Text></PrimaryButton>
    </>}
  </SettingsPage>;
}
