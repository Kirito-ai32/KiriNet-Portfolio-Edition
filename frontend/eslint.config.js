// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  { ignores: ['dist/**', '.expo/**', '.metro-cache/**', '.ui-v2-*/**'] },
  expoConfig,
  {
    files: ['scripts/**/*.js', 'plugins/**/*.js', 'configuration/**/*.js'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: { __dirname: 'readonly', Buffer: 'readonly' },
    },
  },
  {
    rules: {
      // Keep SDK 57's new performance advice visible without blocking the SDK migration.
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
]);
