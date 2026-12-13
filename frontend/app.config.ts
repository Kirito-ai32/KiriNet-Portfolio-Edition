import type { ExpoConfig } from 'expo/config';
const baseUrl = process.env.KIRINET_BASE_PATH || '';
if (baseUrl && (!/^\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(baseUrl))) throw new Error('Invalid portfolio deployment base path');
export default { name: 'KiriNet Portfolio', slug: 'kirinet-portfolio-edition', version: '1.0.0', platforms: ['web'], userInterfaceStyle: 'dark', web: { bundler: 'metro', output: 'single', favicon: './assets/images/kirinet-icon.png' }, plugins: ['expo-router', 'expo-font', 'expo-asset'], experiments: { typedRoutes: true, baseUrl }, extra: { router: { origin: false } } } satisfies ExpoConfig;
