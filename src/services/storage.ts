import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { LevelProgress, PlayerState } from '../types';

export const ECONOMY = {
  startCoins: 100,
  startHints: 4,
  /** first clear: base + perStar * stars + tier bonus */
  clearBase: 10,
  perStar: 5,
  tierBonus: { normal: 0, tough: 10, expert: 25 },
  /** replaying a finished level pays only for new stars */
  replayPerNewStar: 5,
  hintPrice: 60,
  peekPrice: 10,
  heartsPrice: 120,
  /** each further continue in the same level costs more */
  continuePrices: [50, 90, 150],
  dailyBase: 40,
  dailyPerStreakDay: 5,
  dailyStreakCap: 10,
  giftCoins: 30,
  giftsPerDay: 3,
} as const;

const STORAGE_KEY = 'shredded_history_player_v1';
export const LIFE_REGEN_MS = 20 * 60 * 1000; // 1 life every 20 minutes

export function localDayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function createDefaultState(): PlayerState {
  return {
    schema: 2,
    mat: 'classic',
    ownedMats: ['classic'],
    seenTools: [],
    claimedCollections: [],
    daily: { lastDone: '', streak: 0, best: 0 },
    gift: { date: localDayKey(), adsWatched: 0 },
    lossesInRow: 0,
    lives: 5,
    maxLives: 5,
    lastLifeRegenAt: Date.now(),
    hints: ECONOMY.startHints,
    coins: ECONOMY.startCoins,
    removeAds: false,
    unlimitedLives: false,
    soundEnabled: true,
    audioMode: 'music',
    playMode: 'grid',
    hapticsEnabled: true,
    theme: 'dark',
    consentAccepted: false,
    progress: {},
    lastPlayedLevelNumber: 1,
    lastChapterId: 1,
    savedSession: null,
    dailyMissions: {
      date: localDayKey(),
      lettersCompleted: 0,
      perfectLetters: 0,
      quickLetters: 0,
      claimed: { letters: false, perfect: false, quick: false },
    },
    completionsSinceAd: 0,
    unlockedCustomStudio: true,
    stats: {
      lettersRestored: 0,
      totalShredsPlaced: 0,
      perfectRestorations: 0,
    },
  };
}

/** Level a finished document sat on in version 1.0.x, so testers keep their place. */
const V1_SIGNATURE_LEVELS: Record<string, number> = {
  'davinci-1482': 1,
  'galileo-1610': 7,
  'franklin-1752': 10,
  'elizabeth-1588': 14,
  'douglass-1848': 18,
  'lincoln-1864': 22,
  'beethoven-1802': 28,
  'austen-1813': 34,
  'vangogh-1888': 41,
  'darwin-1859': 48,
  'tesla-1899': 55,
  'curie-1898': 60,
};

function migrateFromV1(state: PlayerState): PlayerState {
  const progress: PlayerState['progress'] = {};
  for (const [id, value] of Object.entries(state.progress)) {
    const m = /^doc-(\d+)-/.exec(id);
    const level = m ? Number(m[1]) : V1_SIGNATURE_LEVELS[id];
    if (level) progress[`L${level}`] = value;
  }
  // The papers moved to new levels, so an unfinished 1.0 board cannot be restored.
  return { ...state, schema: 2, progress, savedSession: null };
}

/** 'L12-photo-cat' -> 'L12' */
export function progressKey(letterId: string): string {
  return /^L\d+/.exec(letterId)?.[0] ?? letterId;
}

export function maxCompletedLevel(state: PlayerState): number {
  let max = 0;
  for (const [key, p] of Object.entries(state.progress)) {
    if (p.completed && /^L\d+$/.test(key)) max = Math.max(max, Number(key.slice(1)));
  }
  return max;
}

/** Calculates passive life regeneration based on wall clock elapsed time */
export function applyLifeRegen(state: PlayerState): PlayerState {
  if (state.unlimitedLives) {
    state.lives = state.maxLives;
    return state;
  }
  if (state.lives >= state.maxLives) {
    state.lastLifeRegenAt = Date.now();
    return state;
  }
  const now = Date.now();
  const elapsed = now - state.lastLifeRegenAt;
  if (elapsed >= LIFE_REGEN_MS) {
    const recovered = Math.floor(elapsed / LIFE_REGEN_MS);
    state.lives = Math.min(state.maxLives, state.lives + recovered);
    state.lastLifeRegenAt =
      state.lives >= state.maxLives
        ? now
        : state.lastLifeRegenAt + recovered * LIFE_REGEN_MS;
  }
  return state;
}

export function getNextLifeCountdown(state: PlayerState): string | null {
  if (state.unlimitedLives || state.lives >= state.maxLives) return null;
  const remaining = Math.max(0, LIFE_REGEN_MS - (Date.now() - state.lastLifeRegenAt));
  const mins = Math.floor(remaining / 60000);
  const secs = Math.floor((remaining % 60000) / 1000);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export async function loadPlayerState(): Promise<PlayerState> {
  try {
    let raw: string | null = null;
    if (Capacitor.isNativePlatform()) {
      const res = await Preferences.get({ key: STORAGE_KEY });
      raw = res.value;
    } else {
      raw = localStorage.getItem(STORAGE_KEY);
    }

    if (!raw) {
      return createDefaultState();
    }
    const parsed = JSON.parse(raw) as Partial<PlayerState>;
    const merged: PlayerState = {
      ...createDefaultState(),
      ...parsed,
      stats: {
        ...createDefaultState().stats,
        ...(parsed.stats ?? {}),
      },
      dailyMissions: {
        ...createDefaultState().dailyMissions,
        ...(parsed.dailyMissions ?? {}),
        claimed: {
          ...createDefaultState().dailyMissions.claimed,
          ...(parsed.dailyMissions?.claimed ?? {}),
        },
      },
      progress: parsed.progress ?? {},
    };
    return applyLifeRegen(parsed.schema ? merged : migrateFromV1(merged));
  } catch {
    return createDefaultState();
  }
}

export async function savePlayerState(state: PlayerState): Promise<void> {
  const serialized = JSON.stringify(state);
  try {
    if (Capacitor.isNativePlatform()) {
      await Preferences.set({ key: STORAGE_KEY, value: serialized });
    } else {
      localStorage.setItem(STORAGE_KEY, serialized);
    }
  } catch {
    // Ignore quota errors
  }
}

export function getLevelProgress(
  state: PlayerState,
  letterId: string
): LevelProgress {
  return (
    state.progress[progressKey(letterId)] ?? {
      completed: false,
      stars: 0,
      bestTimeSec: null,
      bestMistakes: null,
    }
  );
}

