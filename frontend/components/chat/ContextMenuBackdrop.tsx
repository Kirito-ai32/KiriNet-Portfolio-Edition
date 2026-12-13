import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { useAppearanceStore } from '../../stores/appearanceStore';

export function ContextMenuBackdrop({ target }: { target?: React.RefObject<View | null> }) {
  const glass = useAppearanceStore(state => state.appearance.glass);
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}>
    {glass && <BlurView style={StyleSheet.absoluteFill} tint="dark" intensity={38} blurTarget={target}
      blurMethod={Platform.OS === 'android' && target ? 'dimezisBlurViewSdk31Plus' : 'none'} />}
    <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(4,3,10,0.57)' }]} />
  </View>;
}
