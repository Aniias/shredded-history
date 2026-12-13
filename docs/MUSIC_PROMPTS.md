# Relaxing Focus & Stress-Relief Music Prompts — Shredded History

These prompts are crafted specifically for AI music generators (**Suno**, **Udio**, **Google Lyria / MusicFX**, **Stable Audio**) to produce calm, non-fatiguing, loop-friendly instrumental soundtracks designed for deep focus, mindfulness, and stress relief while reconstructing shredded letters and paper artifacts.

---

## 1. Main Desk & Calm Puzzle Theme (Recommended Core Loop)
**Best for:** Chapters 1–10, daily relaxation, stress relief, gentle paper-craft flow.

> **Prompt:**
> `Ultra-calming instrumental ambient lo-fi for deep focus and stress relief, soft close-mic felt piano playing slow warm major-seventh and pentatonic chords, subtle warm acoustic guitar harmonics, delicate distant rain on a wooden window, whisper-quiet analog tape warmth, 68 BPM, no drums, no vocals, no sudden loud peaks, seamless meditative loop, cozy sunlit library atmosphere, deeply soothing and restorative.`

**Style Tags (Suno/Udio):**
`felt piano, ambient focus, relaxing study, warm rain, minimalist classical, stress relief, 68 bpm, instrumental, no percussion, loopable`

---

## 2. Historical Archive & Museum Room Theme
**Best for:** Reading restored historical letters, Museum Archive gallery, evening Dark Mode play.

> **Prompt:**
> `Serene neoclassical chamber ambient for mindfulness and concentration, gentle muted upright piano interwoven with soft solo cello sustained harmonics and delicate nylon harp plucks, subtle wooden room resonance like a quiet candlelit archive library, slow breathing tempo 64 BPM, pure acoustic intimacy, warm low-mid frequencies, zero percussion, zero vocals, timeless nostalgic calm.`

**Style Tags:**
`neoclassical ambient, soft cello, harp, felt piano, quiet library, meditative, nostalgic, instrumental, slow 64 bpm`

---

## 3. Deep Flow Cross-Cut Mode (High-Piece Concentration Theme)
**Best for:** Chapters 11–20 (12 to 24 cross-cut confetti pieces) where players need sustained calm focus without anxiety.

> **Prompt:**
> `Minimalist ambient focus music for deep cognitive flow and anxiety relief, soft wooden marimba and warm Rhodes electric piano playing hypnotic gentle arpeggios, airy warm analog pad underneath, faint vinyl dust texture, steady peaceful 72 BPM pulse without harsh transients, spacious stereo mix that leaves room for subtle paper rustling ASMR sound effects, instrumental only, seamless background loop.`

**Style Tags:**
`minimalist ambient, warm rhodes, soft marimba, flow state, deep concentration, brainwave calm, instrumental, no vocals, 72 bpm`

---

## 4. Sunlit Café & Everyday Papers Theme (Light Mode / Receipts & Notes)
**Best for:** Light Mode daytime sessions, reconstructing bakery receipts, shopping lists, and study notes.

> **Prompt:**
> `Cozy sunlit acoustic instrumental for calm morning concentration, delicate fingerpicked nylon guitar and soft muted Rhodes keys, airy warm breeze texture, gentle uplifting major-ninth chord progressions, relaxed 74 BPM, peaceful bookstore cafe mood without crowd chatter, no drums, no vocals, crisp clean warmth for stress-free puzzle solving.`

**Style Tags:**
`acoustic fingerstyle, sunlit lo-fi, warm rhodes, calm morning, stress relief, bookstore vibe, instrumental, no vocals`

---

## 5. Audio Production Tips for Mobile Puzzle Games (Google Play Best Practice)
- **Keep Peak Volume Gentle (`-16 LUFS`):** Background music should sit softly behind paper rustling, shredder sounds, and musical snap chimes.
- **Avoid Sharp High Frequencies (`> 6 kHz`):** Soft felt pianos, warm pads, and low-pass filtered rain prevent ear fatigue during 30–60 minute relaxing sessions.
- **Seamless OGG / MP3 Looping:** Export loops at `96–128 kbps` stereo `.ogg` or `.mp3` inside `public/audio/` to keep your Android `.aab` size lightweight.
- **Built-In Fallback:** `src/engine/soundEngine.ts` already includes a zero-file-size **Web Audio Ambient Focus Synth** (soft felt-piano chords + gentle low-passed rain) that players can toggle immediately with the `🎵` button in the top bar!
