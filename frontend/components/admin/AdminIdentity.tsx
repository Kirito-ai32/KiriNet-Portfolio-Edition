import React, { useMemo, useState } from 'react';
import { useAccountNetwork } from '../../hooks/useAccountAccess';
import { Text, View } from 'react-native';
import { Image } from 'expo-image';
import { adminAppearance, AdminAppearance } from '../../constants/theme';
import { useTranslation } from '../../localization';
import { resolveMediaUrl } from '../../services/media';
import { useUserStore } from '../../stores/userStore';
import type { ManagedUser, ManagedRole } from '../../services/usersManagementContract';
import { adminStyles } from './AdminChrome';

// Presentation-only primitives: appearance is configurable, authority is never inferred from a badge.
export function AdminRoleBadge({ role, appearance: a = adminAppearance }: { role: ManagedRole; appearance?: AdminAppearance }) {
  const { t } = useTranslation(), s = adminStyles(a);
  return <View style={{ alignSelf: 'flex-start', borderRadius: a.users.badgeRadius, borderWidth: 1, borderColor: a.border,
    backgroundColor: a.actionSurface, paddingHorizontal: a.users.badgeInset }}>
    <Text style={[s.detail, { color: a.text }]}>{t(`users.${role}`)}</Text>
  </View>;
}
export function AdminIdentity({ user, profile = false, appearance: a = adminAppearance }: { user: ManagedUser; profile?: boolean; appearance?: AdminAppearance }) {
  const { t } = useTranslation(), s = adminStyles(a), token = useUserStore(state => state.tokens?.access_token), [failed, setFailed] = useState<string | null>(null);
  const networkAllowed = useAccountNetwork();
  const source = useMemo(() => networkAllowed && user.avatar ? { uri: resolveMediaUrl(user.avatar),
    headers: user.avatar.startsWith('/') && token ? { Authorization: `Bearer ${token}` } : undefined } : undefined, [user.avatar, token, networkAllowed]);
  const size = profile ? a.users.profileAvatar : a.users.avatar;
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: a.users.profileGap, minWidth: 0, flex: 1 }}>
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: a.actionSurface, borderWidth: 1, borderColor: a.border }}>
      {source && failed !== user.avatar ? <Image source={source} style={{ width: size, height: size }} contentFit="cover" cachePolicy="none" transition={0} onError={() => setFailed(user.avatar)} />
        : <Text style={s.heading}>{Array.from(user.nickname.trim() || '?').slice(0, 2).join('').toUpperCase()}</Text>}
    </View>
    <View style={{ flex: 1, minWidth: 0, gap: a.users.badgeInset }}>
      <Text numberOfLines={a.users.nameLines} style={s.heading}>{user.nickname || t('users.unavailable')}</Text>
      <AdminRoleBadge role={user.role} appearance={a} />
    </View>
  </View>;
}
