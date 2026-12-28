# Capacitor Android Build Guide — AttendSync AI

AttendSync AI is configured as a Capacitor-ready Progressive Web App ([capacitor.config.ts](capacitor.config.ts)) targeting `edu.adityauniversity.attendsync`.

---

## 1. Prerequisites
- **Node.js 22+** and **npm**
- **Java Development Kit (JDK) 17**
- **Android Studio** (with Android SDK Platform 34+ and Build-Tools installed)
- Valid production `.env.production` containing `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (never build a production APK with Demo Mode enabled or with `service_role` keys)

---

## 2. Install Capacitor & Add Android Platform
From the project root (`AttendSync-AI-v2`):

```bash
npm ci
npm install @capacitor/core @capacitor/android
npm install -D @capacitor/cli
```

Build the production web bundle (`dist/`):
```bash
npm run build
```

Initialize the native Android project (first time only):
```bash
npx cap add android
```

Sync web assets and Capacitor config into the Android project:
```bash
npm run cap:sync
```

---

## 3. Configure Android Permissions & Security
In `android/app/src/main/AndroidManifest.xml`, verify:
- `android.permission.INTERNET` is enabled (required for Supabase Auth/API).
- `android.permission.CAMERA` is declared if HODs capture paper permission letters with the device camera.
- `android:usesCleartextTraffic="false"` for production builds (HTTPS only).
- Ensure `capacitor.config.ts` keeps `server.androidScheme: 'https'`.

---

## 4. Build Debug APK or Signed Release Bundle (AAB)
Open in Android Studio:
```bash
npm run cap:open:android
```

Or build from the command line:
```bash
cd android
# Debug APK (for internal QA testing on physical Android devices)
./gradlew assembleDebug

# Release AAB (for Google Play / internal enterprise distribution; requires keystore)
./gradlew bundleRelease
```

Artifacts will be generated under:
- `android/app/build/outputs/apk/debug/app-debug.apk`
- `android/app/build/outputs/bundle/release/app-release.aab`

---

## 5. Verification Before Campus Distribution
- [ ] Verify staff sign-in works over HTTPS against the institutional Supabase project.
- [ ] Verify Demo role selector does **not** appear in the APK.
- [ ] Verify Faculty accounts cannot see upload/revoke controls and only see their own CYF classes.
- [ ] Verify camera capture & PDF/image upload work for HOD accounts on Android 12–15.
- [ ] Verify no horizontal overflow on 360dp–412dp phone screens and 768dp+ tablets.
