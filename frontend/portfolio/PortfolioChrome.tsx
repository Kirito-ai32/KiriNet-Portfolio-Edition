import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../constants/theme';
import { useTranslation } from '../localization';
import { Backdrop } from '../components/ui/Backdrop';
import { GlassSurface } from '../components/ui/primitives';
import { applicationScope, publicPath } from './deployment';
export function PortfolioStatus() {
  const { locale } = useTranslation(), [ready, setReady] = useState(() => typeof navigator !== 'undefined' && typeof location !== 'undefined' && navigator.serviceWorker?.controller?.scriptURL === new URL(publicPath('/service-worker.js'), location.origin).href);
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const script = new URL(publicPath('/service-worker.js'), location.origin).href;
    const controlled = () => setReady(navigator.serviceWorker.controller?.scriptURL === script);
    navigator.serviceWorker.addEventListener('controllerchange', controlled);
    void navigator.serviceWorker.register(script, { scope: applicationScope }).then(() => navigator.serviceWorker.ready).then(controlled).catch(() => {});
    return () => navigator.serviceWorker.removeEventListener('controllerchange', controlled);
  }, []);
  return <View style={s.status}><Text style={s.label}>KiriNet / Portfolio Edition</Text><Text testID={ready ? 'offline-ready' : 'offline-preparing'} style={s.detail}>{ready ? locale === 'ru' ? 'Готово к офлайн-работе' : 'Ready offline' : locale === 'ru' ? 'Локальные демо-данные' : 'Local demo data'}</Text></View>;
}
export function DesktopNavigation() {
  const { t } = useTranslation(), router = useRouter();
  return <View style={s.navigation}>{[['chatbubbles-outline', t('ui.chats'), '/(tabs)/chats'], ['settings-outline', t('ui.settings'), '/(tabs)/settings']].map(([icon, title, href]) => <TouchableOpacity key={href} accessibilityRole="button" accessibilityLabel={title} onPress={() => router.push(href as any)} style={s.tab}><Ionicons name={icon as any} size={21} color={colors.secondary} /><Text style={s.detail}>{title}</Text></TouchableOpacity>)}</View>;
}
export function PortfolioWelcome() {
  const { locale } = useTranslation(), ru = locale === 'ru', { width } = useWindowDimensions(); if (width < 980) return null;
  return <View style={s.welcome}><Backdrop /><View style={s.welcomeContent}><Text style={s.kicker}>KIRINET · OFFLINE DEMO</Text><Text style={s.title}>{ru ? 'Пространство\nдля общения.' : 'A space\nfor connection.'}</Text><Text style={s.copy}>{ru ? 'Выберите переписку. Отправьте сообщение, включите музыку или загляните в Control Center.' : 'Choose a conversation. Send a message, put on a track or explore Control Center.'}</Text><GlassSurface style={{ padding: 18, marginTop: 30 }}><Text style={s.detail}>{ru ? 'React Native Web · IndexedDB · Оригинальный UI v2' : 'React Native Web · IndexedDB · Original UI v2'}</Text></GlassSurface></View></View>;
}
const s = StyleSheet.create({ status: { minHeight: 32, paddingHorizontal: 16, paddingVertical: 7, flexDirection: 'row', justifyContent: 'space-between', gap: 10, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: '#0b0912' }, label: { color: colors.secondary, fontSize: 10, fontWeight: '600', letterSpacing: 1 }, detail: { color: colors.textSecondary, fontSize: 11, lineHeight: 17 }, navigation: { position: 'absolute', bottom: 12, left: 12, right: 12, borderRadius: 20, flexDirection: 'row', height: 60, backgroundColor: '#181323', borderWidth: 1, borderColor: colors.border }, tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 }, welcome: { flex: 1, overflow: 'hidden', justifyContent: 'center' }, welcomeContent: { padding: 58, maxWidth: 670 }, kicker: { color: colors.secondary, letterSpacing: 3, fontSize: 10 }, title: { color: colors.text, fontSize: 52, lineHeight: 57, fontWeight: '600', letterSpacing: -2, marginVertical: 24 }, copy: { color: colors.textSecondary, fontSize: 16, lineHeight: 26 } });
