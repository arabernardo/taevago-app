// Use production mode (including .env.production.local) without generating a PWA.
import { build } from 'vite'
process.env.TAEVAGO_NATIVE_BUILD = '1'
await build({ mode: 'production', build: { outDir: 'dist-native', emptyOutDir: true } })
