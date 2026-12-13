import React from 'react';
import { Text, View } from 'react-native';
import { adminAppearance, AdminAppearance } from '../../constants/theme';
import { useTranslation } from '../../localization';
import type { OwnWarning, OwnRestriction, AccountSanction } from '../../services/warningsContract';
import { adminStyles } from './AdminChrome';

// Shared safe projection in moderator and ordinary-user views. No authority logic.
export function SanctionRecord({ row, appearance = adminAppearance, children }: {
  row: OwnWarning | OwnRestriction | AccountSanction; appearance?: AdminAppearance; children?: React.ReactNode;
}) {
  const { t, locale } = useTranslation(), s = adminStyles(appearance), a = appearance.sanctions;
  const format = (value: string) => new Date(value).toLocaleString(locale === 'ru' ? 'ru-RU' : 'en-GB');
  const restricted = row.type === 'messaging_restriction';
  const account = row.type === 'account_suspension' || row.type === 'permanent_ban';
  const state = row.type === 'warning' ? row.status : row.effective_status;
  return <View style={{ borderWidth: 1, borderColor: appearance.border, borderRadius: a.recordRadius, padding: a.recordInset, gap: a.recordGap }}>
    <Text style={s.heading}>{t(account ? `adminSanctions.type.${row.type}` : restricted ? 'restrictions.type' : 'restrictions.warning')}</Text>
    <Text style={[s.body, { color: state === 'active' && account ? appearance.error : restricted && state === 'active' ? appearance.warning : appearance.secondary }]}>{t(row.type === 'warning' ? `warnings.status.${row.status}` : `restrictions.status.${state}`)}</Text>
    <Text selectable style={s.body}>{row.reason}</Text>
    {account && <Text style={s.detail}>{t('adminSanctions.issued')}: {format(row.created_at)}</Text>}
    <Text style={s.detail}>{t('restrictions.starts')}: {format(row.starts_at)}</Text>
    {(restricted || account) && <Text style={s.detail}>{t('restrictions.expires')}: {row.expires_at ? format(row.expires_at) : t('adminSanctions.noExpiry')}</Text>}
    {row.revoked_at && <Text style={s.detail}>{t('warnings.revokedAt')}: {format(row.revoked_at)}</Text>}
    {account && row.revoked_by && <Text selectable style={s.detail}>{t('adminSanctions.revokedBy')}: {row.revoked_by}</Text>}
    {account && row.revoked_reason && <Text selectable style={s.body}>{t('adminSanctions.revokedReason')}: {row.revoked_reason}</Text>}
    {children}
  </View>;
}
