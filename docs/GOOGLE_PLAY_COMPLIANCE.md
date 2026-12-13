# Google Play Store Compliance Guide — Shredded History

This checklist ensures **Shredded History** passes Google Play review cleanly and remains compliant with Google Play Developer Program Policies.

---

## 1. Intellectual Property & Copyright (100% Safe)
- **Historical Texts:** All 12 campaign letters are verified **Public Domain** works (authors deceased > 100 years ago: Leonardo da Vinci, Galileo Galilei, Benjamin Franklin, Queen Elizabeth I, Frederick Douglass, Abraham Lincoln, Ludwig van Beethoven, Jane Austen, Vincent van Gogh, Charles Darwin, Nikola Tesla, Marie Curie).
- **Audio & Visuals:** All paper textures, wax seals, ornaments, and sound effects (Web Audio API Foley synthesizer) are 100% procedurally generated in code—zero third-party copyrighted stock assets.
- **Fonts:** Loaded via Google Fonts (OFL open-source licenses: *Cinzel*, *Cormorant Garamond*, *Special Elite*, *Dancing Script*, *Inter*) with system fallbacks.

## 2. Google AdMob & Better Ads Policy
- **Test Ad IDs in Development:** `src/services/monetization.ts` defaults to Google's official Android test ad unit IDs so developer testing never triggers invalid-traffic suspension.
- **Production Switch:** Before building your release `.aab`, create `.env.production` with:
  ```env
  VITE_ADMOB_PRODUCTION=true
  VITE_ADMOB_INTERSTITIAL_ID=ca-app-pub-XXXXXXXXXXXXXXXX/YYYYYYYYYY
  VITE_ADMOB_REWARDED_ID=ca-app-pub-XXXXXXXXXXXXXXXX/ZZZZZZZZZZ
  ```
  And update `com.google.android.gms.ads.APPLICATION_ID` in `android/app/src/main/AndroidManifest.xml`.
- **No Disruptive Ads:**
  - Zero ads on app launch or Level 1 onboarding.
  - Interstitials are strictly limited to natural level-completion transitions with a minimum **180-second cooldown**.
  - Never placed unexpectedly over interactive buttons (prevents accidental-click violations).
- **Rewarded Ads:** Strictly opt-in, transparently labeled with exact rewards, and granted **only** after the SDK `Rewarded` callback fires.
- **GDPR / EEA / UK Consent:** Uses Google UMP (`AdMob.requestConsentInfo()`) before initializing personalized ads.

## 3. Google Play Billing (In-App Purchases)
- All digital goods (`remove_ads`, `unlimited_lives`, `hearts_5`, `hints_10`, `archivist_bundle`) must use **Google Play Billing Library** (never external payment links for digital in-game goods).
- Includes a visible **Restore Purchases** button in the Shop screen for non-consumable entitlements.
- Configure matching Product IDs in **Play Console → Monetize → Products → In-app products**.

## 4. Target Audience, Content Rating & Families Policy
- **Recommended Target Age:** **13+ (Teen / Everyone)** unless you explicitly opt into the Google Play Families Program.
  - *Note:* If you later target children under 13, you MUST enable `tagForChildDirectedTreatment: true` and use only Families-certified Ad SDKs.
- **IARC Rating:** Expected **Everyone / PEGI 3** (educational historical puzzle, no violence, no gambling, no loot boxes).

## 5. Android Technical Requirements
- **Target API Level:** Target **Android 15 (API 35)** or latest required Play target SDK in `android/variables.gradle`.
- **Release Format:** Upload signed **Android App Bundle (`.aab`)** with Play App Signing enabled.
- **64-bit Support:** Capacitor WebView apps satisfy 64-bit native requirements automatically.

## 6. Data Safety Form (Play Console)
- **Game Progress:** Stored locally on-device via Capacitor Preferences.
- **Advertising ID / Device Identifiers:** Disclose as collected by **Google AdMob SDK** (encrypted in transit, used for advertising & analytics).
- **Purchase History:** Disclose as handled by **Google Play Billing** (used for app functionality & entitlement restoration).
- **Privacy Policy URL:** Host `docs/PRIVACY_POLICY.md` on GitHub Pages or your website and link it in Play Console.
