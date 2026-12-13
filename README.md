# Shredded History — Lost Letters Puzzle

A tactile mobile-first Android puzzle game where world-famous **Public Domain historical letters** are procedurally created on antique parchment, fed live through a mechanical paper shredder, and reconstructed piece by piece.

Built with **TypeScript + HTML5 Canvas + Vite + Capacitor Android**, designed from day one for **Google Play Store compliance** and ethical **AdMob + Google Play Billing** monetization.

## Core Gameplay Loop
1. **Create the Realistic Document:** Each of the **400 progressive levels** renders a tailored high-resolution (`720×960`) document on its authentic paper material:
   - **Historical Letters:** Renaissance parchment, Victorian laid paper, Imperial decrees, Scientist field notebooks & Archival telegrams (verified Public Domain!)
   - **Store Receipts:** Thermal paper with zigzag tear-off edges, itemized prices & vector barcodes
   - **Shopping Lists:** Yellow spiral-bound notepad paper with checkboxes, scotch tape & dog-eared curl
   - **Study & Lecture Notes:** 3-hole-punched college-ruled binder sheets with neon highlighter & boxed formulas
   - **Vintage Newspapers:** Fibrous multi-column newsprint with mastheads & halftone engraving plates
   - **Modern Airmail Letters:** Crisp cotton stationery with red-and-navy airmail borders & postage stamps
2. **Feed Through the Shredder:** Watch the intact document slide through the Model MK-IV shredder with procedural Web Audio Foley sound effects and realistic jagged paper-fiber cuts.
3. **Reconstruct Piece by Piece (400 Progressive Levels / 20 Chapters):** Scales smoothly from **4 vertical strips** → **fine 10-strip ribbons** → **180° rotated strips** → **cross-cut confetti grids up to 6×4 (24 pieces)**.
4. **Dark & Light Themes + Focus Audio:** Switch instantly between *Midnight Desk (Dark)* and *Sunlit Studio (Light)* themes, and toggle the built-in calming felt-piano & rain ambient synth.

## Documentation
- [Game Design Document](docs/GAME_DESIGN_DOCUMENT.md)
- [Google Play Store Compliance Checklist](docs/GOOGLE_PLAY_COMPLIANCE.md)
- [Relaxing Focus & Stress-Relief Music Prompts](docs/MUSIC_PROMPTS.md)
- [Everyday Ambience & Background People Sound Prompts](docs/AMBIENCE_PROMPTS.md)
- [Privacy Policy Template](docs/PRIVACY_POLICY.md)
- [GitHub Actions Android APK Build Template](docs/android-build.workflow.yml)

## Monetization & Economy (Google Play Compliant)
- **Opt-In Rewarded Ads (AdMob):** Watch a short video for a **Second Chance (+2 tries keeping board progress)**, **+1 Free Heart**, or **+1 Archivist Hint**.
- **Policy-Safe Interstitial Ads:** Never shown mid-puzzle or during tutorial Level 1; enforces a strict 180-second cooldown at natural transitions only.
- **Google Play Billing (IAP):** Remove Ads, Infinite Hearts Pass, Grand Archivist Bundle, Hint Packs, and Heart Refills + mandatory **Restore Purchases** & **UMP Privacy Consent**.

## Quick Start (Web & Android)
```bash
# Install dependencies
npm install

# Run live mobile preview in browser
npm run dev

# Build production web bundle
npm run build

# Sync to Android Capacitor project
npm run android:sync

# Open in Android Studio to generate signed AAB for Google Play
npm run android:open
```
