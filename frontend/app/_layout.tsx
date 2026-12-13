import { DesktopNavigation, PortfolioStatus, PortfolioWelcome } from '../portfolio/PortfolioChrome';
import '../portfolio/dialogs';
import ChatsScreen from './(tabs)/chats';
import { LaunchScreen } from '../components/ui/LaunchScreen';
import { NoticeHost } from '../components/ui/NoticeHost';
import { ReportHost } from '../components/reports/ReportFlow';
import { useAppearanceStore } from '../stores/appearanceStore';
import { useEffect, useLayoutEffect, useState } from 'react';
import { Stack, useRouter, useSegments, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AppState, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { useUserStore } from '../stores/userStore';
import { colors } from '../constants/theme';
import { socketService } from '../services/socket';
import { usePushNotifications } from '../hooks/usePushNotifications';
import { useLanguageStore } from '../localization';
import { useAccountSettingsStore } from '../stores/accountSettingsStore';
import { useMediaSettingsStore } from '../stores/mediaSettingsStore';
import { bindMessageOutbox } from '../services/messageOutbox';
import { bindHistoryCache } from '../services/historyCache';
import { MediaSessionHost } from '../components/media/MediaSessionHost';
import { mediaSession } from '../services/mediaSession';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { islandUI } from '../stores/islandStore';
import { controlCenter } from '../stores/controlCenterStore';
import { accountAccess, bindAccountAccess } from '../services/accountAccess';
import { AccountAccessHost } from '../components/ui/AccountAccessHost';

export default function RootLayout() {
  const loadUser = useUserStore((state) => state.loadUser);
  const user = useUserStore((state) => state.user);
  const userId = user?.id;
  const sessionRevision = useUserStore(state => state.sessionRevision);
  const [isReady, setIsReady] = useState(false);
  const [storageFailed, setStorageFailed] = useState(false);
  const router = useRouter();
  const segments = useSegments();
  const pathname = usePathname();
  const rootSegment = segments[0];
  const desktop = useWindowDimensions().width >= 980;
  const listRoute = rootSegment === '(tabs)' && (segments as readonly string[])[1] === 'chats';
  const administrative = rootSegment === 'control-center';
  useLayoutEffect(() => { if (administrative) mediaSession.expand(false); }, [administrative]);
  usePushNotifications(isReady);
  useEffect(() => { if (isReady) void bindMessageOutbox(); }, [isReady, userId, sessionRevision]);
  useEffect(() => { mediaSession.reset(); islandUI.reset(); return () => mediaSession.reset(); }, [userId, sessionRevision]);

  useEffect(() => {
    if (!isReady || !userId) return;
    void bindAccountAccess().then(accountAccess.recheck);
    const active = AppState.addEventListener('change', value => { if (value === 'active') void accountAccess.recheck(); });
    const timer = setInterval(() => { if (AppState.currentState === 'active') void accountAccess.recheck(); }, 30000);
    return () => { active.remove(); clearInterval(timer); };
  }, [isReady, userId, sessionRevision]);

  useEffect(() => {
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') useLanguageStore.getState().refreshSystem();
      else controlCenter.suspend();
    });
    return () => listener.remove();
  }, []);

  useEffect(() => {
    // Загружаем пользователя при старте
    Promise.all([loadUser().then(bindHistoryCache), useLanguageStore.getState().hydrate(), useAppearanceStore.getState().hydrate(), useMediaSettingsStore.getState().hydrate()]).then(() => {
      setIsReady(true);
    }).catch(() => setStorageFailed(true));
  }, [loadUser]);

  useEffect(() => {
    if (!isReady) return;
    useAccountSettingsStore.getState().reset();
    if (!userId) return;
    void useAccountSettingsStore.getState().load();
    const listener = AppState.addEventListener('change', state => { if (state === 'active') void useAccountSettingsStore.getState().load(); });
    return () => listener.remove();
  }, [isReady, userId, sessionRevision]);

  useEffect(() => {
    if (!isReady) return;

    const inAuthGroup = rootSegment === 'auth';

    // Небольшая задержка для корректной навигации
    const redirectTimer = setTimeout(() => {
      if (user && pathname === '/') {
        // Пользователь авторизован - перенаправляем в чаты
        router.replace('/(tabs)/chats');
      } else if (!user && !inAuthGroup && rootSegment !== 'reset') {
        // Пользователь не авторизован - перенаправляем на выбор языка
        router.replace('/auth/method');
      }
    }, 100);

    return () => clearTimeout(redirectTimer);
  }, [isReady, rootSegment, pathname, router, user]);

  useEffect(() => {
    if (!isReady) return;

    if (!userId) {
      socketService.disconnect();
      return;
    }

    socketService.connect(userId);
    socketService.setForeground(AppState.currentState === 'active');
    const listener = AppState.addEventListener('change', state => {
      socketService.setForeground(state === 'active');
      if (state === 'active') {
        void socketService.connect(userId);
        if (socketService.isConnected()) socketService.refreshSubscribers();
      }
    });

    return () => {
      listener.remove();
      if (!useUserStore.getState().user) {
        socketService.disconnect();
      }
    };
  }, [isReady, userId]);

  if (storageFailed) return <View style={{ flex: 1, backgroundColor: colors.background, padding: 32, justifyContent: 'center' }}>
    <Text style={{ color: colors.text, fontSize: 22 }}>Local storage is unavailable / Хранилище недоступно</Text>
    <Text style={{ color: colors.textSecondary, marginTop: 16 }}>Allow browser storage and check available space, then reload. No data was sent to a server.</Text>
    <Pressable accessibilityRole="button" onPress={() => location.reload()} style={{ paddingVertical: 24 }}><Text style={{ color: colors.secondary }}>Reload / Повторить</Text></Pressable>
  </View>;
  if (!isReady) return <LaunchScreen />;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}><KeyboardProvider preload={false}>
      <StatusBar style="light" />
      <PortfolioStatus />
      <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.background }}>
      {desktop && user && !administrative && !listRoute && rootSegment !== 'auth' && <View key="sidebar" style={{ width: 350, borderRightWidth: 1, borderRightColor: colors.border }}><ChatsScreen /><DesktopNavigation /></View>}
      <View key="navigation" style={{ flex: desktop && user && listRoute ? undefined : 1, width: desktop && user && listRoute ? 350 : undefined, minWidth: 0 }}>
      <Stack
        key={`${userId || 'guest'}:${sessionRevision || 0}`}
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          animation: 'fade',
        }}
      />
      {desktop && user && listRoute && <DesktopNavigation />}
      </View>
      {desktop && user && listRoute && <PortfolioWelcome />}
      </View>
      <View pointerEvents={administrative ? 'none' : 'box-none'} accessibilityElementsHidden={administrative}
        importantForAccessibility={administrative ? 'no-hide-descendants' : 'auto'}
        style={[StyleSheet.absoluteFill, administrative && { opacity: 0 }]}>
        <MediaSessionHost />
      </View>
      <NoticeHost />
      <ReportHost />
      <AccountAccessHost />
    </KeyboardProvider></GestureHandlerRootView>
  );
}
