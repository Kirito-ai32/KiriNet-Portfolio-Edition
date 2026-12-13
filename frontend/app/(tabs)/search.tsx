import { Backdrop } from '../../components/ui/Backdrop';
import { ui } from '../../components/ui/primitives';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t, useTranslation, userError } from '../../localization';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../services/api';
import { resolveMediaUrl } from '../../services/media';
import { useUserStore } from '../../stores/userStore';
import { colors, fonts, spacing } from '../../constants/theme';

export default function SearchScreen() {
  useTranslation();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user, getAccessToken } = useUserStore();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [openingUserId, setOpeningUserId] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  useEffect(() => {
    const searchText = query.trim();

    if (searchText.length < 2) {
      setResults([]);
      setHasSearched(false);
      setLoading(false);
      return;
    }

    const timeout = setTimeout(async () => {
      const token = getAccessToken();
      if (!token || !user) {
        return;
      }

      try {
        setLoading(true);
        const data = await api.searchUsers(token, searchText);
        setResults(data.filter((item: any) => item.id !== user.id));
        setHasSearched(true);
      } catch (error: any) {
        Alert.alert(t('ui.error'), userError(error, t('ui.couldNotSearchUsers')));
      } finally {
        setLoading(false);
      }
    }, 400);

    return () => clearTimeout(timeout);
  }, [query, user, getAccessToken]);

  const openChat = async (selectedUser: any) => {
    const token = getAccessToken();
    if (!token || !user || openingUserId) {
      return;
    }

    try {
      setOpeningUserId(selectedUser.id);
      const conversations = await api.getConversations(token, user.id);
      const existing = conversations.find(
        (conversation: any) =>
          conversation.type === 'direct' &&
          conversation.participants.includes(user.id) &&
          conversation.participants.includes(selectedUser.id)
      );

      const conversation =
        existing ||
        (await api.createConversation(token, {
          type: 'direct',
          participants: [user.id, selectedUser.id],
        }));

      router.push({
        pathname: '/chat/[id]',
        params: {
          id: conversation.id,
          name: selectedUser.nickname,
          type: 'direct',
          otherUserId: selectedUser.id,
          otherUserAvatar: selectedUser.avatar || '',
          otherUserStatus: selectedUser.status || '',
        },
      });
    } catch (error: any) {
      Alert.alert(t('ui.error'), userError(error, t('ui.couldNotOpenTheChat')));
    } finally {
      setOpeningUserId(null);
    }
  };

  const renderUser = ({ item }: any) => {
    const isOpening = openingUserId === item.id;
    const avatarUri = resolveMediaUrl(item.avatar);

    return (
      <TouchableOpacity
        style={styles.userCard}
        onPress={() => openChat(item)}
        disabled={isOpening}
      >
        <View style={styles.avatarContainer}>
          {avatarUri ? (
            <Image source={{ uri: avatarUri }} style={styles.avatarImage} />
          ) : (
            <View style={styles.avatar}>
              <Ionicons name="person" size={24} color={colors.text} />
            </View>
          )}
          <View
            style={[
              styles.statusDot,
              { backgroundColor: item.is_online ? colors.online : colors.offline },
            ]}
          />
        </View>

        <View style={styles.userInfo}>
          <Text style={styles.nickname}>{item.nickname}</Text>
          <Text style={styles.status} numberOfLines={1}>
            {item.status || t('ui.noStatus')}
          </Text>
        </View>

        {isOpening ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <View style={styles.actions}>
            <TouchableOpacity
              style={styles.iconButton}
              onPress={(event) => {
                event.stopPropagation();
                router.push({
                  pathname: '/profile/[id]',
                  params: { id: item.id },
                });
              }}
            >
              <Ionicons name="person-circle-outline" size={22} color={colors.textSecondary} />
            </TouchableOpacity>
            <Ionicons name="chatbubble-ellipses" size={22} color={colors.primary} />
          </View>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <Backdrop subtle />
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Text style={styles.headerTitle}>{t('ui.search')}</Text>
        <Text style={styles.headerSubtitle}>{t('ui.findAUserByNickname')}</Text>
      </View>

      <View style={styles.searchWrap}>
        <Ionicons name="search" size={20} color={colors.textSecondary} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('ui.enterAtLeast2Characters')}
          placeholderTextColor={colors.textSecondary}
          style={styles.searchInput}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {query.length > 0 && (
          <TouchableOpacity onPress={() => setQuery('')} hitSlop={10}>
            <Ionicons name="close-circle" size={20} color={colors.textSecondary} />
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.stateText}>{t('ui.searchingUsers')}</Text>
        </View>
      ) : (
        <FlatList
          data={results}
          renderItem={renderUser}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <View style={styles.centerState}>
              <Ionicons
                name={hasSearched ? 'person-remove-outline' : 'search-outline'}
                size={48}
                color={colors.textSecondary}
              />
              <Text style={styles.stateTitle}>
                {hasSearched ? t('ui.nothingFound') : t('ui.startSearching')}
              </Text>
              <Text style={styles.stateText}>
                {hasSearched
                  ? t('ui.tryAnotherNickname')
                  : t('ui.enterANicknameToStartAChat')}
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: { paddingTop: spacing.xl + 20, borderBottomColor: colors.border, padding: 14, borderBottomWidth: 0 },
  headerTitle: { ...ui.title, fontWeight: 'bold', color: colors.text, fontSize: 24, letterSpacing: -0.8 },
  headerSubtitle: { color: colors.textSecondary, marginTop: spacing.xs, letterSpacing: 0, fontSize: 12 },
  searchWrap: { margin: 14, paddingHorizontal: 14, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', minHeight: 48, backgroundColor: colors.glass, borderRadius: 16, marginTop: 12 },
  searchInput: { position: 'relative', zIndex: 1, flex: 1, color: colors.text, marginHorizontal: spacing.sm, minHeight: 48, fontSize: 15 },
  listContent: { paddingHorizontal: spacing.lg, paddingBottom: 110 },
  userCard: { ...ui.row, flexDirection: 'row', alignItems: 'center', borderColor: colors.border, padding: 10, marginBottom: 0, backgroundColor: 'transparent', borderWidth: 0, borderBottomWidth: 1, borderRadius: 0, paddingHorizontal: 0 },
  avatarContainer: {
    position: 'relative',
    marginRight: spacing.md,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  avatarImage: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statusDot: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    right: 0,
    bottom: 0,
    borderWidth: 2,
    borderColor: colors.surface,
  },
  userInfo: {
    flex: 1,
  },
  nickname: {
    color: colors.text,
    fontSize: fonts.sizes.md,
    fontWeight: '700',
    marginBottom: 2,
  },
  status: {
    color: colors.textSecondary,
    fontSize: fonts.sizes.sm,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  iconButton: {
    padding: spacing.xs,
  },
  centerState: {
    flex: 1,
    minHeight: 300,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  stateTitle: {
    color: colors.text,
    fontSize: fonts.sizes.lg,
    fontWeight: '700',
    marginTop: spacing.md,
  },
  stateText: {
    color: colors.textSecondary,
    fontSize: fonts.sizes.sm,
    marginTop: spacing.sm,
    textAlign: 'center',
  },
});
