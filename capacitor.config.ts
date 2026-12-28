// Capacitor-ready configuration for Android / iOS mobile packaging.
// To initialize native shells: npx cap add android / npx cap add ios
const config = {
  appId: 'edu.adityauniversity.attendsync',
  appName: 'AttendSync AI',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
      backgroundColor: '#F5F5F9',
    },
  },
}

export default config
