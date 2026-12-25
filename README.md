# Shredded History — Lost Letters Puzzle

A paper puzzle for Android. Letters, photographs, maps, posters and receipts go through a shredder; you put them back together and read the story behind each one.

Built with **TypeScript + Canvas + Vite + Capacitor Android**, AdMob and Google Play Billing.

## What is in it
- **400 levels, 134 different papers.** No paper comes back before level 107, and then with a harder cut.
- **65 full-page picture documents** in `public/images/docs`: 27 real letters and telegrams, 11 photographs, 10 maps and star charts, 7 posters, 6 plans, 3 pieces of music and a chess game. The rest are drawn in code by `src/engine/letterRenderer.ts`.
- **Tools taught one at a time:** grid cuts, upside-down pieces, strays from another paper, fire and water damage, no preview, lost pieces.
- **Museum:** 12 rooms to fill, each with a reward.
- **Daily letter** with a streak, daily missions, seven desk mats, and a studio for writing your own.

## Economy (all numbers live in `ECONOMY`, `src/services/storage.ts`)
- First clear pays 10 + 5 per star, +10 for a tough paper, +25 for an expert one. Replays pay only for new stars.
- A heart is lost only when a level is restarted after running out of tries. Winning never costs one.
- Hint 60, all hearts 120, peek 10, continue 50 / 90 / 150, mats 300 to 1500.
- Interstitials: never before level 8 is done, at most one per three papers and one per 150 seconds, never within 90 seconds of a rewarded ad.
- Rewarded ads: +2 tries, +1 heart, +1 hint, double coins, 3 coin gifts a day.

## Changing content
- Stories, sources and museum rooms: `src/data/newDocs.ts`
- Level order and difficulty: `src/data/letters.ts`
- Artwork: `cd tools/art && npm i && node build.mjs /tmp/art && python3 shoot.py /tmp/art ../../public/images/docs`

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
