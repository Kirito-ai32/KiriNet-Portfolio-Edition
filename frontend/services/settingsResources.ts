import { Language } from '../localization/core';
export const settingsLinks = (language: Language) => ({ website: `https://kirinet.uk/${language}/`, privacy: `https://kirinet.uk/${language}/privacy/`, terms: `https://kirinet.uk/${language}/terms/` });
export function applicationMetadata(native: { nativeApplicationVersion: string | null; nativeBuildVersion: string | null }, config?: { version?: string; android?: { versionCode?: number }; extra?: Record<string, unknown> } | null) {
  const version = native.nativeApplicationVersion || config?.version || null;
  const build = native.nativeBuildVersion || (config?.android?.versionCode != null ? String(config.android.versionCode) : null);
  const configured = config?.extra?.buildProfile;
  const stage = typeof configured === 'string' && ['alpha', 'beta'].includes(configured.toLowerCase()) ? configured.toLowerCase() : /(?:^|[-.])(alpha|beta)(?:[.-]|$)/i.exec(version || '')?.[1]?.toLowerCase() || null;
  return { version, build, stage };
}
