import React from 'react';
import { Text } from 'react-native';
import { SettingsPage } from '../components/ui/SettingsPage';
import { GlassSurface, ui } from '../components/ui/primitives';
import { useTranslation } from '../localization';
import { colors } from '../constants/theme';
export default function About() {
  const { locale } = useTranslation(), ru = locale === 'ru';
  return <SettingsPage title={ru ? 'О демо' : 'About the demo'}><GlassSurface style={{ padding: 20, gap: 14 }}><Text style={ui.title}>KiriNet</Text><Text style={{ color: colors.secondary }}>Portfolio Edition · 1.0</Text>
    <Text style={{ color: colors.textSecondary, lineHeight: 23 }}>{ru ? 'Автономная демонстрация существующего React Native Web интерфейса. Продуктовая разработка KiriNet закрыта. Все аккаунты и диалоги вымышлены.' : 'An autonomous demonstration of the existing React Native Web interface. KiriNet product development is closed. All accounts and conversations are fictional.'}</Text>
    <Text style={{ color: colors.textSecondary, lineHeight: 23 }}>{ru ? 'Сообщения, выбранные файлы и настройки хранятся только в IndexedDB этого браузера. После индикатора готовности приложение доступно офлайн. Для сброса используйте настройки демо.' : 'Messages, selected files and preferences live only in this browser’s IndexedDB. Once the readiness indicator appears, the app is available offline. Reset it in demo settings.'}</Text>
  </GlassSurface></SettingsPage>;
}
