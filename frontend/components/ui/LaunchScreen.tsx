import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Backdrop } from './Backdrop';
import { colors } from '../../constants/theme';
import { useTranslation } from '../../localization';

export function LaunchScreen() {
  const { t } = useTranslation();
  return <View style={styles.root}><Backdrop />
    <View style={styles.brand}><Text style={styles.name}>KiriNet</Text><Text style={styles.tagline}>{t('v2.closer')}</Text></View>
    <View style={styles.loading}><ActivityIndicator color={colors.primary} /><Text style={styles.label}>{t('v2.loading')}</Text></View>
  </View>;
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  brand: { alignItems: 'center', padding: 24 }, name: { color: colors.text, fontSize: 42, fontWeight: '700', letterSpacing: -1.5, textShadowColor: '#62329b', textShadowRadius: 18, textShadowOffset: { width: 0, height: 2 } },
  tagline: { color: colors.text, marginTop: 8, fontSize: 15 }, loading: { position: 'absolute', bottom: 70, gap: 12, alignItems: 'center' }, label: { fontSize: 12, color: colors.textSecondary },
});
