import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from '../../localization';
import { colors } from '../../constants/theme';
import { Backdrop } from './Backdrop';
import { useMiniPlayerInset } from '../media/MediaSessionHost';

export function SettingsPage({ title, children, backdrop }: { title: string; children: React.ReactNode; backdrop?: React.ReactNode }) {
  const { t } = useTranslation(), router = useRouter(), insets = useSafeAreaInsets();
  const miniInset = useMiniPlayerInset();
  return <View style={styles.root}>{backdrop || <Backdrop subtle />}
    <View style={[styles.header, { paddingTop: insets.top + 4 }]}><TouchableOpacity accessibilityLabel={t('ui.back')} onPress={() => router.back()} style={styles.back}><Ionicons name="chevron-back" color={colors.text} size={24} /></TouchableOpacity><Text style={styles.title}>{title}</Text><View style={styles.back} /></View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 + miniInset }]}>{children}</ScrollView>
  </View>;
}
const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.background }, header: { paddingHorizontal: 8, paddingBottom: 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, back: { width: 44, minHeight: 48, justifyContent: 'center', alignItems: 'center' }, title: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '600', color: colors.text }, content: { width: '100%', maxWidth: 540, alignSelf: 'center', padding: 14, gap: 14 } });
