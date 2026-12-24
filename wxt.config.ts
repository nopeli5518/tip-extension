import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  srcDir: 'src',
  manifest: {
    name: 'TipBot PM Preview',
    version: '1.2.9',
    description: 'Tips a broadcaster from your account when they send you a private message, within limits you set.',
    permissions: ['activeTab', 'storage'],
    action: {
      default_title: 'Toggle Tip Bot',
    },
    browser_specific_settings: {
      gecko: {
        id: 'tip-bot@local.extension',
        strict_min_version: '128.0',
        data_collection_permissions: {
          required: ['none'],
        },
      },
    },
  },
  vite: () => ({
    plugins: [tailwindcss()],
  }),
});
