import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Wallpaper, defaultWallpaper } from '../../services/appearance';

export const nightAsset = require('../../assets/images/night-city-v2.png');
export function Backdrop({ wallpaper = defaultWallpaper, auth = false, subtle = false }: { wallpaper?: Wallpaper; auth?: boolean; subtle?: boolean }) {
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const custom = wallpaper.id === 'custom' && wallpaper.uri && wallpaper.uri !== failedUri;
  return <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <LinearGradient colors={wallpaper.id === 'violet' ? ['#090912', '#241335', '#0c0a13'] : ['#08080e', '#151222', '#08080e']} style={StyleSheet.absoluteFill} />
    {!subtle && (wallpaper.id === 'night' || wallpaper.id === 'custom') && <Image source={custom ? { uri: wallpaper.uri } : nightAsset} style={StyleSheet.absoluteFill}
      contentFit="cover" blurRadius={auth ? 8 : wallpaper.blur} cachePolicy="memory-disk" onError={() => setFailedUri(wallpaper.uri || null)} />}
    <View style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(3,3,10,${subtle ? 0.1 : auth ? 0.56 : wallpaper.dim})` }]} />
    <LinearGradient colors={['rgba(8,8,14,0.52)', 'rgba(8,8,14,0)', 'rgba(8,8,14,0.65)']} locations={[0, 0.4, 1]} style={StyleSheet.absoluteFill} />
  </View>;
}
