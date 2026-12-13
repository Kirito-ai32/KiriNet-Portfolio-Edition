import React from 'react';
import { Linking } from 'react-native';
import { useTranslation } from '../../localization';
import { settingsLinks } from '../../services/settingsResources';
import { showNotice } from '../../stores/noticeStore';
import { SettingsRow } from './SettingsRow';
import { ConceptPanel } from './ConceptPanel';

export function ResourceLinks() {
  const { t, locale } = useTranslation(), links = settingsLinks(locale);
  const open = (url: string) => { void Linking.openURL(url).catch(() => showNotice({ messageKey: 'settings.linkFailed' })); };
  return <ConceptPanel>
    <SettingsRow icon="globe-outline" title={t('settings.website')} onPress={() => open(links.website)} />
    <SettingsRow icon="shield-checkmark-outline" title={t('settings.privacyPolicy')} onPress={() => open(links.privacy)} />
    <SettingsRow icon="document-text-outline" title={t('settings.terms')} onPress={() => open(links.terms)} last />
  </ConceptPanel>;
}
