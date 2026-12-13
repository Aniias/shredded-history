# Google Play Console Launch Kit — Shredded History

Everything below is ready to copy & paste straight into **Google Play Console**.

---

## 1. Store Listing Copy

- **App Name (max 30 chars):**
  `Shredded History: Paper Puzzle`
- **Short Description (max 80 chars):**
  `Reconstruct 400 shredded letters, receipts, notes & newspapers piece by piece.`
- **Category:** `Games → Puzzle`
- **Tags:** `Puzzle`, `Casual`, `Offline`, `Single player`, `Relaxing`
- **Privacy Policy URL (Live via GitHub Pages):**
  `https://aniias.github.io/shredded-history/privacy-policy.html`

### Full Description (Copy-Paste)
```text
Step up to the archivist’s desk, take a slow breath, and piece the past back together.

In Shredded History, iconic historical letters and everyday paper artifacts are crafted on authentic textured paper, fed right through a mechanical shredder, and scattered across your restoration desk. Match torn paper fibers, ink lines, wax seals, barcodes, and margins to restore every document strip by strip!

400 HANDCRAFTED PROGRESSIVE LEVELS
• 20 themed chapters scaling smoothly from calming 4-strip warm-ups to 24-piece cross-cut master grids
• Authentic paper materials matched to every document:
  - Famous Public Domain Historical Letters (Da Vinci, Galileo, Lincoln, Beethoven, Austen, Van Gogh, Darwin, Tesla, Marie Curie & more)
  - Thermal Store Receipts with serrated edges & barcodes
  - Handwritten Spiral-Notepad Shopping Lists
  - 3-Hole-Punched College Study Notes with highlighter & formulas
  - Classic Two-Column Vintage Newspapers
  - Modern Cotton Airmail Letters

4-TIER FORENSIC CHALLENGE PROGRESSION
• Chapters 1–4: Learn tactile alignment as piece counts grow
• Chapters 5–8: Slot number guides vanish — align purely by eye
• Chapters 9–15: Burned edges, water stains, grime smudges & faded unreadable ink
• Chapters 11–20: Blind Start mode (documents arrive already shredded!) and permanently missing pieces you must deduce around

DESIGNED FOR CALM FOCUS & STRESS RELIEF
• Choose your exact soundscape anytime: real-world Environmental Ambience (café, rainy window, mall, breeze) that changes per document, Calming Focus Music, or pure Silence
• Instant Dark Mode (Midnight Desk) & Light Mode (Sunlit Studio)
• Automatic Mid-Level Save — close the app anytime and resume your exact desk
• Built-in Paper Studio — write, style, shred, and reconstruct your own documents
• Plays 100% offline!
```

---

## 2. Google Play Billing SKUs (Monetize → Products → In-app products)

Create these exact 5 Product IDs in Play Console to activate real-money Android IAP:

| Product ID (SKU) | Type | Suggested Price | Title |
| :--- | :--- | :---: | :--- |
| `com.shreddedhistory.archivist_bundle` | One-time (Non-consumable) | `$5.99` | Grand Archivist Bundle |
| `com.shreddedhistory.remove_ads` | One-time (Non-consumable) | `$2.99` | Remove Interstitial Ads |
| `com.shreddedhistory.unlimited_lives` | One-time (Non-consumable) | `$4.99` | Infinite Hearts Pass |
| `com.shreddedhistory.hints_10` | Consumable | `$1.99` | 10 Archivist Hints |
| `com.shreddedhistory.hearts_5` | Consumable | `$0.99` | Full Hearts Refill |

---

## 3. Data Safety Form Exact Answers (App Content → Data safety)

- **Does your app collect or share any of the required user data types?** → **Yes** *(via Google AdMob & Google Play Billing SDKs)*
- **Is all of the user data collected by your app encrypted in transit?** → **Yes** *(HTTPS / `usesCleartextTraffic="false"`)*
- **Do you provide a way for users to request that their data is deleted?** → **No account created** (local data cleared via Android settings; select "App does not allow users to create an account")
- **Data types to declare:**
  - **Device or other IDs** → Collected (AdMob Advertising ID) → Purpose: *Advertising or marketing*, *Analytics*
  - **App activity → App interactions** → Collected (AdMob ad impressions/clicks) → Purpose: *Advertising or marketing*, *Analytics*
  - **Financial info → Purchase history** → Collected (Google Play Billing) → Purpose: *App functionality*
- **Personal info / Location / Photos / Contacts / Audio:** **None collected.**

---

## 4. IARC Content Rating & Target Audience

- **Target Age Group:** `13–15`, `16–17`, `18 and over` *(do NOT check under-13 unless switching AdMob to Families-certified child-directed mode)*
- **Contains Ads?** → **Yes**
- **IARC Answers:** No violence, no profanity, no gambling/simulated gambling, no user-to-user chat, no unfiltered web browsing → Expected Rating: **Everyone / PEGI 3**.

---

## 5. Final 3 Steps Before Production Release

1. **AdMob Production IDs:** Create your app in [AdMob](https://admob.google.com), create 1 Interstitial unit + 1 Rewarded unit, put them in `.env.production` (copied from `.env.example`), and replace the test App ID in `android/app/src/main/AndroidManifest.xml`.
2. **Verify Music Commercial License:** Confirm your 5 `Treblo` MP3 files in `public/audio/music/` include commercial mobile-game distribution rights (or replace with CC0/royalty-free tracks).
3. **Build Signed `.aab` & Run 14-Day Closed Test:**
   ```bash
   npm run build
   npx cap sync android
   npx cap open android
   ```
   In Android Studio: **Build → Generate Signed Bundle / APK → Android App Bundle (`.aab`)**, upload to Play Console **Closed Testing** track (12+ testers for 14 days for personal developer accounts), then promote to **Production**!
