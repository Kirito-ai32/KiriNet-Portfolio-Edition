import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, AppState, BackHandler, KeyboardAvoidingView, Platform, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Backdrop } from '../../components/ui/Backdrop';
import { AdminAction, AdminPanel, adminStyles } from '../../components/admin/AdminChrome';
import { AdminConfirmation, AdminDashboard, AdminModules, adminErrorKey } from '../../components/admin/AdminContent';
import { adminAppearance as a } from '../../constants/theme';
import { useInteractionBlocker } from '../../hooks/useInteractionBlocker';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useTranslation } from '../../localization';
import { controlCenter, useControlCenter } from '../../stores/controlCenterStore';
import { updatesStudio, useUpdatesStudio } from '../../stores/updatesStudioStore';
import { UpdatesStudio } from '../../components/admin/UpdatesStudio';
import { StudioDialog } from '../../components/admin/StudioChrome';
import { adminEntrance } from '../../services/adminMotion';
import { usersManagement, useUsersManagement } from '../../stores/usersManagementStore';
import { UsersManagement } from '../../components/admin/UsersManagement';
import { moderationCenter, useModerationCenter } from '../../stores/moderationStore';
import { ModerationCenter } from '../../components/admin/ModerationCenter';
import { ModerationConfirm } from '../../components/admin/ModerationChrome';
import { auditSecurity, useAuditSecurity } from '../../stores/auditSecurityStore';
import { AuditSecurityCenter } from '../../components/admin/AuditSecurityCenter';
import { systemConfiguration, useSystemConfiguration } from '../../stores/systemConfigurationStore';
import { SystemConfiguration } from '../../components/admin/SystemConfiguration';
import { rolesManagement, useRolesManagement } from '../../stores/rolesManagementStore';
import { RolesManagement } from '../../components/admin/RolesManagement';

export default function ControlCenterScreen() {
  const view = useControlCenter(), router = useRouter(), { t } = useTranslation(), insets = useSafeAreaInsets();
  const [focused, setFocused] = useState(false), [menu, setMenu] = useState(false), menuRef = useRef(false);
  const studio = useUpdatesStudio(), [areaEpoch, setAreaEpoch] = useState<number | null>(null), areaRef = useRef(false);
  const users = useUsersManagement(), [usersEpoch, setUsersEpoch] = useState<number | null>(null), usersRef = useRef(false);
  const moderation = useModerationCenter(), [moderationEpoch, setModerationEpoch] = useState<number | null>(null), moderationRef = useRef(false);
  const audit = useAuditSecurity(), [auditEpoch, setAuditEpoch] = useState<number | null>(null), auditRef = useRef(false), liveRef = useRef(false);
  const [exitEpoch, setExitEpoch] = useState<number | null>(null);
  const configuration = useSystemConfiguration(), [configurationEpoch, setConfigurationEpoch] = useState<number | null>(null), configurationRef = useRef(false);
  const roles = useRolesManagement(), [rolesEpoch, setRolesEpoch] = useState<number | null>(null), rolesRef = useRef(false);
  const reduced = useReducedMotion(), [opacity] = useState(() => new Animated.Value(1)), s = adminStyles(a);
  useInteractionBlocker('modal', focused);
  const forceExit = useCallback(() => { controlCenter.leave(); router.replace('/(tabs)/settings'); }, [router]);
  const endOwn = async (scope: number) => {
    const result = await auditSecurity.end(scope);
    if (!result || result.outcome === 'stale' || !liveRef.current || controlCenter.getState().epoch !== result.epoch) return;
    if (result.outcome === 'unconfirmed') Alert.alert(t('security.title'), t('security.unconfirmed'));
    router.replace('/(tabs)/settings');
  };
  const exit = useCallback(() => {
    if (controlCenter.hasRolesAccess() && rolesManagement.needsConfirmation() || controlCenter.hasConfigurationAccess() && systemConfiguration.needsConfirmation() || controlCenter.hasStudioAccess() && updatesStudio.needsConfirmation() || controlCenter.hasModerationAccess() && moderationCenter.needsConfirmation()) setExitEpoch(controlCenter.getState().epoch);
    else forceExit();
  }, [forceExit]);
  const toggleMenu = (value: boolean) => { menuRef.current = value; setMenu(value); };
  const openRoles = (subject?: string) => {
    if (!controlCenter.hasRolesAccess() || view.epoch !== controlCenter.getState().epoch || rolesRef.current ||
      configurationRef.current || auditRef.current || moderationRef.current || areaRef.current) return;
    usersRef.current = false; setUsersEpoch(null); usersManagement.close();
    rolesRef.current = true; setRolesEpoch(view.epoch); toggleMenu(false); void rolesManagement.open(subject);
  };
  const rolesBack = () => { if (rolesManagement.back()) { rolesRef.current = false; setRolesEpoch(null); } };
  const openConfiguration = () => {
    if (!controlCenter.hasConfigurationAccess() || controlCenter.getState().epoch !== view.epoch || areaRef.current || usersRef.current || moderationRef.current || auditRef.current) return;
    toggleMenu(false); configurationRef.current = true; setConfigurationEpoch(view.epoch); void systemConfiguration.open();
  };
  const configurationBack = () => { if (systemConfiguration.back()) { configurationRef.current = false; setConfigurationEpoch(null); } };
  useEffect(() => controlCenter.subscribe(() => {
    if (configurationEpoch !== null && (configurationEpoch !== controlCenter.getState().epoch || !controlCenter.hasConfigurationAccess())) {
      configurationRef.current = false; setConfigurationEpoch(null); systemConfiguration.close();
    }
  }), [configurationEpoch]);
  const openStudio = () => {
    if (!controlCenter.hasStudioAccess() || controlCenter.getState().epoch !== view.epoch || auditRef.current && auditSecurity.getState().mode !== null || moderationRef.current || usersRef.current || areaRef.current) return;
    moderationCenter.close(); setModerationEpoch(null);
    usersRef.current = false; setUsersEpoch(null); usersManagement.close();
    toggleMenu(false); areaRef.current = true; setAreaEpoch(view.epoch); void updatesStudio.load();
  };
  const openUsers = () => {
    if (!controlCenter.hasUsersAccess() || controlCenter.getState().epoch !== view.epoch || auditRef.current && auditSecurity.getState().mode !== null || moderationRef.current || usersRef.current || areaRef.current) return;
    moderationCenter.close(); setModerationEpoch(null);
    areaRef.current = false; setAreaEpoch(null); toggleMenu(false);
    usersManagement.close(); usersRef.current = true; setUsersEpoch(view.epoch);
  };
  const openModeration = () => {
    if (!controlCenter.hasModerationAccess() || controlCenter.getState().epoch !== view.epoch || auditRef.current && auditSecurity.getState().mode !== null || moderationRef.current || usersRef.current || areaRef.current) return;
    usersManagement.close(); toggleMenu(false); moderationCenter.close();
    moderationRef.current = true; setModerationEpoch(view.epoch); void moderationCenter.load();
  };
  const openAuditArea = (mode: 'audit' | 'security' | 'monitoring') => {
    if (controlCenter.getState().epoch !== view.epoch || auditRef.current && auditSecurity.getState().mode !== null || moderationRef.current || usersRef.current || areaRef.current ||
      !(mode === 'monitoring' ? controlCenter.hasMonitoringAccess() : mode === 'audit' ? controlCenter.hasAuditAccess() : controlCenter.hasSecurityAccess())) return;
    toggleMenu(false); usersManagement.close(); moderationCenter.close();
    auditRef.current = true; setAuditEpoch(view.epoch); auditSecurity.open(mode);
  };
  const auditBack = () => { if (!auditSecurity.back()) { auditSecurity.close(); auditRef.current = false; setAuditEpoch(null); } };
  const moderationBack = () => { if (!moderationCenter.back()) { moderationCenter.close(); moderationRef.current = false; setModerationEpoch(null); } };
  const usersBack = () => { if (!usersManagement.back()) { usersManagement.close(); usersRef.current = false; setUsersEpoch(null); } };
  const studioBack = () => { if (!updatesStudio.back()) { areaRef.current = false; setAreaEpoch(null); } };
  useFocusEffect(useCallback(() => {
    let live = true;
    liveRef.current = true; auditRef.current = false; setAuditEpoch(null); auditSecurity.close();
    configurationRef.current = false; setConfigurationEpoch(null); systemConfiguration.close();
    rolesRef.current = false; setRolesEpoch(null); rolesManagement.close();
    areaRef.current = false; setAreaEpoch(null);
    usersRef.current = false; setUsersEpoch(null); usersManagement.close();
    moderationRef.current = false; setModerationEpoch(null); moderationCenter.close();
    setFocused(true); void controlCenter.enter();
    const appState = AppState.addEventListener('change', value => {
      if (!live) return;
      menuRef.current = false; setMenu(false);
      auditRef.current = false; setAuditEpoch(null); auditSecurity.close();
      areaRef.current = false; setAreaEpoch(null);
      usersRef.current = false; setUsersEpoch(null);
      moderationRef.current = false; setModerationEpoch(null);
      configurationRef.current = false; setConfigurationEpoch(null); systemConfiguration.close();
      rolesRef.current = false; setRolesEpoch(null); rolesManagement.close();
      if (value === 'active') void controlCenter.enter(); else controlCenter.suspend();
    });
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!live) return false;
      if (menuRef.current) { menuRef.current = false; setMenu(false); }
      else if (rolesRef.current && controlCenter.hasRolesAccess()) rolesBack();
      else if (configurationRef.current && controlCenter.hasConfigurationAccess()) configurationBack();
      else if (auditRef.current && (controlCenter.hasAuditAccess() || controlCenter.hasSecurityAccess() || controlCenter.hasMonitoringAccess())) {
        if (!auditSecurity.back()) { auditSecurity.close(); auditRef.current = false; setAuditEpoch(null); }
      }
      else if (moderationRef.current && controlCenter.hasModerationAccess()) {
        if (!moderationCenter.back()) { moderationCenter.close(); moderationRef.current = false; setModerationEpoch(null); }
      } else if (usersRef.current && controlCenter.hasUsersAccess()) {
        if (!usersManagement.back()) { usersManagement.close(); usersRef.current = false; setUsersEpoch(null); }
      } else if (areaRef.current && controlCenter.hasStudioAccess()) {
        if (!updatesStudio.back()) { areaRef.current = false; setAreaEpoch(null); }
      } else exit();
      return true;
    });
    // Revalidation detects revocation/role/gate changes; it never renews the grant.
    const timer = setInterval(() => { if (live && AppState.currentState === 'active') void controlCenter.revalidate(); }, 30000);
    return () => { live = false; liveRef.current = false; auditRef.current = false; auditSecurity.close(); setFocused(false); areaRef.current = false; usersRef.current = false; moderationRef.current = false; menuRef.current = false; setMenu(false); appState.remove(); back.remove(); clearInterval(timer); controlCenter.leave(); };
  }, [exit]));
  useEffect(() => {
    // Current state fades in; revoked content is removed immediately, never faded out.
    return adminEntrance(opacity, reduced, () => Animated.timing(opacity, { toValue: 1, duration: a.enterDuration, useNativeDriver: Platform.OS !== 'web' }));
  }, [view.phase, reduced, opacity]);
  const active = focused && controlCenter.hasAccess(), confirmation = focused && view.phase === 'confirmation';
  const configurationOpen = active && configurationEpoch === view.epoch && controlCenter.hasConfigurationAccess();
  const rolesOpen = active && rolesEpoch === view.epoch && controlCenter.hasRolesAccess();
  const studioOpen = active && areaEpoch === view.epoch && controlCenter.hasStudioAccess();
  const usersOpen = active && usersEpoch === view.epoch && controlCenter.hasUsersAccess();
  const moderationOpen = active && moderationEpoch === view.epoch && controlCenter.hasModerationAccess();
  const auditOpen = active && auditEpoch === view.epoch && (audit.mode === 'monitoring' ? controlCenter.hasMonitoringAccess() : audit.mode === 'audit' ? controlCenter.hasAuditAccess() : audit.mode === 'security' && controlCenter.hasSecurityAccess());
  const waiting = !focused || view.phase === 'checking' || view.phase === 'idle';
  const phase = view.phase === 'denied' ? 'denied' : view.phase === 'unavailable' ? 'unavailable' : view.phase === 'expired' ? 'expired' : 'error';
  const phaseBody = { denied: 'admin.deniedBody', unavailable: 'admin.unavailableBody', expired: 'admin.expiredBody', error: 'admin.serverError' } as const;
  return <View style={{ flex: 1, backgroundColor: a.background }}><Backdrop auth />
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : rolesOpen || configurationOpen || studioOpen || usersOpen || moderationOpen || auditOpen ? 'height' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
        refreshControl={auditOpen ? <RefreshControl refreshing={audit.loading} onRefresh={() => { void auditSecurity.refresh(); }} tintColor={a.accent} /> : moderationOpen && moderation.screen === 'queue' ? <RefreshControl refreshing={moderation.loading} onRefresh={() => { void moderationCenter.refresh(); }} tintColor={a.accent} /> :
          usersOpen && users.screen === 'directory' ? <RefreshControl refreshing={users.loading} onRefresh={() => { void usersManagement.refresh(); }} tintColor={a.accent} /> :
          studioOpen && studio.screen === 'publications' ? <RefreshControl refreshing={studio.loading} onRefresh={() => { void updatesStudio.load(); }} tintColor={a.accent} /> : undefined}
        contentContainerStyle={{ paddingTop: insets.top + a.gap, paddingBottom: insets.bottom + a.sectionGap, paddingHorizontal: a.inset,
          gap: a.sectionGap, flexGrow: 1, width: '100%', maxWidth: a.maxWidth, alignSelf: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: a.gap }}>
          <View style={{ flex: 1 }}><Text accessibilityRole="header" style={s.title}>{t('admin.title')}</Text><Text style={s.detail}>{t(active ? rolesOpen ? 'roles.title' : configurationOpen ? 'config.title' : auditOpen ? audit.mode === 'monitoring' ? 'monitoring.title' : audit.mode === 'audit' ? 'audit.title' : 'security.title' : moderationOpen ? 'moderation.title' : usersOpen ? 'users.title' : studioOpen ? 'studio.title' : 'admin.dashboard' : 'admin.entry')}</Text></View>
          {active && !rolesOpen && !configurationOpen && !studioOpen && !usersOpen && !moderationOpen && !auditOpen && <AdminAction iconOnly title={t(menu ? 'admin.closeMenu' : 'admin.menu')} icon={menu ? 'close-outline' : 'menu-outline'} onPress={() => toggleMenu(!menu)} />}
        </View>
        <Animated.View testID="admin-content" style={{ opacity, gap: a.sectionGap, flexGrow: 1, justifyContent: active ? 'flex-start' : 'center' }}>
          {waiting ? <AdminPanel><ActivityIndicator color={a.accent} /><Text style={s.body}>{t('admin.checking')}</Text></AdminPanel>
            : confirmation ? <AdminConfirmation key={view.epoch} view={view} submit={password => {
              if (controlCenter.getState().epoch === view.epoch) void controlCenter.reauthenticate(password);
            }} />
              : active ? <>
                {rolesOpen ? <RolesManagement view={roles} controller={rolesManagement} back={rolesBack} /> : configurationOpen ? <SystemConfiguration view={configuration} controller={systemConfiguration} back={configurationBack} /> : auditOpen ? <AuditSecurityCenter view={audit} controller={auditSecurity} capabilities={view.capabilities} back={auditBack} end={scope => { void endOwn(scope); }} /> : moderationOpen ? <ModerationCenter controller={moderationCenter} view={moderation} back={moderationBack} /> : usersOpen ? <UsersManagement controller={usersManagement} view={users} back={usersBack} openRoles={controlCenter.hasRolesAccess() ? openRoles : undefined} /> : studioOpen ? <UpdatesStudio controller={updatesStudio} view={studio} back={studioBack} /> : <>
                  {menu ? <AdminModules view={view} close={() => toggleMenu(false)} openStudio={openStudio} openUsers={openUsers} openModeration={openModeration} openAudit={() => openAuditArea('audit')} openSecurity={() => openAuditArea('security')} openMonitoring={() => openAuditArea('monitoring')} openConfiguration={openConfiguration} openRoles={() => openRoles()} /> : <>
                    <AdminDashboard view={view} />
                    {controlCenter.hasRolesAccess() && <AdminAction title={t('roles.title')} icon="shield-outline" primary onPress={() => openRoles()} />}
                    {controlCenter.hasConfigurationAccess() && <AdminAction title={t('config.title')} icon="options-outline" primary onPress={openConfiguration} />}
                    {controlCenter.hasStudioAccess() && <AdminAction title={t('studio.title')} icon="paper-plane-outline" primary onPress={openStudio} />}
                    {controlCenter.hasUsersAccess() && <AdminAction title={t('users.title')} icon="people-outline" primary onPress={openUsers} />}
                    {controlCenter.hasModerationAccess() && <AdminAction title={t('moderation.title')} icon="shield-checkmark-outline" primary onPress={openModeration} />}
                    {controlCenter.hasAuditAccess() && <AdminAction title={t('audit.title')} icon="list-outline" primary onPress={() => openAuditArea('audit')} />}
                    {controlCenter.hasMonitoringAccess() && <AdminAction title={t('monitoring.title')} icon="pulse-outline" primary onPress={() => openAuditArea('monitoring')} />}
                    {controlCenter.hasSecurityAccess() && <AdminAction title={t('security.title')} icon="lock-closed-outline" primary onPress={() => openAuditArea('security')} />}
                  </>}
                  <AdminAction title={t('admin.refresh')} icon="refresh-outline" busy={view.busy} onPress={() => { void controlCenter.revalidate(); }} />
                </>}
              </> : <AdminPanel>
                <Text accessibilityRole="header" style={s.title}>{t(`admin.${phase}`)}</Text>
                <Text accessibilityRole="alert" style={s.body}>{t(view.error ? adminErrorKey(view.error) : phaseBody[phase])}</Text>
                <AdminAction title={t('admin.retry')} onPress={() => { void controlCenter.enter(); }} primary />
              </AdminPanel>}
        </Animated.View>
        <AdminAction title={t('admin.back')} icon="arrow-back-outline" onPress={exit} />
      </ScrollView>
    </KeyboardAvoidingView>
    {active && exitEpoch === view.epoch && (rolesOpen || configurationOpen ? <ModerationConfirm title={t('config.leaveTitle')} body={t('config.leaveBody')} label={t('config.discard')} cancel={() => setExitEpoch(null)} confirm={() => { if (liveRef.current && controlCenter.getState().epoch === exitEpoch) forceExit(); }} /> : moderationOpen ? <ModerationConfirm title={t('moderation.leaveTitle')} body={t('moderation.leaveBody')}
      label={t('moderation.discard')} cancel={() => setExitEpoch(null)} confirm={() => { if (liveRef.current && controlCenter.getState().epoch === exitEpoch) forceExit(); }} /> :
      <StudioDialog title={t('studio.leaveTitle')} body={t('studio.leaveBody')} action={t('studio.leave')} cancel={() => setExitEpoch(null)} confirm={() => { if (liveRef.current && controlCenter.getState().epoch === exitEpoch) forceExit(); }} />)}
  </View>;
}
