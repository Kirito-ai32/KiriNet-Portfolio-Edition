import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Text, TextInput, TouchableOpacity } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SettingsPage } from '../../components/ui/SettingsPage';
import { GlassInput } from '../../components/ui/primitives';
import { api } from '../../services/api';
import { sessionGuard } from '../../services/functionalChat';
import { useUserStore } from '../../stores/userStore';
import { colors } from '../../constants/theme';
import { t, useTranslation, previewText, userError } from '../../localization';

export default function ChatSearch() {
  useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [query, setQuery] = useState(''), [rows, setRows] = useState<any[]>([]), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [next, setNext] = useState<number | null>(null), [retry, setRetry] = useState(0);
  const revision = useRef(0), locked = useRef(false);
  const input = useRef<TextInput>(null);
  const token = useUserStore(state => state.tokens?.access_token);
  const load = async (offset: number, request: number) => {
    if (!token || !query.trim()) return;
    const current = sessionGuard(); locked.current = true;
    setBusy(true); setError('');
    try {
      const result = await api.searchChat(token, id, query.trim(), offset);
      if (current() && request === revision.current) {
        setRows(prev => offset ? [...prev, ...result.messages.filter((row: any) => !prev.some(value => value.id === row.id))] : result.messages);
        setNext(result.next_offset);
      }
    } catch(e) { if (current() && request === revision.current) setError(userError(e)); }
    finally { locked.current = false; if (request === revision.current) setBusy(false); }
  };
  useEffect(() => {
    const request = ++revision.current;
    const timer = setTimeout(() => { setRows([]); setNext(null); setBusy(false); void load(0, request); }, 350);
    return () => { clearTimeout(timer); };
    // load reads this render's query/token; revision rejects late results.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, id, token, retry]);
  return <SettingsPage title={t('functional.search')}>
    <GlassInput ref={input} value={query} onChangeText={setQuery} placeholder={t('functional.search')} accessibilityLabel={t('functional.search')} autoFocus />
    {busy && <ActivityIndicator color={colors.primary} />}
    {error ? <TouchableOpacity onPress={() => setRetry(v => v + 1)} style={{ minHeight: 48 }}><Text style={{ color: colors.error }}>{error} · {t('ui.retry')}</Text></TouchableOpacity> : null}
    <FlatList scrollEnabled={false} data={rows} keyExtractor={row => row.id} ListEmptyComponent={!busy && query.trim() ? <Text style={{ color: colors.textSecondary }}>{t('ui.nothingFound')}</Text> : null}
      renderItem={({ item }) => <TouchableOpacity style={{ minHeight: 56, paddingVertical: 10 }} onPress={() => router.push({ pathname: '/chat/[id]', params: { id, focusMessage: item.id } })}>
        <Text style={{ color: colors.secondary }}>{item.sender_nickname}</Text><Text style={{ color: colors.text }} numberOfLines={3}>{previewText(item)}</Text>
      </TouchableOpacity>} />
    {next !== null && <TouchableOpacity disabled={busy} onPress={() => { void load(next, revision.current); }} style={{ minHeight: 48 }}><Text style={{ color: colors.secondary }}>{t('functional.more')}</Text></TouchableOpacity>}
  </SettingsPage>;
}
