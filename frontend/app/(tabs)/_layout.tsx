import { useWindowDimensions } from 'react-native';
import { GlassSurface } from '../../components/ui/primitives';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t, useTranslation } from '../../localization';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../constants/theme';

export default function TabsLayout() {
  useTranslation();
  const insets = useSafeAreaInsets();
  const desktop = useWindowDimensions().width >= 980;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarItemStyle: { paddingVertical: 0 },
        tabBarIconStyle: { marginTop: 0 },
        tabBarBackground: () => <GlassSurface style={{ flex: 1, borderRadius: 20 }} />,
        tabBarStyle: {
          display: desktop ? 'none' : 'flex',
          backgroundColor: 'transparent',
          borderTopWidth: 0,
          borderTopColor: colors.border,
          height: 60,
          paddingBottom: 4,
          paddingTop: 4,
          position: 'absolute', bottom: Math.max(insets.bottom, 12), left: 12, right: 12, borderRadius: 20, elevation: 0,
        },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarLabelStyle: {
          fontSize: 12,
          lineHeight: 16,
          fontWeight: '600',
        },
      }}
    >
      <Tabs.Screen
        name="chats"
        options={{
          title: t('ui.chats'),
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="chatbubble-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="search"
        options={{
          href: null,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t('ui.settings'),
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="settings-outline" size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
