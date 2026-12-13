import { Backdrop } from '../../components/ui/Backdrop';
import { GlassSurface } from '../../components/ui/primitives';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t, useTranslation, userError } from '../../localization';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../services/api';
import { resolveMediaUrl } from '../../services/media';
import { useUserStore } from '../../stores/userStore';
import { colors } from '../../constants/theme';
import { SettingsRow } from '../../components/ui/SettingsRow';
import { ReportEntry } from '../../components/reports/ReportFlow';
import { showNotice } from '../../stores/noticeStore';

export default function ProfileScreen() {
  useTranslation();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams();
  const profileId = (params.id as string) || '';
  const { user, getAccessToken } = useUserStore();
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [openingChat, setOpeningChat] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const loadProfile = useCallback(async () => {
    const token = getAccessToken();
    if (!token || !profileId) {
      return;
    }

    try {
      setLoading(true);
      const data = await api.getUser(token, profileId);
      setProfile(data);
      setAvatarFailed(false);
    } catch (error: any) {
      showNotice({ message: userError(error, t('ui.couldNotLoadProfile')) });
    } finally {
      setLoading(false);
    }
  }, [getAccessToken, profileId]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const openChat = async () => {
    const token = getAccessToken();
    if (!token || !user || !profile || openingChat) {
      return;
    }

    try {
      setOpeningChat(true);
      const conversations = await api.getConversations(token, user.id);
      const existing = conversations.find(
        (conversation: any) =>
          conversation.type === 'direct' &&
          conversation.participants.includes(user.id) &&
          conversation.participants.includes(profile.id)
      );

      const conversation =
        existing ||
        (await api.createConversation(token, {
          type: 'direct',
          participants: [user.id, profile.id],
        }));

      router.push({
        pathname: '/chat/[id]',
        params: {
          id: conversation.id,
          name: profile.nickname,
          type: 'direct',
          otherUserId: profile.id,
          otherUserAvatar: profile.avatar || '',
          otherUserStatus: profile.status || '',
        },
      });
    } catch (error: any) {
      showNotice({ message: userError(error, t('ui.couldNotOpenTheChat')) });
    } finally {
      setOpeningChat(false);
    }
  };

  const renderAvatar = () => {
    const avatarUri = resolveMediaUrl(profile?.avatar);

    if (avatarUri && !avatarFailed) {
      return (
        <Image
          source={{ uri: avatarUri }}
          style={styles.avatarImage}
          onError={() => setAvatarFailed(true)}
        />
      );
    }

    return (
      <View style={styles.avatarFallback}>
        <Ionicons name="person" size={38} color={colors.text} />
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={styles.container}><Backdrop subtle /><ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
      <View style={[styles.header, { paddingTop: insets.top + 4 }]}>
        <TouchableOpacity style={styles.backButton} hitSlop={2} accessibilityLabel={t('ui.back')} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('ui.profile')}</Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.hero}>
        <View style={styles.avatarWrap}>{renderAvatar()}<View style={[styles.statusDot, { backgroundColor: profile?.is_online ? colors.online : colors.offline }]} /></View>
        <Text style={styles.nickname}>{profile?.nickname || t('ui.user')}</Text>
        <Text style={[styles.onlineText, !profile?.is_online && { color: colors.textSecondary }]}>{profile?.is_online ? t('ui.online') : t('ui.offline')}</Text>
      </View>
      {profile?.id !== user?.id && <GlassSurface style={styles.card}>
        <SettingsRow icon="chatbubble-outline" title={t('ui.message3')} disabled={openingChat} onPress={() => { void openChat(); }} />
        {Boolean(params.conversationId) && <SettingsRow icon="search-outline" title={t('refine.searchChat')} onPress={() => router.push({ pathname: '/chat-search/[id]', params: { id: String(params.conversationId) } })} last />}
      </GlassSurface>}
      <GlassSurface style={styles.card}>
        <View style={styles.infoBlock}><Text style={styles.infoLabel}>{t('ui.nickname')}</Text><Text style={styles.infoValue}>{profile?.nickname || t('ui.user')}</Text></View>
        <View style={styles.infoBlock}><Text style={styles.infoLabel}>{t('ui.status')}</Text><Text style={styles.infoValue}>{profile?.status || t('ui.noStatus')}</Text></View>
        {Boolean(profile?.about) && <View style={styles.infoBlock}><Text style={styles.infoLabel}>{t('ui.about')}</Text><Text style={styles.infoValue}>{profile?.about}</Text></View>}
      </GlassSurface>
      {profile?.id && profile.id !== user?.id && <View style={styles.card}><ReportEntry target={{ kind: 'user', id: profile.id, label: profile.nickname || t('ui.user') }} /></View>}
    </ScrollView></View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background }, content: { maxWidth: 540, alignSelf: 'center', width: '100%' }, loadingContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 10, paddingBottom: 4 }, backButton: { width: 44, minHeight: 48, alignItems: 'center', justifyContent: 'center' }, headerTitle: { fontSize: 17, fontWeight: '600', color: colors.text }, headerSpacer: { width: 44 },
  hero: { alignItems: 'center', paddingVertical: 12 }, avatarWrap: { position: 'relative', marginBottom: 10 }, avatarImage: { width: 88, height: 88, borderRadius: 44, borderWidth: 1, borderColor: colors.accent, backgroundColor: colors.surfaceLight }, avatarFallback: { width: 88, height: 88, borderRadius: 44, borderWidth: 1, borderColor: colors.accent, backgroundColor: colors.surfaceLight, alignItems: 'center', justifyContent: 'center' }, statusDot: { width: 14, height: 14, borderRadius: 7, position: 'absolute', right: 4, bottom: 4, borderWidth: 2, borderColor: colors.background }, nickname: { color: colors.text, fontSize: 20, fontWeight: '700', textAlign: 'center' }, onlineText: { fontSize: 12, color: colors.online, marginTop: 3 },
  card: { marginHorizontal: 14, marginTop: 12 }, infoBlock: { paddingHorizontal: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }, infoLabel: { color: colors.textSecondary, fontSize: 12, marginBottom: 4 }, infoValue: { color: colors.text, fontSize: 14, lineHeight: 20 },
});
