import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { LevelProgress, PlayerState } from '../types';

const STORAGE_KEY = 'shredded_history_player_v1';
export const LIFE_REGEN_MS = 20 * 60 * 1000; // 1 life every 20 minutes

function localDayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function createDefaultState(): PlayerState {
  return {
    lives: 5,
    maxLives: 5,
    lastLifeRegenAt: Date.now(),
    hints: 3,
    coins: 150,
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
    return applyLifeRegen(merged);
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
    state.progress[letterId] ?? {
      completed: false,
      stars: 0,
      bestTimeSec: null,
      bestMistakes: null,
    }
  );
}

