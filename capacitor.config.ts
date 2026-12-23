import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'ph.taevago.app',
  appName: 'Taevago',
  webDir: 'dist-native',
  backgroundColor: '#f6f7f9',
  plugins: {
    SystemBars: {
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
      style: 'LIGHT',
      hidden: false,
    },
  },
}

export default config
