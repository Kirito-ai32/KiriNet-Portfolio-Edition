import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Backdrop } from '../components/ui/Backdrop';
import { GlassSurface } from '../components/ui/primitives';
import { colors } from '../constants/theme';
import { useLanguageStore, useTranslation } from '../localization';
import { useUserStore } from '../stores/userStore';
import { worldSnapshot, ids } from './provider';
import { resolveLocalMedia } from './media';
export default function DemoLogin() {
  const { locale } = useTranslation(), ru = locale === 'ru', router = useRouter();
  const [users, setUsers] = useState<any[]>([]), [busy, setBusy] = useState(false), [error, setError] = useState('');
  useEffect(() => { void worldSnapshot().then(world => setUsers(world.users.filter(user => [ids.mira, ids.ren, ids.lumen].includes(user.id)))); }, []);
  const enter = async (user: any) => {
    setBusy(true); setError('');
    try { await useUserStore.getState().setUserAndTokens(user, { access_token: '', refresh_token: '' }); router.replace('/(tabs)/chats'); }
    catch { setError(ru ? 'Разрешите локальное хранилище в браузере.' : 'Please allow local browser storage.'); setBusy(false); }
  };
  return <View style={s.root}><Backdrop auth /><ScrollView contentContainerStyle={s.content}>
    <View style={s.language}>{(['ru', 'en'] as const).map(language => <TouchableOpacity key={language} accessibilityLabel={language === 'ru' ? 'Русский' : 'English'} onPress={() => { void useLanguageStore.getState().setPreference(language); }}><Text style={{ color: locale === language ? colors.secondary : colors.textSecondary, fontWeight: '600' }}>{language.toUpperCase()}</Text></TouchableOpacity>)}</View>
    <Text style={s.eyebrow}>PORTFOLIO EDITION</Text><Text style={s.brand}>Kiri<Text style={{ color: colors.primary }}>Net</Text></Text>
    <Text style={s.title}>{ru ? 'Ближе, чем кажется.' : 'Closer than it seems.'}</Text>
    <Text style={s.copy}>{ru ? 'Исследуйте оригинальный интерфейс. Без сервера, пароля и настоящих аккаунтов.' : 'Explore the original interface. No server, password or real accounts.'}</Text>
    <View style={{ gap: 12, marginTop: 25 }}>{users.map(user => <TouchableOpacity key={user.id} accessibilityRole="button" accessibilityLabel={`${ru ? 'Войти как' : 'Explore as'} ${user.nickname}`} disabled={busy} onPress={() => { void enter(user); }}>
      <GlassSurface style={s.card}><Image source={{ uri: resolveLocalMedia(user.avatar) }} style={s.avatar} /><View style={{ flex: 1 }}><Text style={s.name}>{user.nickname}</Text><Text style={s.detail}>{user.role === 'user' ? ru ? 'Чаты и медиа' : 'Chats and media' : `${user.role === 'owner' ? 'Owner' : 'Admin'} · Control Center`}</Text></View><Ionicons name="arrow-forward" color={colors.secondary} size={23} /></GlassSurface>
    </TouchableOpacity>)}</View>
    {busy && <ActivityIndicator color={colors.primary} />}{error && <Text accessibilityRole="alert" style={s.copy}>{error}</Text>}
    <View style={s.offline}><Ionicons name="shield-checkmark-outline" color={colors.secondary} size={18} /><Text style={s.detail}>{ru ? 'Вымышленные данные. Изменения остаются в этом браузере.' : 'Fictional data. Your changes stay in this browser.'}</Text></View>
  </ScrollView></View>;
}
const s = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.background }, content: { flexGrow: 1, justifyContent: 'center', width: '100%', maxWidth: 520, alignSelf: 'center', padding: 28, gap: 12, paddingVertical: 50 },
  language: { flexDirection: 'row', justifyContent: 'flex-end', gap: 20, marginBottom: 26 }, eyebrow: { fontSize: 11, letterSpacing: 3, color: colors.secondary, fontWeight: '600' },
  brand: { fontSize: 58, fontWeight: '700', color: colors.text, letterSpacing: -3 }, title: { color: colors.text, fontSize: 23, fontWeight: '600', marginTop: 8 }, copy: { fontSize: 15, lineHeight: 24, color: colors.textSecondary },
  card: { padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 }, avatar: { width: 48, height: 48, borderRadius: 24 }, name: { color: colors.text, fontSize: 17, fontWeight: '600' }, detail: { color: colors.textSecondary, fontSize: 12, lineHeight: 18 }, offline: { marginTop: 22, flexDirection: 'row', alignItems: 'center', gap: 10 } });
