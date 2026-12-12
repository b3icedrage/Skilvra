import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

export default defineConfig(({mode}) => {
  // Read server-side build environment variables without requiring the VITE_ prefix.
  // Firebase web configuration is public client configuration, not a private credential.
  const env = loadEnv(mode, process.cwd(), '');
  const isGitHubPages = process.env.GITHUB_PAGES === 'true';
  const firebaseConfig = {
    apiKey: env.FIREBASE_API_KEY || env.VITE_FIREBASE_API_KEY || (isGitHubPages ? 'github-pages-preview' : undefined),
    authDomain: env.FIREBASE_AUTH_DOMAIN || env.VITE_FIREBASE_AUTH_DOMAIN || (isGitHubPages ? 'localhost' : undefined),
    projectId: env.FIREBASE_PROJECT_ID || env.VITE_FIREBASE_PROJECT_ID || (isGitHubPages ? 'skilvra-static-preview' : undefined),
    storageBucket: env.FIREBASE_STORAGE_BUCKET || env.VITE_FIREBASE_STORAGE_BUCKET || (isGitHubPages ? 'skilvra-static-preview.invalid' : undefined),
    appId: env.FIREBASE_APP_ID || env.VITE_FIREBASE_APP_ID || (isGitHubPages ? '1:0:web:github-pages-preview' : undefined),
    messagingSenderId: env.FIREBASE_MESSAGING_SENDER_ID || env.VITE_FIREBASE_MESSAGING_SENDER_ID || (isGitHubPages ? '0' : undefined),
  };

  return {
    base: isGitHubPages ? '/Skilvra/' : '/',
    define: {
      __FIREBASE_CONFIG__: JSON.stringify(firebaseConfig),
    },
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." still resolve in production.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
