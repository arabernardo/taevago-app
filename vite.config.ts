import { fileURLToPath, URL } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'
import { VitePWA } from 'vite-plugin-pwa'
import { resolveEnvironment } from './src/config/environmentPolicy'
import { resolveSupabaseConfig } from './src/config/supabaseConfig'

export default defineConfig(({ command, mode }) => {
  if (command === 'build') {
    const env = loadEnv(mode, process.cwd(), 'VITE_')
    // A web/native release must never allow development-only features.
    resolveEnvironment(false, env.VITE_APP_MODE, env.VITE_DATA_SOURCE)
    resolveSupabaseConfig(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY)
  }

  const nativeBuild = process.env.TAEVAGO_NATIVE_BUILD === '1'
  return {
    plugins: [
      vue(),
      // Build-only PWA; App.vue/usePWA register explicitly on secure web origins.
      // No worker in development or native WebViews.
      ...(command === 'build' && !nativeBuild ? [VitePWA({
        injectRegister: null,
        registerType: 'prompt',
        devOptions: { enabled: false },
        includeAssets: ['favicon.ico'],
        workbox: {
          // Precache the complete local app shell, including lazy route/map chunks.
          globPatterns: ['**/*.{html,js,mjs,css,ico,png,svg,webp,woff,woff2,webmanifest}'],
          // The plugin separately adds favicon, manifest and manifest icons.
          globIgnores: ['favicon.ico', 'icons/*.png', 'manifest.webmanifest'],
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          // B5 sends SKIP_WAITING only after an explicit safe user action.
          skipWaiting: false,
          navigateFallback: '/index.html',
          // Only app navigation routes, never API paths or arbitrary assets.
          navigateFallbackAllowlist: [
            /^\/(?:\?.*)?$/,
            /^\/tabs(?:\/(?:explore|add|profile))?\/?(?:\?.*)?$/,
            /^\/place\/[^/?]+\/?(?:\?.*)?$/,
            /^\/(?:emergency|settings|moderation|privacy|terms)\/?(?:\?.*)?$/,
            /^\/(?:welcome|login|register|forgot-password|reset-password|verify-email|auth\/(?:callback|google-callback))\/?(?:\?.*)?$/i,
          ],
          // No caching of live data, remote tiles, GPS requests or submissions.
          runtimeCaching: [],
        },
        manifest: {
          id: '/',
          name: 'Taevago',
          short_name: 'Taevago',
          description: 'Find nearby comfort rooms when you need them.',
          lang: 'en',
          theme_color: '#0f9d8a',
          background_color: '#f6f7f9',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          orientation: 'any',
          icons: [
            { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
      })] : []),
    ],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    build: {
      // @ionic/vue registers every Ionic component eagerly, so the framework chunk
      // is ~1.1 MB minified (~240 kB gzip) and can't be split further.
      chunkSizeWarningLimit: 1200,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return
            if (id.includes('@ionic') || id.includes('@stencil')) return 'ionic'
            if (id.includes('ionicons')) return 'ionicons'
            if (id.includes('@capacitor')) return 'capacitor'
            if (/vee-validate|zod/.test(id)) return 'forms'
            if (/[\\/](vue|@vue|vue-router|pinia|@tanstack)[\\/]/.test(id)) return 'vue'
          },
        },
      },
      target: 'es2021',
    },
    test: {
      environment: 'jsdom',
      include: ['src/**/*.test.ts'],
      // Unit tests always run against local mock data, whatever a developer's
      // git-ignored .env / .env.local selects (e.g. VITE_DATA_SOURCE=supabase).
      // Tests that need another mode override it with vi.stubEnv.
      env: { VITE_APP_MODE: 'development', VITE_DATA_SOURCE: 'mock' },
    },
    worker: {
      format: 'es'
    }
  }
})
