import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useTranslation, userError } from '../../localization';
import { useUserStore } from '../../stores/userStore';
import { showNotice } from '../../stores/noticeStore';
import { profileAutosave } from '../../services/profileAutosave';
import { resolveMediaUrl } from '../../services/media';
import { SettingsPage } from '../../components/ui/SettingsPage';
import { GlassInput } from '../../components/ui/primitives';
import { ConceptPanel } from '../../components/ui/ConceptPanel';
import { Backdrop } from '../../components/ui/Backdrop';
import { SaveState } from '../../components/ui/SaveState';
import { colors } from '../../constants/theme';

export default function AccountScreen() {
  const { t } = useTranslation();
  const user = useUserStore(state => state.user);
  const session = user ? profileAutosave(user) : null;
  const [, setSnapshot] = useState(() => session?.snapshot());
  const snapshot = session?.snapshot();
  const [picking, setPicking] = useState(false);
  const [failedAvatar, setFailedAvatar] = useState('');
  const locked = useRef(false);
  useEffect(() => session?.subscribe(() => setSnapshot(session.snapshot())), [session]);
  useEffect(() => { if (user) session?.rebase({ nickname: user.nickname, status: user.status || '', avatar: user.avatar || '' }); }, [session, user]);
  useFocusEffect(React.useCallback(() => () => { void session?.flushPending(); }, [session]));
  if (!session || !snapshot) return null;
  const draft = snapshot.value;
  const change = (patch: Partial<typeof draft>) => session.edit({ ...session.snapshot().value, ...patch });
  const pick = async () => {
    if (locked.current) return;
    locked.current = true; setPicking(true);
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) { showNotice({ titleKey: 'ui.permissionRequired', messageKey: 'ui.allowGalleryAccessToChooseAnAvatar' }); return; }
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.75 });
      if (!result.canceled && result.assets?.[0]?.uri) { change({ avatar: result.assets[0].uri, uploadUri: result.assets[0].uri }); void session.flush(); }
    } catch (error) { showNotice({ message: userError(error, t('ui.couldNotUploadTheAvatar')) }); }
    finally { locked.current = false; setPicking(false); }
  };
  const avatar = resolveMediaUrl(draft.avatar);
  return <SettingsPage title={t('refine.account')} backdrop={<Backdrop wallpaper={{ id: 'night', dim: 0.48, blur: 0 }} />}>
    <View style={styles.hero}>
      <TouchableOpacity onPress={() => void pick()} accessibilityRole="button" accessibilityLabel={t('ui.chooseFromGallery')} style={styles.avatar} disabled={picking}>
        {avatar && avatar !== failedAvatar ? <Image source={{ uri: avatar }} style={styles.image} onError={() => setFailedAvatar(avatar)} /> : <Ionicons name="person-outline" size={36} color={colors.secondary} />}
        <View style={styles.camera}>{picking ? <ActivityIndicator size="small" color={colors.text} /> : <Ionicons name="camera-outline" size={20} color={colors.text} />}</View>
      </TouchableOpacity>
      <Text style={styles.hint}>{t('refine.avatarHint')}</Text>
    </View>
    <ConceptPanel style={styles.card}>
      <Text style={styles.label}>{t('ui.nickname')}</Text>
      <View style={styles.field}><GlassInput accessibilityLabel={t('ui.nickname')} value={draft.nickname} onChangeText={nickname => change({ nickname })} onBlur={() => { void session.flushPending(); }} maxLength={32} autoCapitalize="none" placeholder={t('ui.enterYourNickname')} style={styles.input} /><View pointerEvents="none" style={styles.fieldIcon}><Ionicons name="pencil" size={18} color={colors.secondary} /></View></View>
      <Text style={styles.label}>{t('ui.status')}</Text>
      <View style={styles.field}><GlassInput accessibilityLabel={t('ui.status')} value={draft.status} onChangeText={status => change({ status })} onBlur={() => { void session.flushPending(); }} maxLength={120} multiline style={[styles.input, styles.about]} placeholder={t('ui.forExampleAvailable')} /><Pressable accessibilityRole="button" accessibilityLabel={t('consistency.clearStatus')} disabled={!draft.status} onPress={() => change({ status: '' })} style={styles.fieldIcon}><Ionicons name="close-circle" size={22} color={draft.status ? colors.secondary : colors.offline} /></Pressable></View>
      <Text style={styles.counter}>{draft.status.length}/120</Text>
      <SaveState phase={snapshot.phase} error={snapshot.error} retry={() => { void session.flush(); }} />
    </ConceptPanel>
    {Boolean(draft.avatar) && <ConceptPanel style={styles.removeCard}><TouchableOpacity accessibilityRole="button" style={styles.action} onPress={() => { change({ avatar: '', uploadUri: undefined }); void session.flush(); }} disabled={picking}><Ionicons name="trash-outline" size={22} color="#ff4f86" /><Text style={[styles.actionText, { color: '#ff4f86' }]}>{t('ui.removeAvatar')}</Text></TouchableOpacity></ConceptPanel>}
  </SettingsPage>;
}
const styles = StyleSheet.create({ hero: { alignItems: 'center', gap: 12, paddingTop: 8, paddingBottom: 4 }, avatar: { width: 108, height: 108, borderRadius: 54, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.primary, backgroundColor: colors.surfaceLight, shadowColor: colors.primary, shadowOpacity: 0.42, shadowRadius: 16, shadowOffset: { width: 0, height: 0 } }, image: { width: '100%', height: '100%', borderRadius: 52 }, camera: { position: 'absolute', bottom: -2, right: -4, width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: colors.primaryDeep, borderWidth: 2, borderColor: colors.accent }, hint: { color: colors.textSecondary, fontSize: 12 }, card: { padding: 12, gap: 8 }, label: { color: colors.secondary, fontSize: 12 }, field: { flexDirection: 'row', alignItems: 'center', position: 'relative' }, input: { flex: 1, paddingHorizontal: 12, paddingRight: 48, backgroundColor: 'rgba(8,7,17,0.74)', borderRadius: 12 }, fieldIcon: { position: 'absolute', right: 0, top: 0, width: 48, minHeight: 48, zIndex: 2, alignItems: 'center', justifyContent: 'center' }, about: { minHeight: 48, maxHeight: 100, textAlignVertical: 'top' }, counter: { textAlign: 'right', color: colors.textSecondary, fontSize: 12 }, removeCard: { marginTop: 8, borderColor: 'rgba(170,85,187,0.35)' }, action: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, padding: 10 }, actionText: { fontSize: 14, color: colors.primary } });
