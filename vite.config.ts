import { fileURLToPath, URL } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

export default defineConfig({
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
})
