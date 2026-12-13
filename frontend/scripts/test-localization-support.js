const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
function load(file, modules = {}, globals = {}) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText, { exports, require: name => {
    if (name in modules) return modules[name];
    if (/\/adminHistory$/.test(name)) return load('services/adminHistory.ts');
    // Legacy suites isolate presentation/transport. Stage7E-C explicitly injects
    // the REAL AccountAccess controller in its dedicated lifecycle suite.
    if (/\/accountAccessCore$/.test(name)) return load('services/accountAccessCore.ts');
    if (/\/accountAccess$/.test(name)) return { accountAccess: {
      allowed: () => true, ensure: async () => {}, require() {}, current: () => true,
      observe() {}, recheck: async () => {}, bind: async () => {},
      getState: () => ({ phase: 'allowed' }), subscribe: () => () => {},
      operation: () => ({ scope: { userId: 'alice', revision: 1 }, signal: { addEventListener() {}, removeEventListener() {} }, release() {} }),
    }, setAccountAccessChecker() {}, bindAccountAccess: async () => {} };
    if (/\/useAccountAccess$/.test(name)) return { useAccountNetwork: () => true, useAccountAccess: () => ({ phase: 'allowed' }) };
    if (/\/messagingRestriction$/.test(name)) return load('services/messagingRestriction.ts');
    if (/\/updatesStudioContract$/.test(name)) return load('services/updatesStudioContract.ts');
    if (/\/usersManagementContract$/.test(name)) return load('services/usersManagementContract.ts');
    if (/\/moderationContract$/.test(name)) return load('services/moderationContract.ts');
    if (/\/auditSecurityContract$/.test(name)) return load('services/auditSecurityContract.ts', {}, { URLSearchParams });
    if (/\/monitoringContract$/.test(name)) return load('services/monitoringContract.ts');
    if (/\/warningsContract$/.test(name)) return load('services/warningsContract.ts');
    if (/\/WarningsPanel$/.test(name)) return { WarningsPanel: () => null, WarningsEntry: () => null };
    if (/\/MessagingRestrictionNotice$/.test(name)) return { MessagingRestrictionNotice: () => null };
    // Legacy route fixtures cover existing workspaces; Stage 6 has a real controller fixture.
    if (/\/auditSecurityStore$/.test(name)) return { auditSecurity: { close() {} }, useAuditSecurity: () => ({ mode: null }) };
    if (/\/AuditSecurityCenter$/.test(name)) return { AuditSecurityCenter: 'AuditSecurity' };
    if (/\/MonitoringCenter$/.test(name)) return { MonitoringCenter: 'Monitoring' };
    if (/\/ReportFlow$/.test(name)) return { ReportHost: () => null, ReportEntry: () => null, UpdatesInfo: () => null, useReportAvailability: () => ({ available: false }) };
    if (/\/userReportsStore$/.test(name)) return { userReports: {} };
    if (/\/userReports$/.test(name)) return { reportableMessage: () => false };
    if (/\/authRestore$/.test(name)) return { prepareAuthStorage: async () => {} };
    // Existing screen tests stub the new visual interaction boundary; dedicated Island tests exercise it.
    if (/\/useInteractionBlocker$/.test(name)) return { useInteractionBlocker() {} };
    // Screen-only localization harness; real rows/responders are exercised in gestures-test-support.
    if (/\/ChatSwipeRow$/.test(name)) return { ChatSwipeRow: 'ChatSwipeRow' };
    // Entry has its own capability/lifecycle suite; legacy screen snapshots never make admin requests.
    if (/\/ControlCenterEntry$/.test(name)) return { ControlCenterEntry: () => null };
    if (/\/downloadActivity$/.test(name)) return { beginDownload: () => ({ exporting() {}, done() {}, fail() {} }) };
    if (/\/mediaPresentation$/.test(name)) return load('services/mediaPresentation.ts');
    if (/\/androidIntegration$/.test(name)) return load('services/androidIntegration.ts');
    if (/\/(replyGesture|messageNavigation)$/.test(name)) return load('services/' + name.split('/').at(-1) + '.ts');
    if (/\/nativeMediaUpload$/.test(name)) return { mediaUploadTransport: () => { throw new Error('Native upload must be explicitly mocked in this harness'); } };
    if (/\/officialUpdates$/.test(name)) return load('services/officialUpdates.ts', { './chatUx': load('services/chatUx.ts') });
    if (/\/configurationContract$/.test(name)) return load('services/configurationContract.ts');
    if (/\/rolesContract$/.test(name)) return load('services/rolesContract.ts');
    if (/\/visibilityContract$/.test(name)) return load('services/visibilityContract.ts');
    if (/\/rolesManagementStore$/.test(name)) return { rolesManagement: { close() {}, needsConfirmation: () => false }, useRolesManagement: () => ({ open: false }) };
    if (/\/RolesManagement$/.test(name)) return { RolesManagement: 'RolesManagement' };
    if (/\/systemConfigurationStore$/.test(name)) return { systemConfiguration: { close() {}, needsConfirmation: () => false }, useSystemConfiguration: () => ({ open: false }) };
    if (/\/SystemConfiguration$/.test(name)) return { SystemConfiguration: 'SystemConfiguration' };
    throw new Error(`Unexpected import ${name} in ${file}`);
  }, Date, Promise, Map, Set, console, setTimeout, clearTimeout, ...globals }, { filename: file });
  return exports;
}
const core = load('localization/core.ts', { './ru.json': require('../localization/ru.json'), './en.json': require('../localization/en.json') });
let locale = 'ru';
const localization = {
  t: (key, params) => core.translate(locale, key, params),
  getLocale: () => locale,
  userError: (error, fallback) => core.errorText(locale, error, fallback),
  translateUiText: value => core.noticeText(locale, value),
  previewText: (message, fallback) => core.messagePreview(locale, message, fallback),
  useTranslation: () => ({ locale, t: localization.t }),
};
const conversationState = load('services/conversationState.ts');
function dependency(name) {
  if (/\/useAccountAccess$/.test(name)) return { useAccountNetwork: () => true, useAccountAccess: () => ({ phase: 'allowed' }) };
  if (/\/accountAccessCore$/.test(name)) return load('services/accountAccessCore.ts');
  if (/\/accountAccess$/.test(name)) return { accountAccess: {
    allowed: () => true, ensure: async () => {}, current: () => true, require() {}, observe() {},
    subscribe: () => () => {}, getState: () => ({ phase: 'allowed' }), recheck: async () => {},
    operation: () => ({ scope: { userId: 'alice', revision: 1 }, signal: { addEventListener() {}, removeEventListener() {} }, release() {} }),
  }, setAccountAccessChecker() {} };
  if (/\/MessagingRestrictionNotice$/.test(name)) return { MessagingRestrictionNotice: () => null };
  if (/\/messagingRestriction$/.test(name)) return load('services/messagingRestriction.ts');
  if (/\/useInteractionBlocker$/.test(name)) return { useInteractionBlocker() {} };
  if (/\/mediaPresentation$/.test(name)) return load('services/mediaPresentation.ts');
  if (/\/androidIntegration$/.test(name)) return load('services/androidIntegration.ts');
  if (/\/nativeMediaUpload$/.test(name)) return { mediaUploadTransport: () => { throw new Error('Native upload must be explicitly mocked in this harness'); } };
  if (/\/localization$/.test(name)) return localization;
  if (/\/conversationState$/.test(name)) return conversationState;
  throw new Error(`Unexpected import ${name}`);
}
module.exports = { load, core, localization, conversationState, dependency, setLocale: value => { locale = value; } };
