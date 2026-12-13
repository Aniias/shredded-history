import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.shreddedhistory.puzzle',
  appName: 'Shredded History',
  webDir: 'dist',
  android: {
    backgroundColor: '#12100e',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    StatusBar: {
      overlaysWebView: false,
      style: 'DARK',
      backgroundColor: '#12100e',
    },
  },
};

export default config;
