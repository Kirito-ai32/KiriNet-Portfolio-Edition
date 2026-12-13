import { t, getLocale } from '../localization';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { create } from 'zustand';
import { api, getFreshAccessToken } from './api';
import { getInstallationId } from './installation';
import { useUserStore } from '../stores/userStore';
import { socketService } from './socket';
import { shouldShowNotification } from './notificationPayload';
import { useAccountSettingsStore } from '../stores/accountSettingsStore';
import { notificationChannel } from './accountPreferences';
import { accountAccess } from './accountAccess';

export const usePushState = create<{ message: string; busy: boolean }>(() => ({ message: t('ui.notificationsNotEnabledYet'), busy: false }));
let registration: Promise<void> | null = null;
let stoppedUser: string | null = null;
let registeredLanguage: { userId: string; language: string; revision: number } | null = null;

export function pushSupported() {
  return Platform.OS === 'android' && Device.isDevice && Constants.executionEnvironment !== 'storeClient';
}

export async function configureNotifications() {
  if (!pushSupported()) return null;
  const notifications = await import('expo-notifications');
  notifications.setNotificationHandler({ handleNotification: async notification => {
    const userId = useUserStore.getState().user?.id, state = useAccountSettingsStore.getState();
    const revision = useUserStore.getState().sessionRevision;
    const preferences = state.userId === userId ? state.value.notifications : undefined;
    const data = notification.request.content.data || {};
    let show = accountAccess.allowed() && shouldShowNotification(data, userId,
      socketService.getActiveConversation(), socketService.isForeground(), preferences);
    if (show) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const allowed = (async () => {
          const token = await getFreshAccessToken();
          const [chat] = await Promise.all([api.getConversation(token, String(data.conversation_id)), api.getMessage(token, String(data.message_id))]);
          return !chat.muted;
        })();
        // Expo's native handler has a short deadline. On uncertain visibility fail closed.
        show = await Promise.race([allowed, new Promise<boolean>(resolve => { timer = setTimeout(() => resolve(false), 1500); })]);
        if (useUserStore.getState().user?.id !== userId || useUserStore.getState().sessionRevision !== revision) show = false;
      } catch { show = false; } finally { if (timer) clearTimeout(timer); }
    }
    return { shouldShowBanner: show, shouldShowList: show, shouldPlaySound: show && preferences?.sound !== false, shouldSetBadge: false };
  } });
  await notifications.setNotificationChannelAsync('messages', {
    name: t('ui.kirinetMessages'), importance: notifications.AndroidImportance.HIGH,
    sound: 'default', vibrationPattern: [0, 200, 100, 200],
  });
  for (const sound of [false, true]) for (const vibration of [false, true]) {
    await notifications.setNotificationChannelAsync(notificationChannel(sound, vibration), {
      name: `${t('ui.kirinetMessages')} (${t(sound ? 'settings.soundOn' : 'settings.soundOff')}, ${t(vibration ? 'settings.vibrationOn' : 'settings.vibrationOff')})`,
      importance: notifications.AndroidImportance.HIGH, sound: sound ? 'default' : null,
      enableVibrate: vibration, vibrationPattern: vibration ? [0, 200, 100, 200] : null,
    });
  }
  return notifications;
}

export async function registerPush(requestPermission = false): Promise<void> {
  if (!accountAccess.allowed()) return;
  if (registration) {
    await registration;
    if (registeredLanguage?.language !== getLocale() || registeredLanguage?.userId !== useUserStore.getState().user?.id || registeredLanguage?.revision !== (useUserStore.getState().sessionRevision || 0)) return registerPush();
    return;
  }
  const userId = useUserStore.getState().user?.id;
  const revision = useUserStore.getState().sessionRevision || 0;
  if (!userId || stoppedUser === userId) return;
  if (!pushSupported()) {
    usePushState.setState({ message: t('ui.pushIsAvailableInTheAndroidApkNotExpoGo') });
    return;
  }
  registration = (async () => {
    usePushState.setState({ busy: true });
    try {
      const notifications = await configureNotifications();
      if (!notifications || !accountAccess.allowed()) return;
      let permission = await notifications.getPermissionsAsync();
      if (!permission.granted && requestPermission && permission.canAskAgain) permission = await notifications.requestPermissionsAsync();
      if (!permission.granted) {
        usePushState.setState({ message: t('ui.allowNotificationsInAndroidSettingsOrTapEnable') });
        return;
      }
      const projectId = Constants.expoConfig?.extra?.eas?.projectId || Constants.easConfig?.projectId;
      if (!projectId) throw new Error(t('ui.easProjectidIsNotConfigured'));
      if (!accountAccess.allowed()) return;
      const expoToken = (await notifications.getExpoPushTokenAsync({ projectId })).data;
      const deviceId = await getInstallationId();
      const accessToken = await getFreshAccessToken();
      if (!accountAccess.allowed() || useUserStore.getState().user?.id !== userId || (useUserStore.getState().sessionRevision || 0) !== revision || stoppedUser === userId) return;
      const language = getLocale();
      await api.registerPushDevice(accessToken, { device_id: deviceId, token: expoToken, platform: 'android', language, settings_version: 1 });
      if (useUserStore.getState().user?.id !== userId || (useUserStore.getState().sessionRevision || 0) !== revision || stoppedUser === userId) return;
      registeredLanguage = { userId, language, revision };
      usePushState.setState({ message: t('ui.notificationsEnabled') });
    } catch {
      if (useUserStore.getState().user?.id === userId && (useUserStore.getState().sessionRevision || 0) === revision) usePushState.setState({ message: t('ui.couldNotEnablePushCheckTheConnectionAndTheBuildSFcmSetup') });
    } finally { usePushState.setState({ busy: false }); }
  })().finally(() => { registration = null; });
  return registration;
}

export async function unregisterPushForLogout() {
  const userId = useUserStore.getState().user?.id;
  const revision = useUserStore.getState().sessionRevision || 0;
  if (!userId) return;
  stoppedUser = userId;
  await registration;
  try {
    if (useUserStore.getState().user?.id !== userId || (useUserStore.getState().sessionRevision || 0) !== revision) throw new Error(t('ui.accountChangedTryAgain'));
    await api.unregisterPushDevice(await getFreshAccessToken(), await getInstallationId());
    if (useUserStore.getState().user?.id !== userId || (useUserStore.getState().sessionRevision || 0) !== revision) throw new Error(t('ui.accountChangedTryAgain'));
    usePushState.setState({ message: t('ui.notificationsDisabled') });
  } catch (error) {
    stoppedUser = null;
    throw error;
  }
}

export function resetPushSession() { stoppedUser = null; }
