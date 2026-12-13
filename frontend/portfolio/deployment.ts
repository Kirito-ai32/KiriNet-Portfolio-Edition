// Expo inlines this non-secret value from experiments.baseUrl in a web export.
export const deploymentBase = (process.env.EXPO_BASE_URL || '').replace(/\/$/, '');
export function publicPath(path: string): string {
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) throw new Error('Expected an application-local resource path');
  return deploymentBase && path !== deploymentBase && !path.startsWith(deploymentBase + '/') ? deploymentBase + path : path;
}
export const applicationScope = publicPath('/');
