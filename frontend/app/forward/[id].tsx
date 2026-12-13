import { Backdrop } from '../../components/ui/Backdrop';
import { GlassSurface } from '../../components/ui/primitives';
import { t, useTranslation, userError, translateUiText, previewText } from '../../localization';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, FlatList, Image, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Crypto from 'expo-crypto';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '../../services/api';
import { ForwardAttempts } from '../../services/forwarding';
import { resolveMediaUrl } from '../../services/media';
import { useUserStore } from '../../stores/userStore';
import { sessionGuard } from '../../services/functionalChat';
import { updatesPolicy, UPDATES_NAME } from '../../services/officialUpdates';
import { borderRadius, colors, spacing } from '../../constants/theme';

type Person = { id: string; nickname: string; avatar?: string; status?: string };
type Conversation = { id: string; name?: string; type: string; other_user?: Person; official_channel?: boolean; can_publish?: boolean };
type Target = { key: string; label: string; conversation?: Conversation; person?: Person };

export default function ForwardScreen() {
  useTranslation();
  const { id, ids } = useLocalSearchParams<{ id: string; ids?: string }>();
  const sources = React.useMemo(() => { try { const values = ids ? JSON.parse(ids) : [id]; return Array.isArray(values) && values.length <= 100 && values.every(value => typeof value === 'string') ? [...new Set<string>(values)] : [id]; } catch { return [id]; } }, [id, ids]);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, getAccessToken } = useUserStore();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const [searching, setSearching] = useState(false);
  const [sourceMessage, setSourceMessage] = useState<any>(null);
  const sourceText = previewText(sourceMessage);
  const [sending, setSending] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [failedTarget, setFailedTarget] = useState<Target | null>(null);
  const [failedAvatars, setFailedAvatars] = useState<Record<string, boolean>>({});
  const mounted = useRef(true);
  const locked = useRef(false);
  const attempts = useRef(new ForwardAttempts(() => Crypto.randomUUID()));

  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const load = useCallback(async () => {
    if (!user) { router.replace('/'); return; }
    const token = getAccessToken();
    if (!token) return;
    try {
      const source = await api.getMessage(token, id);
      const chats = await api.getConversations(token, user.id);
      if (!mounted.current) return;
      setSourceMessage(source);
      setConversations(chats); setReady(true);
    } catch (e) {
      if (mounted.current) setError(userError(e, t('ui.messageUnavailable')));
    } finally { if (mounted.current) setLoading(false); }
  }, [getAccessToken, id, router, user]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  useFocusEffect(useCallback(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => locked.current);
    return () => back.remove();
  }, []));

  useEffect(() => {
    let active = true;
    if (query.trim().length < 2) return;
    const timer = setTimeout(async () => {
      const token = getAccessToken();
      if (!token) { if (active) setSearching(false); return; }
      try {
        const result = await api.searchUsers(token, query.trim());
        if (active) setPeople(result.filter((person: Person) => person.id !== user?.id));
      } catch (e) {
        if (active) setError(userError(e, t('ui.couldNotSearchUsers')));
      } finally { if (active) setSearching(false); }
    }, 400);
    return () => { active = false; clearTimeout(timer); };
  }, [getAccessToken, query, user?.id]);

  const changeQuery = (value: string) => { setQuery(value); setPeople([]); setSearching(value.trim().length >= 2); };
  const retry = () => {
    if (failedTarget) { void send(failedTarget); return; }
    setLoading(true); setReady(false); setError(''); void load();
  };

  const send = async (target: Target) => {
    if (locked.current || !user || !ready) return;
    const token = getAccessToken();
    if (!token) return;
    locked.current = true; setSending(target.key); setError(''); setFailedTarget(null);
    const current = sessionGuard();
    try {
      const conversation = target.conversation || await api.createConversation(token, {
        type: 'direct', participants: [user.id, target.person!.id],
      });
      for (const source of sources) {
        if (!current()) throw new Error(t('ui.accountChangedTryAgain'));
        await api.forwardMessage(token, source, { conversation_id: conversation.id, client_id: attempts.current.forConversation(conversation.id + ':' + source) });
      }
      if (mounted.current && current()) router.replace({ pathname: '/chat/[id]', params: { id: conversation.id, name: target.label,
        type: conversation.type, otherUserId: target.person?.id || conversation.other_user?.id || '' } });
    } catch (e) {
      if (mounted.current && current()) { setError(userError(e, t('ui.couldNotForward'))); setFailedTarget(target); }
    } finally { locked.current = false; if (mounted.current) setSending(null); }
  };

  const text = query.trim().toLocaleLowerCase();
  const chats = conversations.filter(conversation => { const policy = updatesPolicy(conversation); return !policy.official || policy.publish; })
    .map(conversation => ({ key: `chat:${conversation.id}`, label: updatesPolicy(conversation).official ? UPDATES_NAME : conversation.type === 'global' ? t('ui.globalChat') : conversation.other_user?.nickname || t('ui.chat'), conversation }));
  const targets: Target[] = [...chats.filter(target => !text || target.label.toLocaleLowerCase().includes(text)),
    ...people.filter(person => !conversations.some(chat => chat.other_user?.id === person.id))
      .map(person => ({ key: `user:${person.id}`, label: person.nickname, person }))];

  return <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}><Backdrop subtle />
    <View style={styles.header}>
      <TouchableOpacity disabled={Boolean(sending)} onPress={() => router.back()} style={styles.back} accessibilityLabel={t('ui.cancelForwarding')}><Ionicons name="arrow-back" size={24} color={sending ? colors.textSecondary : colors.text} /></TouchableOpacity>
      <View style={styles.heading}><Text style={styles.title}>{t('ui.forwardMessage')}</Text><Text style={styles.subtitle}>{t('ui.chooseAChatOrSearchForAUser')}</Text></View>
    </View>
    {sending && <Text style={styles.empty}>{t('ui.forwardingMessage')}</Text>}
    {sourceText !== '' && <GlassSurface style={styles.source}><Ionicons name="arrow-redo-outline" size={18} color={colors.secondary} /><Text numberOfLines={2} style={styles.sourceText}>{sourceText}</Text></GlassSurface>}
    <GlassSurface style={styles.search}><Ionicons name="search" size={20} color={colors.textSecondary} /><TextInput value={query} onChangeText={changeQuery} placeholder={t('ui.searchRecipients')} placeholderTextColor={colors.textSecondary} style={styles.input} editable={!sending} accessibilityLabel={t('ui.searchRecipients')} /></GlassSurface>
    {error !== '' && <View style={styles.error}><Text style={styles.errorText}>{translateUiText(error)}</Text><TouchableOpacity disabled={Boolean(sending)} onPress={retry}><Text style={styles.retry}>{t('ui.retry2')}</Text></TouchableOpacity></View>}
    {loading ? <ActivityIndicator color={colors.secondary} style={styles.loader} /> : ready && <FlatList
      data={targets} keyExtractor={target => target.key} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      ListHeaderComponent={searching ? <ActivityIndicator color={colors.secondary} /> : null}
      ListEmptyComponent={!searching ? <Text style={styles.empty}>{text ? t('ui.nothingFound') : t('ui.noChatsYetSearchForAUserByNickname')}</Text> : null}
      renderItem={({ item }) => {
        const person = item.person || item.conversation?.other_user;
        const avatar = resolveMediaUrl(person?.avatar);
        return <TouchableOpacity disabled={Boolean(sending)} style={styles.target} onPress={() => void send(item)} accessibilityLabel={t('ui.forwardValue', { p0: item.label })}>
          {avatar && !failedAvatars[item.key] ? <Image source={{ uri: avatar }} style={styles.avatar} onError={() => setFailedAvatars(prev => ({ ...prev, [item.key]: true }))} />
            : <View style={[styles.avatar, styles.placeholder]}><Ionicons name={item.conversation?.type === 'global' ? 'people' : 'person'} size={22} color={colors.secondary} /></View>}
          <View style={styles.heading}><Text style={styles.name}>{item.label}</Text><Text style={styles.subtitle} numberOfLines={1}>{person?.status || (item.conversation?.type === 'global' ? t('ui.globalChat') : t('ui.directChat'))}</Text></View>
          {sending === item.key ? <ActivityIndicator color={colors.secondary} /> : <Ionicons name="arrow-redo" size={20} color={colors.secondary} />}
        </TouchableOpacity>;
      }} />}
  </View>;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background }, header: { flexDirection: 'row', alignItems: 'center', padding: 10, gap: 8 },
  back: { minWidth: 44, minHeight: 48, alignItems: 'center', justifyContent: 'center' }, heading: { flex: 1 }, title: { color: colors.text, fontWeight: '700', fontSize: 18 },
  subtitle: { color: colors.textSecondary, fontSize: 12, marginTop: 4 }, source: { flexDirection: 'row', gap: spacing.sm, marginHorizontal: 14, padding: 12, backgroundColor: colors.surface, borderRadius: borderRadius.md, borderLeftWidth: 2, borderLeftColor: colors.primary },
  sourceText: { flex: 1, color: colors.textSecondary, fontSize: 13 }, search: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, margin: spacing.md, paddingHorizontal: spacing.md, backgroundColor: colors.glass, borderRadius: 24 },
  input: { position: 'relative', zIndex: 1, flex: 1, color: colors.text, minHeight: 48 }, target: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderBottomWidth: 1, borderBottomColor: colors.border, marginHorizontal: 14, paddingHorizontal: 0, paddingVertical: 10 },
  avatar: { width: 44, height: 44, borderRadius: 22 }, placeholder: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceLight }, name: { color: colors.text, fontSize: 16 },
  error: { marginHorizontal: spacing.md, padding: spacing.sm, gap: spacing.sm }, errorText: { color: colors.error, fontSize: 13 }, retry: { color: colors.secondary, paddingVertical: spacing.sm },
  loader: { marginTop: spacing.xl }, empty: { textAlign: 'center', color: colors.textSecondary, margin: spacing.xl },
});
