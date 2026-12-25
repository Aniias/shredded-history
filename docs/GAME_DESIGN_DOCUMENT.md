> Version 1.1 changed the curve, the economy and the content. The README has the current numbers; this file is the original design.

# Game Design Document (GDD) — Shredded History

## 1. High Concept
**Shredded History** transforms the tactile curiosity of reassembling shredded paper into a serene yet gripping mobile puzzle game. Players first admire a freshly crafted antique historical letter, watch it get fed through a mechanical paper shredder, and then reconstruct it strip by strip to unlock its real historical story.

## 2. Core Gameplay Loop
1. **Inspect (2–4s):** Player previews the intact letter (border motifs, wax seal position, header ornament, calligraphic signature).
2. **Shred (~1.5s):** Mechanical shredder slices the rendered letter canvas into serrated strips or cross-cut pieces.
3. **Reconstruct (30–120s):** Player drags or taps strips onto the lightbox grid.
   - Visual landmarks (borders, wax seal, ink lines, typography alignment) reward sharp observation rather than random guessing.
   - Combo chimes escalate musically on consecutive right placements.
4. **Reward & Archive:** Restoring the letter unlocks 1–3 Stars, Gold Coins, and an Archival Story card saved permanently in the Museum Archive.

## 3. Difficulty Curve (4 Chapters, 12 Levels)
| Chapter | Mechanics Introduced | Piece Count | Design Goal |
| :--- | :--- | :---: | :--- |
| **1. Sparks of Discovery** | Vertical Strip-Cut | 4 → 5 | Zero-friction onboarding & instant mastery feeling |
| **2. Voices of Courage** | Fine Strip-Cut | 6 | Sharper text-line & border continuity reading |
| **3. Hearts & Masterpieces** | 180° Rotated Strips | 6 → 7 | Spatial orientation challenge (tap `↻` to flip upside-down strips) |
| **4. Secrets of Science** | Cross-Cut Confetti Grid | 3×2 → 4×2 → 4×3 | True jigsaw-shredder mastery with both vertical & horizontal cuts |

## 4. Fair Failure, Lives & Monetization Balance
- **Per-Level Integrity (3 Tries):** Wrong slot placement shakes and consumes 1 try (upside-down piece in the right slot warns without punishing!).
- **High-Value Second Chance:** Running out of tries triggers the highest-converting ethical Rewarded Ad moment—watching a short ad grants **+2 extra tries while keeping all strips already placed**.
- **Global Hearts (5 Max):** Consumed only if the player chooses to restart after failing a level. Regenerates passively (1 Heart / 20 minutes), or refillable via Rewarded Ad, Gold Coins, or IAP.
- **Dual-Currency Fairness:** Every gameplay helper (Second Chance, Hint, Peek, Heart Refill) can be earned through skill (Gold Coins) or Rewarded Ads—never pay-to-win.

## 5. Retention & Replayability Hooks
- **3-Star Mastery:** Perfect 0-mistake restorations award 3 Stars & bonus coins.
- **Museum Archive:** Collectible visual gallery of restored historical documents.
- **Custom Letter Studio:** User-generated puzzle mode—write your own letter, pick paper & cut style, shred it, and challenge yourself or friends on the same device.
- **Future Live-Ops Expansion:** Weekly Daily Shred Challenge, Seasonal Historical Packs (Silk Road Manuscripts, Space Race Dispatches, Ancient Decrees), and "Mixed Bin" expert mode (2 shredded letters mixed together!).
