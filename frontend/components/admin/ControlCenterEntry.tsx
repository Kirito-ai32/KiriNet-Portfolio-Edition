import React, { useCallback } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTranslation } from '../../localization';
import { controlCenter, useControlCenter } from '../../stores/controlCenterStore';
import { useUserStore } from '../../stores/userStore';
import { GlassSurface } from '../ui/primitives';
import { SettingsRow } from '../ui/SettingsRow';

export function ControlCenterEntry() {
  const { t } = useTranslation(), router = useRouter(), view = useControlCenter();
  useFocusEffect(useCallback(() => {
    let live = true;
    void controlCenter.probe();
    const listener = AppState.addEventListener('change', state => {
      if (!live) return;
      if (state === 'active') void controlCenter.probe(); else controlCenter.cancelProbe();
    });
    const unsubscribe = useUserStore.subscribe((next, previous) => {
      if (!live) return;
      if (next.user?.id !== previous.user?.id || next.sessionRevision !== previous.sessionRevision || next.tokens?.access_token !== previous.tokens?.access_token) {
        if (AppState.currentState === 'active') void controlCenter.probe();
      }
    });
    return () => { live = false; listener.remove(); unsubscribe(); controlCenter.cancelProbe(); };
  }, []));
  if (!view.entryVisible) return null;
  return <GlassSurface><SettingsRow icon="shield-checkmark-outline" title={t('admin.title')} detail={t('admin.entry')}
    onPress={() => router.push('/control-center')} last /></GlassSurface>;
}
