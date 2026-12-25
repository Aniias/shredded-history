# Google Play Console Launch Kit — Shredded History

Everything below is ready to copy & paste straight into **Google Play Console**.

---

## 1. Store Listing Copy

- **App Name (max 30 chars):**
  `Shredded History: Paper Puzzle`
- **Short Description (max 80 chars):**
  `Put shredded letters, photos and maps back together. Read what they hid.`
- **Category:** `Games → Puzzle`
- **Tags:** `Puzzle`, `Casual`, `Offline`, `Single player`, `Relaxing`
- **Privacy Policy URL (Live via GitHub Pages):**
  `https://aniias.github.io/shredded-history/privacy-policy.html`

### Full Description (Copy-Paste)
```text
Every paper here went through the shredder. Put it back together and find out what it says.

Lincoln answers an eleven-year-old who wants him to grow a beard. The Wright brothers wire home for Christmas. A man in ancient Ur is furious about a delivery of bad copper. Drag the strips into place, watch the cuts close, and read the true story behind each one.

WHAT YOU WILL RESTORE
• 27 real letters, telegrams and diary pages
• Historic photographs, from a running cat in 1887 to the lights of Europe at night
• Old maps, star charts, travel posters, machine plans and sheet music
• Everyday papers too: receipts, shopping lists, lecture notes, newspapers and airmail

400 LEVELS THAT KEEP CHANGING
• Strips, grids, upside-down pieces, and strays from another paper
• Burned, soaked and faded sheets
• Papers you never saw whole, and pieces that never came back
• Calm levels between the tough ones, so you can breathe

COME BACK TOMORROW
• A new daily letter, free of hearts, with a streak to keep
• Twelve museum rooms to fill
• Desk mats to collect
• A studio where you write a note, shred it, and hand the phone to a friend

FAIR BY DESIGN
• Winning never costs a heart
• No ads in the middle of a puzzle
• Plays offline
• Your progress stays on your phone
```

---

## 2. Google Play Billing SKUs (Monetize → Products → In-app products)

Create these exact Product IDs in Play Console. The game hides any item Google Play does not know, so the last three stay invisible until you add them:

| Product ID (SKU) | Type | Suggested Price | Title |
| :--- | :--- | :---: | :--- |
| `com.shreddedhistory.archivist_bundle` | One-time (Non-consumable) | `$5.99` | Grand Archivist Bundle |
| `com.shreddedhistory.remove_ads` | One-time (Non-consumable) | `$2.99` | Remove Ads |
| `com.shreddedhistory.unlimited_lives` | One-time (Non-consumable) | `$4.99` | Infinite Hearts |
| `com.shreddedhistory.hints_10` | Consumable | `$1.99` | 10 Hints |
| `com.shreddedhistory.hearts_5` | Consumable | `$0.99` | Refill Hearts |
| `com.shreddedhistory.starter_pack` | One-time (Non-consumable) | `$1.99` | Starter Pack (400 coins + 6 hints) |
| `com.shreddedhistory.coins_600` | Consumable | `$0.99` | 600 Coins |
| `com.shreddedhistory.coins_2000` | Consumable | `$2.49` | 2,000 Coins |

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


---

## What's new in 1.1.0 (release notes)
```text
65 new papers: real letters and telegrams, historic photographs, maps, star charts, posters, plans and music.
New: daily letter, museum rooms, stray pieces, desk mats.
Winning a level no longer costs a heart.
New look, smoother dragging, smaller download. Your level is kept.
```
