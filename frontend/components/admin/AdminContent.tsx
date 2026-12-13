import { DemoAdminConfirmation, DemoAdminDashboard } from '../../portfolio/DemoAdmin';
import React from 'react';
import { Text } from 'react-native';
import { AdminAppearance, adminAppearance } from '../../constants/theme';
import { TranslationKey, useTranslation } from '../../localization';
import { AdminErrorCode, AdminModuleName, adminStudioAvailable, adminUsersAvailable, adminModerationAvailable, adminAuditAvailable, adminSecurityAvailable, adminMonitoringAvailable, adminConfigurationAvailable, adminRolesAvailable } from '../../services/controlCenter';
import { AdminView } from '../../services/controlCenterSession';
import { AdminAction, AdminDataRow, AdminPanel, adminStyles } from './AdminChrome';

export const adminModuleKeys: Record<AdminModuleName, TranslationKey> = {
  access: 'admin.accessModule', system_status: 'admin.statusModule', updates_studio: 'admin.updatesModule', users: 'admin.usersModule',
  moderation: 'admin.moderationModule', roles: 'admin.rolesModule', audit: 'admin.auditModule', infrastructure: 'admin.infrastructureModule', system_settings: 'admin.settingsModule',
  security: 'security.title',
};
export function adminErrorKey(code: AdminErrorCode | null): TranslationKey {
  if (code === 'reauthentication_failed') return 'admin.wrongPassword';
  if (code === 'network_error') return 'admin.network';
  if (code === 'not_permitted') return 'admin.deniedBody';
  if (code === 'not_available' || code === 'module_not_available') return 'admin.unavailableBody';
  if (code === 'elevation_required' || code === 'authentication_required' || code === 'operation_expired' || code === 'security_context_changed') return 'admin.expiredBody';
  if (code === 'invalid_response') return 'admin.invalidResponse';
  if (code === 'operation_conflict') return 'admin.conflict';
  return 'admin.serverError';
}

export const AdminConfirmation = DemoAdminConfirmation;

export const AdminDashboard = DemoAdminDashboard;

export function AdminModules({ view, close, openStudio, openUsers, openModeration, openAudit, openSecurity, openMonitoring, openConfiguration, openRoles, appearance = adminAppearance }: { view: AdminView; close: () => void; openStudio?: () => void; openUsers?: () => void; openModeration?: () => void; openAudit?: () => void; openSecurity?: () => void; openMonitoring?: () => void; openConfiguration?: () => void; openRoles?: () => void; appearance?: AdminAppearance }) {
  const { t } = useTranslation(), s = adminStyles(appearance);
  return <AdminPanel appearance={appearance}>
    <Text accessibilityRole="header" style={s.heading}>{t('admin.modules')}</Text>
    <AdminAction title={t('admin.dashboard')} icon="grid-outline" onPress={close} appearance={appearance} />
    {view.capabilities?.modules.filter(module => module.name !== 'access' && module.available).map(module => module.name === 'updates_studio' && adminStudioAvailable(view.capabilities) && openStudio ?
      <AdminAction key={module.name} title={t('studio.title')} icon="paper-plane-outline" primary onPress={openStudio} appearance={appearance} /> :
      module.name === 'users' && adminUsersAvailable(view.capabilities) && openUsers ?
      <AdminAction key={module.name} title={t('users.title')} icon="people-outline" primary onPress={openUsers} appearance={appearance} /> :
      module.name === 'moderation' && adminModerationAvailable(view.capabilities) && openModeration ?
      <AdminAction key={module.name} title={t('moderation.title')} icon="shield-checkmark-outline" primary onPress={openModeration} appearance={appearance} /> :
      module.name === 'infrastructure' && adminMonitoringAvailable(view.capabilities) && openMonitoring ?
      <AdminAction key={module.name} title={t('monitoring.title')} icon="pulse-outline" primary onPress={openMonitoring} appearance={appearance} /> :
      module.name === 'audit' && adminAuditAvailable(view.capabilities) && openAudit ?
      <AdminAction key={module.name} title={t('audit.title')} icon="list-outline" primary onPress={openAudit} appearance={appearance} /> :
      module.name === 'roles' && adminRolesAvailable(view.capabilities) && openRoles ?
      <AdminAction key={module.name} title={t('roles.title')} icon="shield-outline" primary onPress={openRoles} appearance={appearance} /> :
      module.name === 'system_settings' && adminConfigurationAvailable(view.capabilities) && openConfiguration ?
      <AdminAction key={module.name} title={t('config.title')} icon="options-outline" primary onPress={openConfiguration} appearance={appearance} /> :
      module.name === 'security' && adminSecurityAvailable(view.capabilities) && openSecurity ?
      <AdminAction key={module.name} title={t('security.title')} icon="lock-closed-outline" primary onPress={openSecurity} appearance={appearance} /> :
      <AdminDataRow key={module.name} label={t(adminModuleKeys[module.name])}
        value={t(!module.permitted ? 'admin.permissionMissing' : module.available && module.name === 'system_status' ? 'admin.available' : 'admin.reserved')} appearance={appearance} />)}
    <Text style={s.detail}>{t(adminStudioAvailable(view.capabilities) ? 'studio.sectionsNote' : 'admin.updatesBlocker')}</Text>
  </AdminPanel>;
}
