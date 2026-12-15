# APK / AAB build (owner steps)

> Provisional app ID `com.platinumsoundz.fivesleevesthreejs` — owner must confirm/freeze before any Play upload; changing it later creates a different Play app.

1. Install JDK 17 + Android Studio (SDK, build-tools) on the build machine.
2. `npm install && npm run build` (produces `dist/`).
3. `npm install @capacitor/core @capacitor/cli @capacitor/android` then `npx cap add android` (first time only), `npx cap sync android`.
4. Generate a release keystore **outside this repo** and back it up securely:
   `keytool -genkeypair -v -keystore ~/keys/fivesleeves-threejs.jks -alias fivesleeves -keyalg RSA -keysize 2048 -validity 10000`
   Never commit `*.jks`/`*.keystore` or passwords (`.gitignore` blocks them).
5. Bump `versionCode`/`versionName` in `android/app/build.gradle`, configure signing from environment/gradle properties outside the repo.
6. Signed AAB for Play: `cd android && ./gradlew bundleRelease`. APK for sideload testing: `./gradlew assembleRelease` (or `assembleDebug` for a quick test build).
7. Device checklist: fresh install on Samsung Galaxy S23+, touch controls, orientation, safe areas, performance/thermals in 3D scenes, offline behaviour, back button.
8. Icons: provide 192/512 PNG + adaptive icon foreground/background before Play submission.

Web redeploy: Vercel, framework Vite, build `npm run build`, output `dist` (see `vercel.json`). Note: repo currently ships `bun.lock` only; `npm install` will generate `package-lock.json` — owner should commit one lockfile and use it consistently in CI/Vercel.
