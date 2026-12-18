import { fileURLToPath, URL } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'
import { resolveEnvironment } from './src/config/environmentPolicy'

export default defineConfig(({ command, mode }) => {
  if (command === 'build') {
    const env = loadEnv(mode, process.cwd(), 'VITE_')
    // A web/native release must never allow development-only features.
    resolveEnvironment(false, env.VITE_APP_MODE, env.VITE_DATA_SOURCE)
  }

  return {
    plugins: [vue()],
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
    },
    test: { environment: 'jsdom', include: ['src/**/*.test.ts'] },
  }
})
