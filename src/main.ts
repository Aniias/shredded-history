import './styles.css';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import {
  CATEGORY_LABELS,
  CHAPTERS,
  HISTORICAL_LETTERS,
} from './data/letters';
import {
  renderLetterToCanvas,
  shredLetterCanvas,
} from './engine/letterRenderer';
import { soundEngine } from './engine/soundEngine';
import {
  monetizationService,
  SHOP_PRODUCTS,
} from './services/monetization';
import {
  applyLifeRegen,
  getLevelProgress,
  getNextLifeCountdown,
  loadPlayerState,
  savePlayerState,
} from './services/storage';
import {
  BackgroundAudioMode,
  DamageEffect,
  DocumentCategory,
  HistoricalLetter,
  PaperStyle,
  PlayBoardMode,
  PlayerState,
  RewardType,
  SavedGameSession,
  ScreenId,
  ShopProduct,
  ShredPiece,
} from './types';

type PlayPhase = 'inspect' | 'shredding' | 'reconstruct';

interface ActiveGame {
  letter: HistoricalLetter;
  intactDataUrl: string;
  shredSeed: string;
  pieces: ShredPiece[];
  phase: PlayPhase;
  selectedPieceId: string | null;
  mistakes: number;
  maxMistakes: number;
  combo: number;
  startedAt: number;
  accumulatedSec: number;
  freePeeksLeft: number;
  isPeeking: boolean;
  lastSnappedSlot: number | null;
  wrongSlot: number | null;
  lastMistakeLayout: string | null;
  victoryFlash: boolean;
  victoryFinalized: boolean;
  secondChanceUsed: boolean;
}

class ShreddedHistoryApp {
  private root: HTMLElement;
  private state!: PlayerState;
  private screen: ScreenId = 'home';
  private activeGame: ActiveGame | null = null;
  private letterPreviewCache = new Map<string, string>();
  private toastMessage: string | null = null;
  private toastTimer: number | null = null;
  private modalHtml: string | null = null;
  private modalHandlers: Record<string, () => void> = {};
  private showSplash = true;
  private boardZoomed = false;
  private showAllPiecesGrid = false;
  private loupePieceId: string | null = null;
  private loupeZoom = 1.6;
  private lastBackPressAt = 0;
  private topFreeformZ = 30;

  private icon(name: string, size: 'xs' | 'sm' | 'md' | 'lg' | 'xl' = 'sm'): string {
    return `<img class="g-icon g-icon-${size}" src="./images/icons/${name}.png" alt="" draggable="false" />`;
  }

  private categoryIconName(cat: DocumentCategory | 'all'): string {
    switch (cat) {
      case 'historical':
        return 'doc-historical';
      case 'receipt':
        return 'doc-receipt';
      case 'shopping-list':
        return 'doc-shopping';
      case 'study-notes':
        return 'doc-study';
      case 'newspaper':
        return 'doc-newspaper';
      case 'modern-letter':
        return 'doc-modern';
      default:
        return 'nav-levels';
    }
  }

  // 400-level browser filters
  private selectedChapterId = 1;
  private selectedCategory: DocumentCategory | 'all' = 'all';

  // Custom Studio form state
  private studioForm = {
    title: 'A Secret Note to the Future',
    author: 'The Archivist',
    body: 'Whoever restores these shredded lines holds a message sealed across time. Guard curiosity closely, for every great discovery begins as a fragment waiting to be made whole.',
    paperStyle: 'parchment' as PaperStyle,
    cutPreset: 'strip-5' as
      | 'strip-4'
      | 'strip-5'
      | 'strip-6'
      | 'rotated-6'
      | 'cross-3x2'
      | 'cross-4x3',
    challengePreset: 'standard' as
      | 'standard'
      | 'no-guides'
      | 'burned-water'
      | 'dirty-faded'
      | 'master-missing',
  };

  // Drag state
  private dragState: {
    pieceId: string;
    ghostEl: HTMLElement | null;
    startX: number;
    startY: number;
    moved: boolean;
    hoveredSlot: number | null;
  } | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
  }

  public async init(): Promise<void> {
    this.state = await loadPlayerState();
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    if (this.state.dailyMissions.date !== today) {
      this.state.dailyMissions = {
        date: today,
        lettersCompleted: 0,
        perfectLetters: 0,
        quickLetters: 0,
        claimed: { letters: false, perfect: false, quick: false },
      };
      await savePlayerState(this.state);
    }
    this.selectedChapterId = this.state.lastChapterId || 1;
    soundEngine.soundEnabled = this.state.soundEnabled;
    soundEngine.hapticsEnabled = this.state.hapticsEnabled;
    this.applyThemeToDocument();

    if (document.fonts && document.fonts.ready) {
      await Promise.race([
        document.fonts.ready,
        new Promise((resolve) => setTimeout(resolve, 900)),
      ]);
    }

    await monetizationService.initialize();

    // Flush active level progress whenever app goes to background or tab closes
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.activeGame) {
        this.persistActiveSession();
      }
    });
    window.addEventListener('beforeunload', () => {
      if (this.activeGame) {
        this.persistActiveSession();
      }
    });

    if (Capacitor.isNativePlatform()) {
      App.addListener('appStateChange', ({ isActive }) => {
        if (!isActive && this.activeGame) {
          this.persistActiveSession();
        }
      }).catch(() => {});
      App.addListener('backButton', () => {
        if (this.loupePieceId) {
          this.loupePieceId = null;
          this.render();
        } else if (this.showAllPiecesGrid) {
          this.showAllPiecesGrid = false;
          this.render();
        } else if (this.modalHtml) {
          this.closeModal();
        } else if (this.screen !== 'home') {
          this.navigate('home');
        } else {
          // Double-press Back on Main Menu to exit cleanly
          const now = Date.now();
          if (now - this.lastBackPressAt < 2000) {
            savePlayerState(this.state);
            App.exitApp().catch(() => {});
          } else {
            this.lastBackPressAt = now;
            this.showToast('Press back again to exit', 2000);
          }
        }
      }).catch(() => {});
    }

    window.setInterval(() => {
      const prev = this.state.lives;
      applyLifeRegen(this.state);
      if (this.state.lives !== prev) {
        savePlayerState(this.state);
        this.render();
      }
    }, 15000);

    this.getOrRenderLetterUrl(HISTORICAL_LETTERS[0]);

    this.render();
    window.setTimeout(() => this.dismissSplash(), 2000);
  }

  private dismissSplash(): void {
    if (!this.showSplash) return;
    this.showSplash = false;
    this.screen = 'home';
    soundEngine.playClick();

    if (this.state.audioMode !== 'off') {
      soundEngine.setBackgroundAudioMode(
        this.state.audioMode,
        this.activeGame?.letter.category ?? 'historical'
      );
    }
    if (!this.state.consentAccepted) {
      this.showConsentModal();
    } else {
      this.render();
    }
  }

  /** Saves a lightweight deterministic snapshot of the active puzzle board */
  private persistActiveSession(): void {
    const game = this.activeGame;
    if (!game) return;
    const surviving = game.pieces.filter((p) => !p.isMissing);
    if (surviving.every((p) => p.placed)) {
      this.state.savedSession = null;
      savePlayerState(this.state);
      return;
    }

    const rotations: Record<string, 0 | 180> = {};
    for (const p of game.pieces) {
      if (!p.placed && !p.isMissing) {
        rotations[p.id] = p.rotation;
      }
    }

    const elapsedSec =
      game.accumulatedSec +
      (game.phase === 'reconstruct'
        ? Math.max(0, Math.round((Date.now() - game.startedAt) / 1000))
        : 0);

    const snapshot: SavedGameSession = {
      letterId: game.letter.id,
      levelNumber: game.letter.levelNumber,
      customLetter: game.letter.isCustom ? game.letter : undefined,
      shredSeed: game.shredSeed,
      phase: game.phase === 'shredding' ? 'reconstruct' : game.phase,
      placedSlotIndices: game.pieces
        .filter((p) => p.placed)
        .map((p) => p.slotIndex),
      wrongPlacementPieceIds: game.pieces
        .filter((p) => p.wrongPlacement)
        .map((p) => p.id),
      rotations,
      mistakes: game.mistakes,
      maxMistakes: game.maxMistakes,
      combo: game.combo,
      elapsedSec,
      freePeeksLeft: game.freePeeksLeft,
      secondChanceUsed: game.secondChanceUsed,
      lastMistakeLayout: game.lastMistakeLayout,
      savedAt: Date.now(),
    };

    this.state.savedSession = snapshot;
    if (!game.letter.isCustom) {
      this.state.lastPlayedLevelNumber = game.letter.levelNumber;
      this.state.lastChapterId = game.letter.chapter;
    }
    savePlayerState(this.state);
  }

  /** Restores an interrupted mid-level puzzle exactly as the player left it */
  private resumeSavedSession(playClickSfx = true): boolean {
    const session = this.state.savedSession;
    if (!session) return false;

    const letter =
      session.customLetter ??
      HISTORICAL_LETTERS.find((l) => l.id === session.letterId);
    if (!letter) {
      this.state.savedSession = null;
      savePlayerState(this.state);
      return false;
    }

    if (playClickSfx) soundEngine.playClick();

    const canvas = renderLetterToCanvas(letter);
    const intactDataUrl = canvas.toDataURL('image/png');
    if (!letter.isCustom) {
      this.letterPreviewCache.set(letter.id, intactDataUrl);
    }

    const pieces = shredLetterCanvas(
      canvas,
      letter.shredConfig,
      session.shredSeed
    );

    const placedSet = new Set(session.placedSlotIndices);
    const wrongPlacementSet = new Set(session.wrongPlacementPieceIds ?? []);
    for (const p of pieces) {
      if (wrongPlacementSet.has(p.id)) p.wrongPlacement = true;
      if (placedSet.has(p.slotIndex) && !p.isMissing) {
        p.placed = true;
        p.rotation = 0;
      } else if (session.rotations[p.id] !== undefined) {
        p.rotation = session.rotations[p.id];
      }
    }

    const firstUnplaced = pieces.find((p) => !p.placed && !p.isMissing);
    const phase: PlayPhase = letter.shredConfig.skipIntactPreview
      ? 'reconstruct'
      : session.phase;

    this.activeGame = {
      letter,
      intactDataUrl,
      shredSeed: session.shredSeed,
      pieces,
      phase,
      selectedPieceId: phase === 'reconstruct' ? firstUnplaced?.id ?? null : null,
      mistakes: session.mistakes,
      maxMistakes: session.maxMistakes,
      combo: session.combo,
      startedAt: Date.now(),
      accumulatedSec: session.elapsedSec,
      freePeeksLeft: session.freePeeksLeft,
      isPeeking: false,
      lastSnappedSlot: null,
      wrongSlot: null,
      lastMistakeLayout: session.lastMistakeLayout ?? null,
      victoryFlash: false,
      victoryFinalized: false,
      secondChanceUsed: session.secondChanceUsed,
    };

    if (!letter.isCustom) {
      this.selectedChapterId = letter.chapter;
    }
    soundEngine.setAmbienceScene(letter.category);
    this.screen = 'play';
    const restoredCount = session.placedSlotIndices.length;
    this.showToast(
      restoredCount > 0
        ? `Resumed Lv.${letter.levelNumber} (${restoredCount} pieces saved ✓)`
        : `Resumed Lv.${letter.levelNumber} ✓`,
      2200
    );
    this.render();
    return true;
  }

  private applyThemeToDocument(): void {
    document.body.dataset.theme = this.state.theme;
    if (Capacitor.isNativePlatform()) {
      StatusBar.setStyle({
        style: this.state.theme === 'light' ? Style.Light : Style.Dark,
      }).catch(() => {});
      StatusBar.setBackgroundColor({
        color: this.state.theme === 'light' ? '#f8f3ea' : '#120e0b',
      }).catch(() => {});
    }
  }

  private toggleTheme(): void {
    this.state.theme = this.state.theme === 'dark' ? 'light' : 'dark';
    this.applyThemeToDocument();
    savePlayerState(this.state);
    soundEngine.playClick();
    this.showToast(
      this.state.theme === 'light'
        ? 'Light Theme: Sunlit Studio'
        : 'Dark Theme: Midnight Desk',
      1500
    );
    this.render();
  }

  private setAudioMode(mode: BackgroundAudioMode): void {
    const activeScene = this.activeGame?.letter.category ?? 'historical';
    this.state.audioMode = mode;
    soundEngine.setBackgroundAudioMode(mode, activeScene);
    savePlayerState(this.state);

    const sceneNames: Record<DocumentCategory, string> = {
      historical: 'Quiet Antique Library',
      receipt: 'Cozy Café & Bakery',
      'shopping-list': 'Morning Kitchen & Market',
      'study-notes': 'Rainy Study Hall',
      newspaper: 'Rainy Morning Newsroom',
      'modern-letter': 'Afternoon Courtyard Breeze',
    };

    if (mode === 'ambience') {
      this.showToast(`🌿 Ambience: ${sceneNames[activeScene]}`, 2000);
    } else if (mode === 'music') {
      this.showToast('🎵 Calming Focus Music On', 1700);
    } else {
      this.showToast('🔇 Background Audio: Off', 1500);
    }
    this.render();
  }

  private cycleAudioMode(): void {
    const order: BackgroundAudioMode[] = ['ambience', 'music', 'off'];
    const idx = order.indexOf(this.state.audioMode);
    const next = order[(idx + 1) % order.length];
    this.setAudioMode(next);
  }

  private getOrRenderLetterUrl(letter: HistoricalLetter): string {
    const cached = this.letterPreviewCache.get(letter.id);
    if (cached && !letter.isCustom) return cached;
    const canvas = renderLetterToCanvas(letter);
    const url = canvas.toDataURL('image/png');
    if (!letter.isCustom) {
      // Keep cache bounded for memory efficiency across 400 documents
      if (this.letterPreviewCache.size > 32) {
        const firstKey = this.letterPreviewCache.keys().next().value;
        if (firstKey) this.letterPreviewCache.delete(firstKey);
      }
      this.letterPreviewCache.set(letter.id, url);
    }
    return url;
  }

  private showToast(msg: string, duration = 2200): void {
    this.toastMessage = msg;
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.render();
    this.toastTimer = window.setTimeout(() => {
      this.toastMessage = null;
      this.render();
    }, duration);
  }

  private navigate(screen: ScreenId): void {
    soundEngine.playClick();
    if (this.screen === 'play' && screen !== 'play' && this.activeGame) {
      this.persistActiveSession();
    }
    this.screen = screen;
    if (screen !== 'play') {
      this.activeGame = null;
      this.boardZoomed = false;
      this.showAllPiecesGrid = false;
      this.loupePieceId = null;
    }
    this.render();
  }

  /**
   * In local DEV preview (`npm run dev`), all levels are unlocked for instant QA testing.
   * In production Google Play builds (`npm run build`), Levels 1–6 start unlocked to showcase
   * all 6 paper types and Levels 7–400 unlock progressively.
   */
  private isLevelUnlocked(levelNumber: number): boolean {
    if (import.meta.env.DEV) return true;
    if (levelNumber <= 6) return true;
    const prevLetter = HISTORICAL_LETTERS[levelNumber - 2];
    if (!prevLetter) return true;
    return getLevelProgress(this.state, prevLetter.id).completed;
  }

  private getNextCampaignLetter(): HistoricalLetter {
    for (const letter of HISTORICAL_LETTERS) {
      if (!getLevelProgress(this.state, letter.id).completed) {
        return letter;
      }
    }
    return HISTORICAL_LETTERS[0];
  }

  private getTotalStars(): number {
    return Object.values(this.state.progress).reduce(
      (sum, p) => sum + (p.stars || 0),
      0
    );
  }

  private describeCut(letter: HistoricalLetter): string {
    const {
      cols,
      rows,
      allowRotation,
      hideSlotNumbers,
      skipIntactPreview,
      damages,
      missingCount,
    } = letter.shredConfig;
    const total = cols * rows;
    const base =
      rows > 1
        ? `${cols}×${rows} (${total} pcs)${allowRotation ? ' ↻' : ''}`
        : `${cols} strips${allowRotation ? ' ↻' : ''}`;
    const flags: string[] = [];
    if (skipIntactPreview) flags.push('🕵️ Blind');
    else if (hideSlotNumbers) flags.push('No #');
    if (damages && damages.length > 0) {
      const icons: Record<DamageEffect, string> = {
        burned: '🔥',
        water: '💧',
        dirty: '🟤',
        faded: '🌫️',
      };
      flags.push(damages.map((d) => icons[d]).join(''));
    }
    if (missingCount && missingCount > 0) flags.push(`❓-${missingCount}`);
    return flags.length ? `${base} • ${flags.join(' ')}` : base;
  }

  private renderForensicPills(letter: HistoricalLetter): string {
    const { hideSlotNumbers, skipIntactPreview, damages, missingCount } =
      letter.shredConfig;
    const pills: string[] = [];
    if (skipIntactPreview) pills.push(`${this.icon('dmg-blind', 'xs')} Blind Start`);
    if (hideSlotNumbers) pills.push('No Slot #');
    if (damages?.includes('burned')) pills.push(`${this.icon('dmg-burned', 'xs')} Burned`);
    if (damages?.includes('water')) pills.push(`${this.icon('dmg-water', 'xs')} Water`);
    if (damages?.includes('dirty')) pills.push('Dirty');
    if (damages?.includes('faded')) pills.push('Faded Ink');
    if (missingCount && missingCount > 0) {
      pills.push(`-${missingCount} Missing`);
    }
    if (pills.length === 0) return '';
    return `<div class="forensic-bar">${pills
      .map((p) => `<span class="forensic-pill" style="display:inline-flex;align-items:center;gap:4px;">${p}</span>`)
      .join('')}</div>`;
  }

  // ==================== START & PLAY GAME ====================

  private startLetter(letter: HistoricalLetter, spendLife = false): void {
    if (
      !letter.isCustom &&
      !this.state.removeAds &&
      this.state.completionsSinceAd >= 6 &&
      navigator.onLine === false
    ) {
      this.showOfflineAdGateModal(() => this.startLetter(letter, spendLife));
      return;
    }

    applyLifeRegen(this.state);

    if (spendLife && !letter.isCustom && !this.state.unlimitedLives) {
      if (this.state.lives <= 0) {
        this.showOutOfLivesModal(() => this.startLetter(letter, true));
        return;
      }
      this.state.lives -= 1;
      if (this.state.lives === this.state.maxLives - 1) {
        this.state.lastLifeRegenAt = Date.now();
      }
      savePlayerState(this.state);
    } else if (!letter.isCustom && !this.state.unlimitedLives && this.state.lives <= 0) {
      this.showOutOfLivesModal(() => this.startLetter(letter, false));
      return;
    }

    const canvas = renderLetterToCanvas(letter);
    const intactDataUrl = canvas.toDataURL('image/png');
    if (!letter.isCustom) {
      this.letterPreviewCache.set(letter.id, intactDataUrl);
      this.state.lastPlayedLevelNumber = letter.levelNumber;
      this.state.lastChapterId = letter.chapter;
      this.selectedChapterId = letter.chapter;
    }
    const shredSeed = `${letter.id}-${Date.now()}`;
    const pieces = shredLetterCanvas(canvas, letter.shredConfig, shredSeed);

    const blindStart = Boolean(letter.shredConfig.skipIntactPreview);
    const firstPlayable = pieces.find((p) => !p.isMissing);

    this.activeGame = {
      letter,
      intactDataUrl,
      shredSeed,
      pieces,
      phase: blindStart ? 'reconstruct' : 'inspect',
      selectedPieceId: blindStart ? firstPlayable?.id ?? null : null,
      mistakes: 0,
      maxMistakes: letter.shredConfig.maxMistakes,
      combo: 0,
      startedAt: Date.now(),
      accumulatedSec: 0,
      freePeeksLeft: blindStart ? 0 : 1,
      isPeeking: false,
      lastSnappedSlot: null,
      wrongSlot: null,
      lastMistakeLayout: null,
      victoryFlash: false,
      victoryFinalized: false,
      secondChanceUsed: false,
    };

    this.boardZoomed = false;
    this.showAllPiecesGrid = false;
    this.loupePieceId = null;
    this.persistActiveSession();
    soundEngine.setAmbienceScene(letter.category);
    this.screen = 'play';
    if (blindStart) {
      soundEngine.playPickup();
      this.showToast('🕵️ Blind mode — already shredded!', 2500);
    }
    this.render();
  }

  private triggerShredding(): void {
    if (!this.activeGame || this.activeGame.phase !== 'inspect') return;
    this.activeGame.phase = 'shredding';
    soundEngine.playShredder(1.45);
    this.render();

    window.setTimeout(() => {
      if (!this.activeGame) return;
      this.activeGame.phase = 'reconstruct';
      this.activeGame.startedAt = Date.now();
      const firstUnplaced = this.activeGame.pieces.find(
        (p) => !p.placed && !p.isMissing
      );
      this.activeGame.selectedPieceId = firstUnplaced?.id ?? null;
      this.persistActiveSession();
      this.render();
    }, 1500);
  }

  private rotatePiece(pieceId: string): void {
    if (!this.activeGame) return;
    const piece = this.activeGame.pieces.find((p) => p.id === pieceId);
    if (!piece || piece.placed) return;
    piece.rotation = piece.rotation === 0 ? 180 : 0;
    soundEngine.playRotate();
    this.persistActiveSession();
    this.render();
  }

  private setPlayMode(mode: PlayBoardMode): void {
    this.state.playMode = mode;
    soundEngine.playClick();
    savePlayerState(this.state);
    this.showToast(
      mode === 'freeform'
        ? 'Freeform Desk mode'
        : 'Grid Board mode',
      1800
    );
    this.render();
  }

  private scatterFreeformPieces(): void {
    const game = this.activeGame;
    if (!game) return;
    const unplaced = game.pieces.filter((p) => !p.placed && !p.isMissing);
    const total = unplaced.length;
    unplaced.forEach((p, idx) => {
      // Arrange neatly around the perimeter outside the center mat
      const angle = (idx / Math.max(1, total)) * Math.PI * 2;
      p.deskX = Math.max(10, Math.min(90, 50 + Math.cos(angle) * 38));
      p.deskY = Math.max(12, Math.min(88, 50 + Math.sin(angle) * 40));
      p.zIndex = ++this.topFreeformZ;
    });
    soundEngine.playPickup();
    this.render();
  }

  /**
   * Places a piece into a Grid Mode slot:
   *  - Exact match & upright: locks immediately with chime!
   *  - Any other slot: places tentatively on the board (or swaps with existing tentative piece!)
   *    so the player can drag & rearrange pieces freely right on the board!
   */
  private placeOrSwapOnGrid(pieceId: string, targetSlot: number): void {
    const game = this.activeGame;
    if (!game || game.phase !== 'reconstruct') return;

    const piece = game.pieces.find((p) => p.id === pieceId);
    if (!piece || piece.placed || piece.isMissing) return;

    // Cannot drop onto an already-locked slot
    if (game.pieces.some((p) => p.placed && p.slotIndex === targetSlot)) return;

    const occupant = game.pieces.find(
      (p) => !p.placed && !p.isMissing && p.currentSlot === targetSlot && p.id !== piece.id
    );

    const prevSlot = piece.currentSlot;

    // Direct hit on its exact target slot!
    if (piece.slotIndex === targetSlot && piece.rotation === 0) {
      if (occupant) {
        occupant.currentSlot = prevSlot;
      }
      piece.currentSlot = targetSlot;
      piece.wrongPlacement = false;
      piece.placed = true;
      game.combo += 1;
      game.lastSnappedSlot = targetSlot;
      game.wrongSlot = null;
      game.lastMistakeLayout = null;
      this.state.stats.totalShredsPlaced += 1;
      soundEngine.playSnap(game.combo - 1);

      const nextPiece = game.pieces.find(
        (p) => !p.placed && !p.isMissing && p.currentSlot === null
      ) ?? game.pieces.find((p) => !p.placed && !p.isMissing);
      game.selectedPieceId = nextPiece?.id ?? null;

      if (game.combo >= 3) {
        this.showToast(`Archivist Streak ×${game.combo}!`, 1200);
      }

      this.render();
      window.setTimeout(() => {
        if (this.activeGame) {
          this.activeGame.lastSnappedSlot = null;
          this.render();
        }
      }, 1000);

      if (game.pieces.every((p) => p.placed || p.isMissing)) {
        this.handleVictory();
      } else {
        this.persistActiveSession();
      }
      return;
    }

    // An upside-down placement is a wrong move and spends a try.
    if (piece.slotIndex === targetSlot && piece.rotation !== 0) {
      soundEngine.playWrong();
      game.mistakes = Math.min(game.maxMistakes, game.mistakes + 1);
      game.wrongSlot = targetSlot;
      this.persistActiveSession();
      this.showToast('Upside down! Tap 180° to flip.');
      this.render();
      if (game.mistakes >= game.maxMistakes) this.showSecondChanceModal();
      return;
    }

    // Tentative placement / on-board swap!
    if (occupant) {
      occupant.currentSlot = prevSlot;
      // Check if swapped occupant just landed on ITS exact right slot!
      if (occupant.currentSlot === occupant.slotIndex && occupant.rotation === 0) {
        occupant.wrongPlacement = false;
        occupant.placed = true;
        game.lastSnappedSlot = occupant.slotIndex;
        soundEngine.playSnap(game.combo);
        const snappedSlot = occupant.slotIndex;
        window.setTimeout(() => {
          if (this.activeGame === game && this.activeGame.lastSnappedSlot === snappedSlot) {
            this.activeGame.lastSnappedSlot = null;
            this.render();
          }
        }, 1000);
      }
    }
    piece.currentSlot = targetSlot;
    const wrongMove = piece.slotIndex !== targetSlot || piece.rotation !== 0;
    if (wrongMove) game.mistakes = Math.min(game.maxMistakes, game.mistakes + 1);
    game.wrongSlot = wrongMove ? targetSlot : null;
    if (!wrongMove) game.lastMistakeLayout = null;
    soundEngine.playPickup();

    const nextInTray = game.pieces.find(
      (p) => !p.placed && !p.isMissing && p.currentSlot === null
    );
    if (nextInTray) game.selectedPieceId = nextInTray.id;

    this.persistActiveSession();
    this.render();

    // Auto-check if player filled every surviving piece onto the board!
    const surviving = game.pieces.filter((p) => !p.isMissing);
    if (surviving.every((p) => p.placed || p.currentSlot !== null)) {
      this.validateTentativeGridPieces();
    }
    if (wrongMove && game.mistakes >= game.maxMistakes && !this.modalHtml) {
      this.showSecondChanceModal();
    }
  }

  /** Checks all tentative unlocked pieces currently on the Grid board */
  private validateTentativeGridPieces(): void {
    const game = this.activeGame;
    if (!game) return;
    const tentative = game.pieces.filter(
      (p) => !p.placed && !p.isMissing && p.currentSlot !== null
    );
    if (tentative.length === 0) return;

    let wrongCount = 0;
    let firstWrongSlot: number | null = null;
    const layoutKey = tentative
      .map((p) => `${p.id}:${p.currentSlot}:${p.rotation}`)
      .sort()
      .join('|');
    for (const p of tentative) {
      if (p.currentSlot === p.slotIndex && p.rotation === 0) {
        p.wrongPlacement = false;
        p.placed = true;
        game.lastSnappedSlot = p.slotIndex;
        this.state.stats.totalShredsPlaced += 1;
      } else {
        wrongCount += 1;
        if (firstWrongSlot === null) firstWrongSlot = p.currentSlot;
      }
    }

    if (game.pieces.every((p) => p.placed || p.isMissing)) {
      this.handleVictory();
      return;
    }

    if (wrongCount > 0) {
      game.combo = 0;
      const newAttempt = game.lastMistakeLayout !== layoutKey;
      game.lastMistakeLayout = layoutKey;
      game.wrongSlot = firstWrongSlot;
      soundEngine.playWrong();
      this.persistActiveSession();
      this.render();

      window.setTimeout(() => {
        if (this.activeGame) {
          this.activeGame.wrongSlot = null;
          this.render();
        }
      }, 450);

      if (game.mistakes >= game.maxMistakes) {
        this.showSecondChanceModal();
      } else if (newAttempt) {
        const left = game.maxMistakes - game.mistakes;
        this.showToast(
          `${wrongCount} misplaced · ${left} tries left`
        );
      }
    } else {
      game.lastMistakeLayout = null;
      game.wrongSlot = null;
    }
  }

  private attemptPlacePiece(pieceId: string, slotIndex: number): void {
    this.placeOrSwapOnGrid(pieceId, slotIndex);
  }

  private useHint(): void {
    const game = this.activeGame;
    if (!game || game.phase !== 'reconstruct') return;

    if (this.state.hints <= 0) {
      this.showNeedHintModal();
      return;
    }

    const unplaced = game.pieces.filter((p) => !p.placed && !p.isMissing);
    if (unplaced.length === 0) return;

    const target =
      unplaced.find((p) => p.id === game.selectedPieceId) ?? unplaced[0];

    this.state.hints -= 1;
    target.rotation = 0;
    target.wrongPlacement = false;
    target.placed = true;
    target.currentSlot = target.slotIndex;
    game.lastSnappedSlot = target.slotIndex;
    this.state.stats.totalShredsPlaced += 1;
    soundEngine.playSnap(game.combo);
    savePlayerState(this.state);

    const next = game.pieces.find((p) => !p.placed && !p.isMissing);
    game.selectedPieceId = next?.id ?? null;
    this.showToast('Hint used — piece placed!');
    this.render();

    if (game.pieces.every((p) => p.placed || p.isMissing)) {
      this.handleVictory();
    } else {
      this.persistActiveSession();
    }
  }

  private triggerPeek(): void {
    const game = this.activeGame;
    if (!game || game.phase !== 'reconstruct' || game.isPeeking) return;

    if (game.freePeeksLeft > 0) {
      game.freePeeksLeft -= 1;
    } else if (this.state.coins >= 15) {
      this.state.coins -= 15;
      savePlayerState(this.state);
    } else {
      this.showToast('Need 15 coins for another Peek!');
      return;
    }

    soundEngine.playClick();
    game.isPeeking = true;
    this.render();

    window.setTimeout(() => {
      if (this.activeGame) {
        this.activeGame.isPeeking = false;
        this.render();
      }
    }, 1800);
  }

  private handleVictory(): void {
    const game = this.activeGame;
    if (!game) return;

    if (!game.victoryFinalized) {
      game.victoryFlash = true;
      game.victoryFinalized = true;
      this.render();
    }

    soundEngine.playVictory();
    const elapsedSec = Math.max(
      1,
      game.accumulatedSec + Math.round((Date.now() - game.startedAt) / 1000)
    );
    const stars: 1 | 2 | 3 =
      game.mistakes === 0 ? 3 : game.mistakes === 1 ? 2 : 1;
    const coinsEarned = game.letter.isCustom ? 15 : 40 + stars * 15;

    this.state.coins += coinsEarned;
    this.state.stats.lettersRestored += 1;
    if (stars === 3) this.state.stats.perfectRestorations += 1;
    if (!game.letter.isCustom) {
      const missions = this.state.dailyMissions;
      missions.lettersCompleted += 1;
      if (game.mistakes === 0) missions.perfectLetters += 1;
      if (elapsedSec < 15) missions.quickLetters += 1;
      if (!missions.claimed.letters && missions.lettersCompleted >= 3) {
        missions.claimed.letters = true;
        this.state.coins += 40;
      }
      if (!missions.claimed.perfect && missions.perfectLetters >= 2) {
        missions.claimed.perfect = true;
        this.state.hints += 2;
      }
      if (!missions.claimed.quick && missions.quickLetters >= 1) {
        missions.claimed.quick = true;
        this.state.coins += 60;
      }
      this.state.completionsSinceAd += 1;
    }
    // Level completed: clear mid-level saved session & advance memory to next level
    this.state.savedSession = null;

    if (!game.letter.isCustom) {
      const prev = getLevelProgress(this.state, game.letter.id);
      this.state.progress[game.letter.id] = {
        completed: true,
        stars: Math.max(prev.stars, stars) as 0 | 1 | 2 | 3,
        bestTimeSec:
          prev.bestTimeSec === null
            ? elapsedSec
            : Math.min(prev.bestTimeSec, elapsedSec),
        bestMistakes:
          prev.bestMistakes === null
            ? game.mistakes
            : Math.min(prev.bestMistakes, game.mistakes),
      };
      const nextLv = HISTORICAL_LETTERS[game.letter.levelNumber];
      if (nextLv) {
        this.state.lastPlayedLevelNumber = nextLv.levelNumber;
        this.state.lastChapterId = nextLv.chapter;
      }
    }

    savePlayerState(this.state);

    const nextLetter = !game.letter.isCustom
      ? HISTORICAL_LETTERS[game.letter.levelNumber] ?? null
      : null;

    const starIcons =
      Array.from({ length: stars })
        .map(() => this.icon('star', 'lg'))
        .join(' ') +
      Array.from({ length: 3 - stars })
        .map(() => `<span style="opacity:0.25">${this.icon('star', 'lg')}</span>`)
        .join(' ');

    const victoryHtml = `
      <div class="victory-stars" style="display:flex;justify-content:center;gap:6px;">${starIcons}</div>
      <h2 class="modal-title">Document Restored!</h2>
      <p class="modal-text">
        <strong>${this.esc(game.letter.title)}</strong> (${this.esc(game.letter.year)})<br/>
        Time: ${elapsedSec}s • Mistakes: ${game.mistakes} • <span style="color:var(--gold-bright)">+${coinsEarned} ${this.icon('coin', 'xs')}</span>
      </p>
      <button class="letter-preview-button" data-modal-action="viewLetter" aria-label="View restored letter full screen"><img class="victory-letter-thumb" src="${game.intactDataUrl}" alt="View restored document" /><span>Tap to view full screen</span></button>
      <div class="fact-box">
        <div class="fact-label">Archival Record</div>
        <div class="fact-text">${this.esc(game.letter.historicalFact)}</div>
        <div class="pd-note">${this.esc(game.letter.publicDomainNote)}</div>
      </div>
      <div class="modal-actions">
        ${
          nextLetter
            ? `<button class="btn btn-primary btn-full" data-modal-action="nextLevel">Next: Lv.${nextLetter.levelNumber} ${this.esc(nextLetter.title)} →</button>`
            : `<button class="btn btn-primary btn-full" data-modal-action="goChapters">Back to Chapters</button>`
        }
        <button class="btn btn-secondary btn-full" data-modal-action="goHome">Return to Desk</button>
      </div>
      `;
    const victoryHandlers: Record<string, () => void> = {
      nextLevel: async () => {
        this.closeModal();
        await this.maybeShowCompletionAd();
        if (nextLetter) this.startLetter(nextLetter, true);
      },
      goChapters: () => {
        this.closeModal();
        void this.maybeShowCompletionAd();
        this.navigate('chapters');
      },
      goHome: () => {
        this.closeModal();
        void this.maybeShowCompletionAd();
        this.navigate('home');
      },
      viewLetter: () =>
        this.openLetterViewer(game.letter, game.intactDataUrl, () =>
          this.openModal(victoryHtml, victoryHandlers)
        ),
    };
    this.openModal(victoryHtml, victoryHandlers);
  }

  // ==================== MONETIZATION & POLICY MODALS ====================

  private showConsentModal(): void {
    this.openModal(
      `
      <div style="margin-bottom:8px;">${this.icon('doc-historical', 'xl')}</div>
      <h2 class="modal-title">Welcome to Shredded History</h2>
      <p class="modal-text">
        Relax, focus, and rebuild paper fragments — from historical letters to receipts, study notes, shopping lists, and newspapers.
      </p>
      <div class="fact-box">
        <div class="fact-label">Privacy & Ad Choices (Google Play)</div>
        <div class="fact-text">
          Progress is saved locally on your device. Optional rewarded ads and Google Play purchases support the game. We never sell personal data.
        </div>
      </div>
      <div class="modal-actions">
        <button class="btn btn-primary btn-full" data-modal-action="accept">Accept & Begin Restoration</button>
      </div>
      `,
      {
        accept: () => {
          this.state.consentAccepted = true;
          savePlayerState(this.state);
          this.closeModal();
        },
      }
    );
  }

  private showSecondChanceModal(): void {
    const game = this.activeGame;
    if (!game) return;

    this.openModal(
      `
      <div style="margin-bottom:6px;">${this.icon('broken-heart', 'xl')}</div>
      <h2 class="modal-title">Document Too Damaged!</h2>
      <p class="modal-text">
        You ran out of placement tries on <strong>${this.esc(game.letter.title)}</strong>.
        Keep every strip you already restored with a Second Chance!
      </p>
      <div class="modal-actions">
        <button class="btn btn-ad btn-full" data-modal-action="watchAd">
          ${this.icon('shop-ad', 'sm')} Watch Ad — Free Second Chance (+2 Tries)
        </button>
        <button class="btn btn-primary btn-full" data-modal-action="buyCoins" ${this.state.coins < 40 ? 'disabled' : ''}>
          ${this.icon('coin', 'sm')} Continue with 40 Coins (+2 Tries)
        </button>
        <button class="btn btn-danger btn-full" data-modal-action="restart">
          ${this.icon('rotate', 'sm')} Restart Level (${this.state.unlimitedLives ? '∞' : '-1 Heart'})
        </button>
      </div>
      `,
      {
        watchAd: async () => {
          this.closeModal();
          await this.runRewardedAd('second_chance', () => {
            if (!this.activeGame) return;
            this.activeGame.maxMistakes += 2;
            this.activeGame.secondChanceUsed = true;
            this.persistActiveSession();
            this.showToast('Second Chance! +2 tries');
            this.render();
          });
        },
        buyCoins: () => {
          if (this.state.coins < 40 || !this.activeGame) return;
          this.state.coins -= 40;
          this.activeGame.maxMistakes += 2;
          this.persistActiveSession();
          this.closeModal();
          this.showToast('+2 extra tries added!');
          this.render();
        },
        restart: () => {
          const letter = game.letter;
          this.closeModal();
          this.startLetter(letter, true);
        },
      }
    );
  }

  private showOutOfLivesModal(onRecovered: () => void): void {
    const countdown = getNextLifeCountdown(this.state);
    this.openModal(
      `
      <div style="margin-bottom:6px;">${this.icon('heart', 'xl')}</div>
      <h2 class="modal-title">Out of Hearts</h2>
      <p class="modal-text">
        Hearts regenerate automatically${countdown ? ` (next heart in <strong>${countdown}</strong>)` : ''}, or refill right now!
      </p>
      <div class="modal-actions">
        <button class="btn btn-ad btn-full" data-modal-action="adLife">
          ${this.icon('shop-ad', 'sm')} Watch Short Ad (+1 Free Heart)
        </button>
        <button class="btn btn-primary btn-full" data-modal-action="coinLife" ${this.state.coins < 90 ? 'disabled' : ''}>
          ${this.icon('coin', 'sm')} Refill 5 Hearts (90 Coins)
        </button>
        <button class="btn btn-secondary btn-full" data-modal-action="goShop">
          ${this.icon('nav-shop', 'sm')} Open Archivist Shop
        </button>
        <button class="btn btn-secondary btn-full" data-modal-action="close">
          Wait for Regen
        </button>
      </div>
      `,
      {
        adLife: async () => {
          this.closeModal();
          await this.runRewardedAd('extra_life', () => {
            this.state.lives = Math.min(this.state.maxLives, this.state.lives + 1);
            savePlayerState(this.state);
            this.showToast('+1 Free Heart earned!');
            onRecovered();
          });
        },
        coinLife: () => {
          if (this.state.coins < 90) return;
          this.state.coins -= 90;
          this.state.lives = this.state.maxLives;
          savePlayerState(this.state);
          this.closeModal();
          this.showToast('Hearts fully restored!');
          onRecovered();
        },
        goShop: () => {
          this.closeModal();
          this.navigate('shop');
        },
        close: () => this.closeModal(),
      }
    );
  }

  private showNeedHintModal(): void {
    this.openModal(
      `
      <div style="margin-bottom:6px;">${this.icon('hint', 'xl')}</div>
      <h2 class="modal-title">Need an Archivist Hint?</h2>
      <p class="modal-text">
        A hint automatically rotates and snaps one shredded piece into its exact position.
      </p>
      <div class="modal-actions">
        <button class="btn btn-ad btn-full" data-modal-action="adHint">
          ${this.icon('shop-ad', 'sm')} Watch Ad for +1 Free Hint
        </button>
        <button class="btn btn-primary btn-full" data-modal-action="coinHint" ${this.state.coins < 20 ? 'disabled' : ''}>
          ${this.icon('coin', 'sm')} Buy +1 Hint (20 Coins)
        </button>
        <button class="btn btn-secondary btn-full" data-modal-action="close">
          Cancel
        </button>
      </div>
      `,
      {
        adHint: async () => {
          this.closeModal();
          await this.runRewardedAd('free_hint', () => {
            this.state.hints += 1;
            savePlayerState(this.state);
            this.showToast('+1 Free Hint earned!');
            this.render();
          });
        },
        coinHint: () => {
          if (this.state.coins < 20) return;
          this.state.coins -= 20;
          this.state.hints += 1;
          savePlayerState(this.state);
          this.closeModal();
          this.showToast('+1 Hint added!');
          this.render();
        },
        close: () => this.closeModal(),
      }
    );
  }

  private async runRewardedAd(
    type: RewardType,
    onReward: () => void
  ): Promise<void> {
    const rewarded = await monetizationService.showRewardedAd(
      type,
      (label, seconds) =>
        new Promise<boolean>((resolve) => {
          let remaining = seconds;
          let cancelled = false;

          const updateAdModal = () => {
            const pct = Math.round(((seconds - remaining) / seconds) * 100);
            this.openModal(
              `
              <div class="hero-eyebrow">AD PREVIEW • TEST MODE</div>
              <h2 class="modal-title">Sponsored Reward</h2>
              <p class="modal-text">
                Reward: <strong>${this.esc(label)}</strong><br/>
                ${
                  remaining > 0
                    ? `Reward unlocks in <strong>${remaining}s</strong>...`
                    : 'Reward Ready! Claim your bonus below.'
                }
              </p>
              <div class="ad-sim-progress">
                <div class="ad-sim-fill" style="width:${pct}%"></div>
              </div>
              <div class="modal-actions">
                ${
                  remaining <= 0
                    ? `<button class="btn btn-ad btn-full" data-modal-action="claim">Claim Reward ✓</button>`
                    : `<button class="btn btn-secondary btn-full" data-modal-action="cancel">Skip (No Reward)</button>`
                }
              </div>
              `,
              {
                claim: () => {
                  this.closeModal();
                  resolve(true);
                },
                cancel: () => {
                  cancelled = true;
                  this.closeModal();
                  resolve(false);
                },
              }
            );
          };

          updateAdModal();
          const timer = window.setInterval(() => {
            if (cancelled) {
              window.clearInterval(timer);
              return;
            }
            remaining -= 1;
            updateAdModal();
            if (remaining <= 0) {
              window.clearInterval(timer);
            }
          }, 1000);
        })
    );

    if (rewarded) {
      soundEngine.playVictory();
      onReward();
    } else {
      this.showToast('Ad closed early — no reward granted.');
    }
  }

  private async handleShopPurchase(product: ShopProduct): Promise<void> {
    const result = await monetizationService.purchaseProduct(
      product,
      (p, isSandbox) =>
        new Promise<boolean>((resolve) => {
          this.openModal(
            `
            <div style="margin-bottom:6px;">${this.icon(p.icon, 'xl')}</div>
            <div class="hero-eyebrow">${isSandbox ? 'SANDBOX PREVIEW • NO REAL CHARGE' : 'GOOGLE PLAY BILLING'}</div>
            <h2 class="modal-title">${this.esc(p.title)}</h2>
            <p class="modal-text">
              ${this.esc(p.subtitle)}<br/><br/>
              <strong>Price: ${this.esc(p.priceDisplay)}</strong><br/>
              <span style="font-size:11px;opacity:0.75">SKU: ${this.esc(p.sku)}</span>
            </p>
            <div class="modal-actions">
              <button class="btn btn-primary btn-full" data-modal-action="confirm">${isSandbox ? `Test Unlock (${this.esc(p.priceDisplay)})` : `Confirm Purchase (${this.esc(p.priceDisplay)})`}</button>
              <button class="btn btn-secondary btn-full" data-modal-action="cancel">Cancel</button>
            </div>
            `,
            {
              confirm: () => {
                this.closeModal();
                resolve(true);
              },
              cancel: () => {
                this.closeModal();
                resolve(false);
              },
            }
          );
        })
    );

    if (!result.ok) {
      if (result.message) this.showToast(result.message, 2800);
      return;
    }

    switch (product.id) {
      case 'archivist_bundle':
        this.state.removeAds = true;
        this.state.unlimitedLives = true;
        this.state.lives = this.state.maxLives;
        this.state.hints += 15;
        this.state.coins += 500;
        break;
      case 'remove_ads':
        this.state.removeAds = true;
        break;
      case 'unlimited_lives':
        this.state.unlimitedLives = true;
        this.state.lives = this.state.maxLives;
        break;
      case 'hints_10':
        this.state.hints += 10;
        break;
      case 'hearts_5':
        this.state.lives = this.state.maxLives;
        break;
    }

    soundEngine.playVictory();
    savePlayerState(this.state);
    this.showToast(`Unlocked: ${product.title}!`);
    this.render();
  }

  private showPrivacyPolicyModal(): void {
    this.openModal(
      `
      <div style="margin-bottom:6px;">${this.icon('shop-shield', 'xl')}</div>
      <h2 class="modal-title">Privacy Policy & Legal</h2>
      <div class="fact-box" style="max-height:240px;overflow-y:auto;">
        <div class="fact-label">1. Local Data Only</div>
        <div class="fact-text" style="margin-bottom:8px;">
          Game progress, saved levels, stars, coins, custom studio letters, and preferences are stored strictly on your device. We never collect or sell personal files.
        </div>
        <div class="fact-label">2. Ads & Google Play Billing</div>
        <div class="fact-text" style="margin-bottom:8px;">
          Android builds use Google AdMob (with GDPR/CCPA UMP consent) for optional rewarded ads and limited natural-break interstitials, plus Google Play Billing for optional upgrades.
        </div>
        <div class="fact-label">3. Public Domain Content & Audio</div>
        <div class="fact-text" style="margin-bottom:8px;">
          All historical letters and environmental ambient field recordings are Public Domain / CC0 works. You may reset all local data anytime via Android App Settings → Clear Storage.
        </div>
        <div class="fact-text">
          Full policy online: <a href="https://aniias.github.io/shredded-history/privacy-policy.html" target="_blank" rel="noopener" style="color:var(--gold-bright);">aniias.github.io/shredded-history</a>
        </div>
      </div>
      <div class="modal-actions">
        <button class="btn btn-primary btn-full" data-modal-action="ump">Manage Ad Consent (GDPR/UMP)</button>
        <button class="btn btn-secondary btn-full" data-modal-action="close">Close</button>
      </div>
      `,
      {
        ump: async () => {
          await monetizationService.openPrivacyConsentForm();
          this.showToast('Ad privacy preferences updated ✓');
          this.closeModal();
        },
        close: () => this.closeModal(),
      }
    );
  }

  private showOfflineAdGateModal(onOnline: () => void): void {
    this.openModal(
      `
      <div style="margin-bottom:6px;">${this.icon('shop-ad', 'xl')}</div>
      <h2 class="modal-title">Connection Needed</h2>
      <p class="modal-text">
        Connect to the internet to continue playing free, or unlock Remove Ads to play offline anytime.
      </p>
      <div class="modal-actions">
        <button class="btn btn-primary btn-full" data-modal-action="retry">
          I’m Online — Continue
        </button>
        <button class="btn btn-secondary btn-full" data-modal-action="goShop">
          ${this.icon('shop-shield', 'sm')} Remove Ads
        </button>
        <button class="btn btn-secondary btn-full" data-modal-action="close">
          Close
        </button>
      </div>
      `,
      {
        retry: async () => {
          if (navigator.onLine === false) {
            this.showToast('Still offline — connect to continue');
            return;
          }
          this.closeModal();
          await this.maybeShowCompletionAd();
          onOnline();
        },
        goShop: () => {
          this.closeModal();
          this.navigate('shop');
        },
        close: () => this.closeModal(),
      }
    );
  }

  private showHeartsInfoModal(): void {
    applyLifeRegen(this.state);
    const countdown = getNextLifeCountdown(this.state);
    const canRefill =
      !this.state.unlimitedLives && this.state.lives < this.state.maxLives;
    const message = this.state.unlimitedLives
      ? 'Unlimited Hearts Active — play as much as you want!'
      : countdown
      ? `You have <strong>${this.state.lives}/${this.state.maxLives}</strong> hearts. Starting a level uses 1 heart.<br/>⏱ The timer next to the heart shows your next free heart in <strong>${countdown}</strong> (1 heart restores every 20 minutes).`
      : `Hearts are full (<strong>${this.state.lives}/${this.state.maxLives}</strong>). Starting a level uses 1 heart, and 1 heart restores automatically every 20 minutes.`;

    this.openModal(
      `
      <div style="margin-bottom:6px;">${this.icon('heart', 'xl')}</div>
      <h2 class="modal-title">Hearts & Regen Timer</h2>
      <p class="modal-text">${message}</p>
      <div class="modal-actions">
        ${
          canRefill
            ? `<button class="btn btn-ad btn-full" data-modal-action="adLife">
                 ${this.icon('shop-ad', 'sm')} +1 Free Heart (Watch Ad)
               </button>
               <button class="btn btn-primary btn-full" data-modal-action="coinLife" ${this.state.coins < 90 ? 'disabled' : ''}>
                 ${this.icon('coin', 'sm')} Refill 5 Hearts (90 Coins)
               </button>`
            : ''
        }
        <button class="btn btn-secondary btn-full" data-modal-action="goShop">
          ${this.icon('nav-shop', 'sm')} Open Shop
        </button>
        <button class="btn btn-secondary btn-full" data-modal-action="close">
          Close
        </button>
      </div>
      `,
      {
        adLife: async () => {
          this.closeModal();
          await this.runRewardedAd('extra_life', () => {
            this.state.lives = Math.min(this.state.maxLives, this.state.lives + 1);
            savePlayerState(this.state);
            this.showToast('+1 Free Heart earned!');
            this.render();
          });
        },
        coinLife: () => {
          if (this.state.coins < 90) return;
          this.state.coins -= 90;
          this.state.lives = this.state.maxLives;
          savePlayerState(this.state);
          this.closeModal();
          this.showToast('Hearts fully restored!');
          this.render();
        },
        goShop: () => {
          this.closeModal();
          this.navigate('shop');
        },
        close: () => this.closeModal(),
      }
    );
  }

  private async maybeShowCompletionAd(): Promise<void> {
    if (this.state.completionsSinceAd < 2) return;
    if (this.state.removeAds) {
      this.state.completionsSinceAd = 0;
      await savePlayerState(this.state);
      return;
    }
    // Keep an ad pending while offline or when AdMob has no fill. Gameplay continues.
    if (navigator.onLine === false) return;
    const shown = await monetizationService.maybeShowInterstitialAfterLevel(false);
    if (shown) this.state.completionsSinceAd = 0;
    await savePlayerState(this.state);
  }

  private openLetterViewer(
    letter: HistoricalLetter,
    imageUrl: string,
    onClose?: () => void
  ): void {
    this.openModal(
      `<div class="letter-viewer-wrap">
         <button class="letter-viewer-close" data-modal-action="closeViewer" aria-label="Close">×</button>
         <img class="letter-viewer-image" id="letter-viewer-image" src="${imageUrl}" alt="${this.esc(letter.title)}" />
         <div class="letter-viewer-hint">Tap letter for story</div>
         <div class="letter-viewer-details" id="letter-viewer-details" hidden>
           <strong>${this.esc(letter.title)}</strong><br/>${this.esc(letter.author)} · ${this.esc(letter.year)}<br/>
           ${this.esc(letter.historicalFact)}
         </div>
       </div>`,
      { closeViewer: () => (onClose ? onClose() : this.closeModal()) }
    );
  }

  private openArchiveViewer(letter: HistoricalLetter): void {
    const url = this.getOrRenderLetterUrl(letter);
    const archiveHtml = `
      <h2 class="modal-title">${this.esc(letter.title)}</h2>
      <p class="modal-text">Lv.${letter.levelNumber} • ${this.esc(letter.author)} (${this.esc(letter.year)})</p>
      <button class="letter-preview-button" data-modal-action="viewLetter" aria-label="View restored letter full screen"><img src="${url}" alt="${this.esc(letter.title)}" style="width:100%;max-width:265px;border-radius:10px;border:2px solid var(--gold);margin:0 auto 5px;display:block;" /><span>Tap to view full screen</span></button>
      <div class="fact-box">
        <div class="fact-label">Archival Record</div>
        <div class="fact-text">${this.esc(letter.historicalFact)}</div>
        <div class="pd-note">${this.esc(letter.publicDomainNote)}</div>
      </div>
      <div class="modal-actions">
        <button class="btn btn-primary btn-full" data-modal-action="replay">Shred & Replay This Document</button>
        <button class="btn btn-secondary btn-full" data-modal-action="close">Close</button>
      </div>
      `;
    const archiveHandlers: Record<string, () => void> = {
      replay: () => {
        this.closeModal();
        this.startLetter(letter, true);
      },
      viewLetter: () =>
        this.openLetterViewer(letter, url, () =>
          this.openModal(archiveHtml, archiveHandlers)
        ),
      close: () => this.closeModal(),
    };
    this.openModal(archiveHtml, archiveHandlers);
  }

  private openModal(html: string, handlers: Record<string, () => void>): void {
    const solvedGame = this.activeGame?.victoryFlash ? this.activeGame : null;
    if (solvedGame) {
      window.setTimeout(() => {
        if (this.activeGame !== solvedGame) return;
        solvedGame.victoryFlash = false;
        this.modalHtml = html;
        this.modalHandlers = handlers;
        this.render();
      }, 2000);
      return;
    }
    this.modalHtml = html;
    this.modalHandlers = handlers;
    this.render();
  }

  private closeModal(): void {
    this.modalHtml = null;
    this.modalHandlers = {};
    this.render();
  }

  private esc(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ==================== RENDERING ====================

  private render(): void {
    const nextLife = getNextLifeCountdown(this.state);
    const showNav = this.screen !== 'play';
    const deskCategory = this.activeGame?.letter.category;
    const shellClass = deskCategory
      ? 'phone-shell has-desk-bg'
      : 'phone-shell';
    const shellStyle = deskCategory
      ? `style="--desk-bg-url: url('./images/desks/${deskCategory}.jpg');"`
      : '';

    this.root.innerHTML = `
      <div class="${shellClass}" data-theme="${this.state.theme}" ${shellStyle}>
        <header class="top-bar">
          ${
            this.screen === 'play'
              ? `<button class="icon-btn" id="btn-back-play" title="Back">←</button>`
              : `<div class="top-brand">
                   <img class="brand-app-icon" src="./images/app-icon.png" alt="Shredded History" />
                   <div class="top-title">SHREDDED</div>
                 </div>`
          }
          <div class="hud-pills">
            <button class="hud-pill heart" id="hud-hearts" title="Hearts">
              ${this.icon('heart', 'xs')}
              <span>${this.state.unlimitedLives ? '∞' : `${this.state.lives}/${this.state.maxLives}`}</span>
              ${nextLife ? `<span title="Next heart regen timer" style="font-size:10px;opacity:0.8">⏱${nextLife}</span>` : ''}
            </button>
            <button class="hud-pill coin" id="hud-coins" title="Gold Coins">
              ${this.icon('coin', 'xs')}
              <span>${this.state.coins}</span>
            </button>
            <button class="icon-btn ${this.state.audioMode !== 'off' ? 'active-toggle' : ''}" id="btn-audio-mode" title="Background Audio: Ambience / Music / Off">
              ${this.icon(this.state.audioMode === 'ambience' ? 'ambience' : this.state.audioMode === 'music' ? 'music' : 'audio-off', 'sm')}
            </button>
            <button class="icon-btn" id="btn-toggle-theme" title="Switch Dark / Light Theme">
              ${this.icon(this.state.theme === 'dark' ? 'theme-light' : 'theme-dark', 'sm')}
            </button>
            <button class="icon-btn" id="btn-toggle-sound" title="Toggle SFX">
              ${this.icon(this.state.soundEnabled ? 'sfx-on' : 'sfx-off', 'sm')}
            </button>
          </div>
        </header>

        ${this.toastMessage ? `<div class="toast-banner">${this.esc(this.toastMessage)}</div>` : ''}

        <main class="screen-body ${this.screen === 'play' ? 'play-body' : ''}">
          ${this.renderActiveScreen()}
        </main>

        ${showNav ? this.renderBottomNav() : ''}

        ${
          this.showAllPiecesGrid && this.activeGame?.phase === 'reconstruct'
            ? this.renderAllPiecesOverlay()
            : ''
        }

        ${
          this.loupePieceId && this.activeGame?.phase === 'reconstruct'
            ? this.renderLoupeOverlay()
            : ''
        }

        ${
          this.modalHtml
            ? `<div class="modal-backdrop"><div class="modal-card ${this.modalHtml.includes('letter-viewer-wrap') ? 'letter-viewer-modal' : ''}">${this.modalHtml}</div></div>`
            : ''
        }

        ${
          this.showSplash
            ? `<div class="splash-overlay" id="splash-overlay">
                 <div class="splash-hero">
                   <img class="splash-logo-icon" src="./images/app-icon.png" alt="Shredded History" />
                   <h1 class="splash-title">SHREDDED HISTORY</h1>
                   <p class="splash-tagline">Restore the World’s Lost Papers</p>
                 </div>
                 <div class="splash-footer">
                   <div class="splash-cta">OPENING ARCHIVE…</div>
                 </div>
               </div>`
            : ''
        }
      </div>
    `;

    this.bindEvents();
  }

  private renderBottomNav(): string {
    const items: Array<{ id: ScreenId; iconName: string; label: string }> = [
      { id: 'home', iconName: 'nav-desk', label: 'Desk' },
      { id: 'chapters', iconName: 'nav-levels', label: 'Levels' },
      { id: 'studio', iconName: 'nav-studio', label: 'Studio' },
      { id: 'shop', iconName: 'nav-shop', label: 'Shop' },
    ];
    return `
      <nav class="bottom-nav">
        ${items
          .map(
            (item) => `
          <button class="nav-item ${this.screen === item.id ? 'active' : ''}" data-nav="${item.id}">
            ${this.icon(item.iconName, 'md')}
            <span>${item.label}</span>
          </button>`
          )
          .join('')}
      </nav>
    `;
  }

  private renderActiveScreen(): string {
    switch (this.screen) {
      case 'home':
        return this.renderHomeScreen();
      case 'chapters':
        return this.renderChaptersScreen();
      case 'play':
        return this.renderPlayScreen();
      case 'archive':
        return this.renderArchiveScreen();
      case 'studio':
        return this.renderStudioScreen();
      case 'shop':
        return this.renderShopScreen();
    }
  }

  private renderHomeScreen(): string {
    const saved = this.state.savedSession;
    const savedLetter = saved
      ? saved.customLetter ??
        HISTORICAL_LETTERS.find((l) => l.id === saved.letterId)
      : null;
    const nextLetter = savedLetter ?? this.getNextCampaignLetter();
    const previewUrl = this.getOrRenderLetterUrl(nextLetter);
    return `
      <section class="hero-card">
        ${savedLetter ? '' : '<div class="hero-eyebrow">✦ PAPER RESTORATION</div>'}
        <h1 class="hero-title">${savedLetter ? `Continue Lv.${savedLetter.levelNumber}` : 'Restore History & Everyday Papers'}</h1>
        <p class="hero-sub">
          ${
            savedLetter && saved
              ? `Pick up where you left off on <em>${this.esc(savedLetter.title)}</em>.`
              : 'Restore letters, receipts, notes and newspaper clippings.'
          }
        </p>

        <div class="hero-preview-strip">
          ${[0, 1, 2, 3]
            .map(
              (idx) => `
            <div class="hero-strip-slice" style="
              background-image: url('${previewUrl}');
              background-position: ${(idx / 3) * 100}% 50%;
              --r: ${(idx - 1.5) * 3.5}deg;
            "></div>`
            )
            .join('')}
        </div>

        <button class="btn btn-primary btn-full" id="btn-play-next">
          ${
            savedLetter && saved
              ? `▶ Resume Lv.${savedLetter.levelNumber}: ${this.esc(savedLetter.title)}`
              : `▶ Play Lv.${nextLetter.levelNumber}: ${this.esc(nextLetter.title)}`
          }
        </button>
      </section>

      <div class="stats-row">
        <div class="stat-card">
          <div class="stat-val">${this.state.stats.lettersRestored}</div>
          <div class="stat-label">Restored</div>
        </div>
        <div class="stat-card">
          <div class="stat-val" style="display:flex;align-items:center;justify-content:center;gap:4px;">${this.icon('star', 'sm')} ${this.getTotalStars()}</div>
          <div class="stat-label">Archive Stars</div>
        </div>
        <div class="stat-card">
          <div class="stat-val" style="display:flex;align-items:center;justify-content:center;gap:4px;">${this.icon('hint', 'sm')} ${this.state.hints}</div>
          <div class="stat-label">Hints Ready</div>
        </div>
      </div>

      ${this.renderDailyMissions()}

      <div class="mode-switch-bar" role="group" aria-label="Board Mode">
        <button class="audio-mode-btn ${this.state.playMode === 'grid' ? 'active' : ''}" data-set-playmode="grid">
          ⊞ Grid Board
        </button>
        <button class="audio-mode-btn ${this.state.playMode === 'freeform' ? 'active' : ''}" data-set-playmode="freeform">
          ✋ Freeform Desk
        </button>
      </div>

      <div class="audio-mode-bar" role="group" aria-label="Background Audio Mode">
        <button class="audio-mode-btn ${this.state.audioMode === 'ambience' ? 'active' : ''}" data-set-audio="ambience">
          ${this.icon('ambience', 'xs')} Ambience
        </button>
        <button class="audio-mode-btn ${this.state.audioMode === 'music' ? 'active' : ''}" data-set-audio="music">
          ${this.icon('music', 'xs')} Music
        </button>
        <button class="audio-mode-btn ${this.state.audioMode === 'off' ? 'active' : ''}" data-set-audio="off">
          ${this.icon('audio-off', 'xs')} Off
        </button>
      </div>

      ${
        this.state.audioMode === 'music'
          ? `<div class="policy-footer" style="margin-top:-6px;margin-bottom:12px;padding:8px 12px;display:flex;align-items:center;justify-content:space-between;gap:8px;">
               <span style="text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                 ${this.icon('music', 'xs')} Playing: <strong>${this.esc(soundEngine.currentTrackTitle)}</strong>
               </span>
               <button class="btn btn-secondary btn-sm" id="btn-next-track" style="padding:5px 10px;font-size:11px;flex-shrink:0;">Next Track ⏭</button>
             </div>`
          : this.state.audioMode === 'ambience'
          ? `<div class="policy-footer" style="margin-top:-6px;margin-bottom:12px;padding:8px 12px;">
               ${this.icon('ambience', 'xs')} Live ambience matches each paper.
             </div>`
          : ''
      }

      <div class="feature-grid">
        <button class="feature-card" data-nav="archive">
          <div class="feature-icon">${this.icon('nav-desk', 'lg')}</div>
          <div class="feature-title">Museum Archive</div>
          <div class="feature-desc">Inspect restored documents & stories</div>
        </button>
        <button class="feature-card" data-nav="studio">
          <div class="feature-icon">${this.icon('studio-pen', 'lg')}</div>
          <div class="feature-title">Paper Studio</div>
          <div class="feature-desc">Create & shred letters, receipts or notes</div>
        </button>
      </div>

      <div class="policy-footer">
        Choose <strong>Ambience</strong> (real world sounds for every paper!), <strong>Music</strong>, or <strong>Off</strong> • Switch Dark & Light theme anytime.
      </div>
    `;
  }

  private renderDailyMissions(): string {
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    if (this.state.dailyMissions.date !== today) {
      this.state.dailyMissions = {
        date: today,
        lettersCompleted: 0,
        perfectLetters: 0,
        quickLetters: 0,
        claimed: { letters: false, perfect: false, quick: false },
      };
      savePlayerState(this.state);
    }
    const m = this.state.dailyMissions;
    const missions = [
      { key: 'letters' as const, label: 'Restore 3 letters', value: m.lettersCompleted, goal: 3, reward: '+40 coins' },
      { key: 'perfect' as const, label: 'Restore 2 without mistakes', value: m.perfectLetters, goal: 2, reward: '+2 hints' },
      { key: 'quick' as const, label: 'Restore 1 in under 15 seconds', value: m.quickLetters, goal: 1, reward: '+60 coins' },
    ];
    return `<section class="daily-missions">
      <h2>Daily missions</h2>
      ${missions.map((mission) => `<div class="daily-mission ${m.claimed[mission.key] ? 'complete' : ''}">
        <div><strong>${mission.label}</strong><span>${Math.min(mission.value, mission.goal)}/${mission.goal} · ${m.claimed[mission.key] ? 'Claimed' : mission.reward}</span></div>
        <div class="mission-track"><i style="width:${Math.min(100, mission.value / mission.goal * 100)}%"></i></div>
      </div>`).join('')}
    </section>`;
  }

  private renderChaptersScreen(): string {
    const activeChapter =
      CHAPTERS.find((c) => c.id === this.selectedChapterId) ?? CHAPTERS[0];

    const categoryKeys = Object.keys(CATEGORY_LABELS) as Array<
      DocumentCategory | 'all'
    >;

    const chapterLevels = HISTORICAL_LETTERS.filter(
      (l) =>
        l.chapter === activeChapter.id &&
        (this.selectedCategory === 'all' ||
          l.category === this.selectedCategory)
    );

    return `
      <h2 class="section-heading">Progressive Levels</h2>
      <p class="section-sub">Rebuild paper fragments across chapters.${import.meta.env.DEV ? ' <strong style="color:var(--gold-bright)">(Preview: All levels unlocked)</strong>' : ''}</p>

      <div style="display:flex;gap:8px;margin-bottom:10px;">
        <input class="form-input" id="jump-level-input" type="number" min="1" max="${HISTORICAL_LETTERS.length}" placeholder="Jump to level..." style="padding:8px 12px;font-size:12.5px;" />
        <button class="btn btn-primary btn-sm" id="btn-jump-level" style="flex-shrink:0;">Go →</button>
      </div>

      <div class="filter-strip" id="chapter-strip">
        ${CHAPTERS.map(
          (ch) => `
          <button class="filter-chip ${ch.id === this.selectedChapterId ? 'active' : ''}" data-select-chapter="${ch.id}">
            ${ch.badge} (${ch.startLevel}–${ch.endLevel})
          </button>`
        ).join('')}
      </div>

      <div class="filter-strip" id="category-strip">
        ${categoryKeys
          .map((cat) => {
            const info = CATEGORY_LABELS[cat];
            return `
            <button class="filter-chip ${cat === this.selectedCategory ? 'active' : ''}" data-select-cat="${cat}" style="display:inline-flex;align-items:center;gap:5px;">
              ${this.icon(this.categoryIconName(cat), 'xs')} ${info.label}
            </button>`;
          })
          .join('')}
      </div>

      <div class="chapter-block">
        <div class="chapter-header">
          <div>
            <h3 class="chapter-name">Chapter ${activeChapter.id}: ${this.esc(activeChapter.title)}</h3>
            <div class="chapter-meta">${this.esc(activeChapter.subtitle)}</div>
          </div>
          <span class="chapter-badge" style="background:${activeChapter.accent}">
            LV ${activeChapter.startLevel}–${activeChapter.endLevel}
          </span>
        </div>

        <div class="level-list">
          ${
            chapterLevels.length === 0
              ? `<div style="padding:14px;text-align:center;color:var(--text-muted);font-size:12.5px;">No documents of this type in Chapter ${activeChapter.id}. Try another category or chapter!</div>`
              : chapterLevels
                  .map((letter) => {
                    const unlocked = this.isLevelUnlocked(letter.levelNumber);
                    const prog = getLevelProgress(this.state, letter.id);
                    const catMeta = CATEGORY_LABELS[letter.category];
                    const starsHtml = prog.completed
                      ? Array.from({ length: prog.stars })
                          .map(() => this.icon('star', 'xs'))
                          .join('')
                      : unlocked
                      ? `<span style="color:var(--gold);font-size:11px;font-weight:700">PLAY →</span>`
                      : this.icon('lock', 'sm');
                    return `
                      <button class="level-row ${unlocked ? 'unlocked' : ''}" data-play-level="${letter.id}" ${unlocked ? '' : 'disabled'}>
                        <div class="level-num">${letter.levelNumber}</div>
                        <div class="level-info">
                          <div class="level-title">${this.esc(letter.title)}</div>
                          <div class="level-author">
                            <span class="doc-type-tag">${this.icon(this.categoryIconName(letter.category), 'xs')} ${catMeta.label}</span>
                            <span>${this.describeCut(letter)}</span>
                          </div>
                        </div>
                        <div class="level-stars">${starsHtml}</div>
                      </button>
                    `;
                  })
                  .join('')
          }
        </div>
      </div>
    `;
  }

  private renderPlayScreen(): string {
    const game = this.activeGame;
    if (!game) return '';

    const { cols, rows, allowRotation, hideSlotNumbers } = game.letter.shredConfig;
    const survivingPieces = game.pieces.filter((p) => !p.isMissing);
    const missingTotal = game.pieces.length - survivingPieces.length;
    const placedCount = survivingPieces.filter((p) => p.placed).length;
    const totalCount = game.pieces.length;
    const allSolved = survivingPieces.every((p) => p.placed);
    const remainingTries = Math.max(0, game.maxMistakes - game.mistakes);

    const headerHtml = `
      <div class="play-header">
        <div class="play-meta">
          <div class="play-title" style="display:flex;align-items:center;gap:5px;">
            ${this.icon(this.categoryIconName(game.letter.category), 'xs')}
            <span>${game.letter.isCustom ? 'Custom Studio' : `Lv.${game.letter.levelNumber}`} • ${this.esc(game.letter.title)}</span>
          </div>
          <div class="play-subtitle">
            ${this.esc(game.letter.author)} • ${placedCount}/${survivingPieces.length} found${missingTotal > 0 ? ` • ${missingTotal} missing` : ''}
          </div>
        </div>
        <div class="integrity-bar" title="Mistakes used and tries remaining">
          <span class="mistake-count">Mistakes ${game.mistakes}/${game.maxMistakes} (${remainingTries} left)</span>
          ${Array.from({ length: game.maxMistakes })
            .map(
              (_, i) =>
                `<span class="integrity-pip ${i >= remainingTries ? 'lost' : ''}"></span>`
            )
            .join('')}
        </div>
      </div>
      ${this.renderForensicPills(game.letter)}
    `;

    if (game.phase === 'inspect' || game.phase === 'shredding') {
      const isFeeding = game.phase === 'shredding';
      const cutDesc =
        rows > 1
          ? `${cols}×${rows} Cross-Cut (${totalCount} pcs)${allowRotation ? ' • 180°' : ''}`
          : `${cols} Vertical Strips${allowRotation ? ' • Flipped 180°' : ''}`;

      return `
        ${headerHtml}
        <div class="shredder-stage">
          <div class="shred-letter-wrapper">
            <img
              class="shred-letter-img ${isFeeding ? 'feeding' : ''}"
              src="${game.intactDataUrl}"
              alt="${this.esc(game.letter.title)}"
            />
          </div>

          <div class="shredder-machine ${isFeeding ? 'active' : ''}">
            <div class="shredder-slot">
              <div class="shredder-blades"></div>
            </div>
            <div class="shredder-panel">
              <span>${isFeeding ? 'SHREDDING PAPER...' : 'MK-IV PAPER SHREDDER'}</span>
              <div style="display:flex;align-items:center;gap:6px;">
                <span style="color:var(--gold)">${cutDesc}</span>
                <span class="shredder-led"></span>
              </div>
            </div>
          </div>

          <div class="shred-output-chute ${isFeeding ? 'active' : ''}">
            ${Array.from({ length: Math.min(cols, 7) })
              .map(
                (_, i) =>
                  `<div class="falling-strip" style="animation-delay:${i * 0.08}s"></div>`
              )
              .join('')}
          </div>

          ${
            !isFeeding
              ? `<button class="btn btn-primary btn-full" id="btn-feed-shredder">
                   ${this.icon('nav-studio', 'sm')} Feed Document Into Shredder
                 </button>`
              : `<div style="font-size:12px;color:var(--gold);font-weight:600;">Slicing paper fibers into serrated pieces...</div>`
          }
        </div>
      `;
    }

    const unplacedPieces = game.pieces.filter(
      (p) => !p.placed && !p.isMissing && p.currentSlot === null
    );
    const allRemainingPieces = game.pieces.filter((p) => !p.placed && !p.isMissing);
    const selectedPiece = allRemainingPieces.find(
      (p) => p.id === game.selectedPieceId
    );
    const tentativeCount = game.pieces.filter(
      (p) => !p.placed && !p.isMissing && p.currentSlot !== null
    ).length;

    // === MODE B: FREEFORM SCATTERED DESK MODE (ALL PIECES ON DESK!) ===
    if (this.state.playMode === 'freeform') {
      const deskPieces = game.pieces.filter((p) => !p.isMissing);
      return `
        ${headerHtml}

        <div class="freeform-stage-wrap ${this.boardZoomed ? 'zoomed' : ''}" id="freeform-stage">
          <button class="board-zoom-fab" id="btn-board-zoom" title="Zoom Desk">
            ${this.icon('peek', 'xs')} ${this.boardZoomed ? '1× Fit' : 'Zoom Desk'}
          </button>

          <div class="freeform-canvas" id="freeform-canvas">
            <div class="freeform-mat ${game.victoryFlash ? 'victory-flash' : ''}" id="freeform-mat">
              <div class="freeform-mat-label">RESTORATION AREA</div>
              ${
                game.isPeeking
                  ? `<img src="${game.intactDataUrl}" alt="Peek" style="width:100%;height:100%;object-fit:fill;opacity:0.38;border-radius:6px;" />`
                  : ''
              }
            </div>

            ${deskPieces
              .map((p) => {
                const isSelected = !p.placed && p.id === game.selectedPieceId;
                const isSnapped = game.lastSnappedSlot === p.slotIndex;
                return `
                  <div
                    class="freeform-piece ${p.placed ? 'locked' : ''} ${isSelected ? 'selected' : ''} ${p.rotation === 180 ? 'rotated' : ''} ${p.wrongPlacement ? 'wrong-placement' : ''} ${isSnapped ? 'just-snapped' : ''}"
                    data-free-piece="${p.id}"
                    style="
                      left: ${p.deskX.toFixed(2)}%;
                      top: ${p.deskY.toFixed(2)}%;
                      z-index: ${p.placed ? 4 : p.zIndex};
                      transform: translate(-50%, -50%) rotate(${p.placed ? 0 : p.trayTilt.toFixed(1)}deg);
                    "
                  >
                    <img src="${p.dataUrl}" alt="Paper piece" draggable="false" />
                    ${
                      !p.placed && allowRotation
                        ? `<button class="rotate-badge" data-rotate-id="${p.id}" title="Rotate 180°">↻</button>`
                        : ''
                    }
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>

        <div class="play-toolbar">
          <button class="tool-btn" id="btn-toggle-playmode" title="Switch to Grid Mode">
            ⊞ Grid
          </button>
          <button class="tool-btn" id="btn-loupe-selected" ${selectedPiece ? '' : 'disabled'} title="Zoom selected piece">
            ${this.icon('peek', 'xs')} Zoom
          </button>
          ${
            allowRotation
              ? `<button class="tool-btn ${selectedPiece ? 'highlight' : ''}" id="btn-rotate-selected" ${selectedPiece ? '' : 'disabled'}>
                   ${this.icon('rotate', 'xs')} 180°
                 </button>`
              : `<button class="tool-btn" id="btn-scatter-desk" title="Spread pieces">
                   ↻ Spread
                 </button>`
          }
          <button class="tool-btn highlight" id="btn-hint">
            ${this.icon('hint', 'xs')} Hint (${this.state.hints})
          </button>
        </div>
      `;
    }

    // === MODE A: GRID MODE (WITH IRREGULAR PROPORTIONS + ON-BOARD DRAG/SWAP!) ===
    const colFracs = Array.from({ length: cols }, (_, c) => {
      const sample = game.pieces.find((p) => p.col === c);
      return `${((sample?.wFrac ?? 1 / cols) * 100).toFixed(2)}fr`;
    }).join(' ');
    const rowFracs = Array.from({ length: rows }, (_, r) => {
      const sample = game.pieces.find((p) => p.row === r);
      return `${((sample?.hFrac ?? 1 / rows) * 100).toFixed(2)}fr`;
    }).join(' ');

    return `
      ${headerHtml}

      <div class="board-wrap ${this.boardZoomed ? 'zoomed' : ''}">
        <button class="board-zoom-fab" id="btn-board-zoom" title="Zoom Restoration Board">
          ${this.icon('peek', 'xs')} ${this.boardZoomed ? '1× Fit' : 'Zoom Board'}
        </button>
        <div
          class="restoration-board ${game.victoryFlash ? 'victory-flash' : ''}"
          id="restoration-board"
          style="grid-template-columns: ${colFracs}; grid-template-rows: ${rowFracs};"
        >
          ${Array.from({ length: totalCount })
            .map((_, slotIndex) => {
              const lockedPiece = game.pieces.find(
                (p) => p.placed && p.slotIndex === slotIndex
              );
              const tentativePiece = !lockedPiece
                ? game.pieces.find(
                    (p) => !p.placed && !p.isMissing && p.currentSlot === slotIndex
                  )
                : undefined;
              const shownPiece = lockedPiece ?? tentativePiece;
              const missingSlot =
                allSolved &&
                game.pieces.some((p) => p.isMissing && p.slotIndex === slotIndex);
              const isSnapped = game.lastSnappedSlot === slotIndex;
              const isWrong = game.wrongSlot === slotIndex || Boolean(tentativePiece && (tentativePiece.slotIndex !== slotIndex || tentativePiece.rotation !== 0));
              return `
                <div
                  class="board-slot ${lockedPiece ? 'filled' : ''} ${tentativePiece ? 'tentative' : ''} ${missingSlot ? 'missing-revealed' : ''} ${isSnapped ? 'just-snapped' : ''} ${isWrong ? 'wrong-shake' : ''}"
                  data-slot="${slotIndex}"
                  ${tentativePiece ? `data-board-piece-id="${tentativePiece.id}"` : ''}
                >
                  ${
                    shownPiece
                      ? `<img class="placed-piece-img" src="${shownPiece.dataUrl}" alt="Piece" style="transform: rotate(${shownPiece.rotation}deg);" />`
                      : missingSlot
                      ? `<span class="missing-label">LOST</span>`
                      : hideSlotNumbers
                      ? ''
                      : `<span class="slot-number">${slotIndex + 1}</span>`
                  }
                </div>
              `;
            })
            .join('')}

          ${
            game.isPeeking
              ? `<img src="${game.intactDataUrl}" alt="Peek" style="position:absolute;inset:6px;width:calc(100% - 12px);height:calc(100% - 12px);object-fit:fill;opacity:0.42;pointer-events:none;border-radius:4px;" />`
              : ''
          }
        </div>
      </div>

      <div class="play-toolbar">
        <button class="tool-btn" id="btn-toggle-playmode" title="Switch to Freeform Desk Mode">
          ✋ Free
        </button>
        <button class="tool-btn" id="btn-loupe-selected" ${selectedPiece ? '' : 'disabled'} title="Zoom in & read selected piece">
          ${this.icon('peek', 'xs')} Zoom
        </button>
        ${
          allowRotation
            ? `<button class="tool-btn ${selectedPiece ? 'highlight' : ''}" id="btn-rotate-selected" ${selectedPiece ? '' : 'disabled'}>
                 ${this.icon('rotate', 'xs')} 180°
               </button>`
            : tentativeCount > 0
            ? `<button class="tool-btn highlight" id="btn-check-board">
                 ✓ Check
               </button>`
            : !game.letter.shredConfig.skipIntactPreview
            ? `<button class="tool-btn" id="btn-peek">
                 👁 Peek ${game.freePeeksLeft > 0 ? '' : '(15)'}
               </button>`
            : ''
        }
        <button class="tool-btn highlight" id="btn-hint">
          ${this.icon('hint', 'xs')} Hint (${this.state.hints})
        </button>
      </div>

      <div class="tray-container" id="tray-drop-zone">
        <div class="tray-header">
          <span>Shredded Pieces (${unplacedPieces.length} in tray)</span>
          <button class="tray-action-link" id="btn-open-all-pieces">
            ⊞ View All (${allRemainingPieces.length})
          </button>
        </div>
        <div class="shred-tray" id="shred-tray">
          ${unplacedPieces
            .map((p) => {
              const isSelected = p.id === game.selectedPieceId;
              return `
                <div
                  class="tray-piece ${isSelected ? 'selected' : ''} ${p.rotation === 180 ? 'rotated' : ''}"
                  data-piece-id="${p.id}"
                  style="transform: rotate(${p.trayTilt.toFixed(1)}deg);"
                >
                  <img src="${p.dataUrl}" alt="Shredded piece" draggable="false" />
                  ${
                    allowRotation
                      ? `<button class="rotate-badge" data-rotate-id="${p.id}" title="Rotate 180°">↻</button>`
                      : ''
                  }
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `;
  }

  private renderAllPiecesOverlay(): string {
    const game = this.activeGame;
    if (!game) return '';
    const unplaced = game.pieces.filter((p) => !p.placed && !p.isMissing);
    const allowRotation = game.letter.shredConfig.allowRotation;

    return `
      <div class="all-pieces-overlay">
        <div class="all-pieces-header">
          <div>
            <div class="play-title">All Remaining Pieces (${unplaced.length})</div>
            <div class="play-subtitle">Tap a piece to select • Tap 🔍 to zoom & read text</div>
          </div>
          <button class="btn btn-secondary btn-sm" id="btn-close-all-pieces">Done ✕</button>
        </div>
        <div class="all-pieces-grid">
          ${unplaced
            .map((p) => {
              const isSelected = p.id === game.selectedPieceId;
              return `
                <div class="grid-piece-card ${isSelected ? 'selected' : ''} ${p.rotation === 180 ? 'rotated' : ''}" data-grid-select="${p.id}">
                  <div class="grid-piece-tools">
                    <button class="mini-circle-btn" data-grid-zoom="${p.id}" title="Zoom & Read">
                      ${this.icon('peek', 'xs')}
                    </button>
                    ${
                      allowRotation
                        ? `<button class="mini-circle-btn" data-grid-rotate="${p.id}" title="Rotate 180°">
                             ${this.icon('rotate', 'xs')}
                           </button>`
                        : ''
                    }
                  </div>
                  <img src="${p.dataUrl}" alt="Shredded fragment" draggable="false" />
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `;
  }

  private renderLoupeOverlay(): string {
    const game = this.activeGame;
    if (!game || !this.loupePieceId) return '';
    const unplaced = game.pieces.filter((p) => !p.placed && !p.isMissing);
    const idx = unplaced.findIndex((p) => p.id === this.loupePieceId);
    const piece = idx >= 0 ? unplaced[idx] : unplaced[0];
    if (!piece) return '';

    const allowRotation = game.letter.shredConfig.allowRotation;
    const basePx = Math.min(220, Math.max(135, piece.width * 0.72));
    const displayW = Math.round(basePx * this.loupeZoom);

    return `
      <div class="modal-backdrop">
        <div class="modal-card" style="max-width:410px;">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">
            <span class="hero-eyebrow" style="margin:0;">HD LOUPE • PIECE ${idx + 1}/${unplaced.length}</span>
            <button class="icon-btn" id="btn-close-loupe" style="width:28px;height:28px;font-size:13px;">✕</button>
          </div>
          <p class="modal-text" style="margin-bottom:6px;font-size:12px;">
            Scroll inside the magnifier to inspect ink lines, borders & words clearly.
          </p>

          <div class="loupe-viewport">
            <img
              class="loupe-img"
              src="${piece.dataUrl}"
              alt="Zoomed fragment"
              style="width:${displayW}px; transform: rotate(${piece.rotation}deg);"
            />
          </div>

          <div class="loupe-controls">
            <button class="btn btn-secondary btn-sm" id="btn-loupe-prev" ${unplaced.length <= 1 ? 'disabled' : ''}>◀ Prev</button>
            <button class="btn btn-secondary btn-sm" id="btn-loupe-out">−</button>
            <span style="font-size:12px;font-weight:700;min-width:42px;">${Math.round(this.loupeZoom * 100)}%</span>
            <button class="btn btn-secondary btn-sm" id="btn-loupe-in">+</button>
            <button class="btn btn-secondary btn-sm" id="btn-loupe-next" ${unplaced.length <= 1 ? 'disabled' : ''}>Next ▶</button>
          </div>

          <div class="modal-actions">
            ${
              allowRotation
                ? `<button class="btn btn-secondary btn-full btn-sm" id="btn-loupe-rotate">
                     ${this.icon('rotate', 'xs')} Rotate Piece 180°
                   </button>`
                : ''
            }
            <button class="btn btn-primary btn-full" id="btn-loupe-pick">
              Select & Place on Board
            </button>
          </div>
        </div>
      </div>
    `;
  }

  private renderArchiveScreen(): string {
    const completedLetters = HISTORICAL_LETTERS.filter(
      (l) => getLevelProgress(this.state, l.id).completed
    );

    return `
      <h2 class="section-heading">Museum Archive (${completedLetters.length})</h2>
      <p class="section-sub">Your restored documents & stories.</p>
      ${
        completedLetters.length === 0
          ? `<div class="chapter-block" style="text-align:center;padding:24px 16px;">
               <div style="margin-bottom:8px;">${this.icon('nav-desk', 'xl')}</div>
               <div style="font-weight:700;margin-bottom:6px;">Your Archive Is Ready</div>
               <div style="font-size:12.5px;color:var(--text-muted);margin-bottom:14px;">Restore your first document to display it in full resolution here.</div>
               <button class="btn btn-primary btn-sm" data-nav="chapters">Browse Levels</button>
             </div>`
          : `<div class="archive-grid">
               ${completedLetters
                 .slice(0, 40)
                 .map((letter) => {
                   const prog = getLevelProgress(this.state, letter.id);
                   const url = this.getOrRenderLetterUrl(letter);
                   return `
                     <button class="archive-card" data-archive-id="${letter.id}">
                       <div class="archive-thumb">
                         <img src="${url}" alt="${this.esc(letter.title)}" />
                       </div>
                       <div style="font-size:12px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                         Lv.${letter.levelNumber} • ${this.esc(letter.title)}
                       </div>
                       <div style="font-size:11px;color:var(--text-muted);">
                         ★ ${prog.stars}/3 • ${this.esc(letter.year)}
                       </div>
                     </button>
                   `;
                 })
                 .join('')}
             </div>`
      }
    `;
  }

  private renderStudioScreen(): string {
    return `
      <h2 class="section-heading">Paper Creation & Shredder Studio</h2>
      <p class="section-sub">Pick a paper style, write, shred & rebuild.</p>

      <div class="chapter-block">
        <div class="form-group">
          <label class="form-label" for="studio-title">Document Title / Store / Headline</label>
          <input class="form-input" id="studio-title" maxlength="44" value="${this.esc(this.studioForm.title)}" />
        </div>
        <div class="form-group">
          <label class="form-label" for="studio-author">Author / Source</label>
          <input class="form-input" id="studio-author" maxlength="32" value="${this.esc(this.studioForm.author)}" />
        </div>
        <div class="form-group">
          <label class="form-label" for="studio-body">Content Lines (use new lines for list/receipt items)</label>
          <textarea class="form-textarea" id="studio-body" maxlength="340">${this.esc(this.studioForm.body)}</textarea>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div class="form-group">
            <label class="form-label" for="studio-paper">Paper Material</label>
            <select class="form-select" id="studio-paper">
              <option value="parchment" ${this.studioForm.paperStyle === 'parchment' ? 'selected' : ''}>Antique Parchment</option>
              <option value="receipt" ${this.studioForm.paperStyle === 'receipt' ? 'selected' : ''}>Thermal Store Receipt</option>
              <option value="shopping-list" ${this.studioForm.paperStyle === 'shopping-list' ? 'selected' : ''}>Yellow Notepad List</option>
              <option value="study-notes" ${this.studioForm.paperStyle === 'study-notes' ? 'selected' : ''}>Binder Study Notes</option>
              <option value="newspaper" ${this.studioForm.paperStyle === 'newspaper' ? 'selected' : ''}>Vintage Newsprint</option>
              <option value="modern-letter" ${this.studioForm.paperStyle === 'modern-letter' ? 'selected' : ''}>Modern Airmail Paper</option>
              <option value="victorian" ${this.studioForm.paperStyle === 'victorian' ? 'selected' : ''}>Victorian Cream</option>
              <option value="imperial" ${this.studioForm.paperStyle === 'imperial' ? 'selected' : ''}>Imperial Decree</option>
              <option value="notebook" ${this.studioForm.paperStyle === 'notebook' ? 'selected' : ''}>Field Notebook</option>
              <option value="telegram" ${this.studioForm.paperStyle === 'telegram' ? 'selected' : ''}>Archival Telegram</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="studio-cut">Shredder Cut</label>
            <select class="form-select" id="studio-cut">
              <option value="strip-4" ${this.studioForm.cutPreset === 'strip-4' ? 'selected' : ''}>4 Vertical Strips</option>
              <option value="strip-5" ${this.studioForm.cutPreset === 'strip-5' ? 'selected' : ''}>5 Vertical Strips</option>
              <option value="strip-6" ${this.studioForm.cutPreset === 'strip-6' ? 'selected' : ''}>6 Fine Strips</option>
              <option value="rotated-6" ${this.studioForm.cutPreset === 'rotated-6' ? 'selected' : ''}>6 Flipped (180°)</option>
              <option value="cross-3x2" ${this.studioForm.cutPreset === 'cross-3x2' ? 'selected' : ''}>3×2 Cross-Cut (6)</option>
              <option value="cross-4x3" ${this.studioForm.cutPreset === 'cross-4x3' ? 'selected' : ''}>4×3 Cross-Cut (12)</option>
            </select>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label" for="studio-challenge">Forensic Difficulty & Damage</label>
          <select class="form-select" id="studio-challenge">
            <option value="standard" ${this.studioForm.challengePreset === 'standard' ? 'selected' : ''}>Standard (Clean + Slot Numbers)</option>
            <option value="no-guides" ${this.studioForm.challengePreset === 'no-guides' ? 'selected' : ''}>Hard — No Slot Numbers (Blank Board)</option>
            <option value="burned-water" ${this.studioForm.challengePreset === 'burned-water' ? 'selected' : ''}>Forensic — 🔥 Burned & 💧 Water-Damaged</option>
            <option value="dirty-faded" ${this.studioForm.challengePreset === 'dirty-faded' ? 'selected' : ''}>Forensic — 🟤 Dirty & 🌫️ Faded Unreadable</option>
            <option value="master-missing" ${this.studioForm.challengePreset === 'master-missing' ? 'selected' : ''}>Master — 🕵️ Blind Start + All Damages + ❓ 1 Missing!</option>
          </select>
        </div>

        <button class="btn btn-primary btn-full" id="btn-create-and-shred">
          ${this.icon('studio-pen', 'sm')} Create Document & Feed Into Shredder
        </button>
      </div>
    `;
  }

  private renderShopScreen(): string {
    return `
      <h2 class="section-heading">Archivist Shop</h2>
      <p class="section-sub">Watch ads, spend coins, or unlock perks.</p>

      <div class="chapter-block">
        <div style="font-size:12px;font-weight:700;color:var(--gold);margin-bottom:10px;text-transform:uppercase;letter-spacing:0.08em;">
          Free Rewards (Opt-in Rewarded Ads)
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <button class="btn btn-ad btn-sm" id="shop-ad-heart">${this.icon('shop-ad', 'xs')} +1 Free Heart</button>
          <button class="btn btn-ad btn-sm" id="shop-ad-hint">${this.icon('shop-ad', 'xs')} +1 Free Hint</button>
        </div>
      </div>

      <div class="chapter-block">
        <div style="font-size:12px;font-weight:700;color:var(--gold);margin-bottom:10px;text-transform:uppercase;letter-spacing:0.08em;">
          Spend Earned Gold Coins (${this.icon('coin', 'xs')} ${this.state.coins})
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <button class="btn btn-secondary btn-sm" id="shop-coin-hint" ${this.state.coins < 20 ? 'disabled' : ''}>${this.icon('hint', 'xs')} +1 Hint (20)</button>
          <button class="btn btn-secondary btn-sm" id="shop-coin-hearts" ${this.state.coins < 90 ? 'disabled' : ''}>${this.icon('heart', 'xs')} Full Hearts (90)</button>
        </div>
      </div>

      <div style="font-size:12px;font-weight:700;color:var(--gold);margin:12px 0 8px;text-transform:uppercase;letter-spacing:0.08em;">
        Google Play Store Upgrades
      </div>

      ${SHOP_PRODUCTS.map((p) => {
        const owned =
          (p.id === 'remove_ads' && this.state.removeAds) ||
          (p.id === 'unlimited_lives' && this.state.unlimitedLives);
        return `
          <div class="shop-card ${p.badge ? 'featured' : ''}">
            ${p.badge ? `<span class="shop-badge">${p.badge}</span>` : ''}
            <div class="shop-icon">${this.icon(p.icon, 'lg')}</div>
            <div class="shop-info">
              <div class="shop-title">${this.esc(p.title)}</div>
              <div class="shop-sub">${this.esc(p.subtitle)}</div>
            </div>
            <button
              class="btn ${owned ? 'btn-secondary' : 'btn-primary'} btn-sm"
              data-buy-product="${p.id}"
              ${owned ? 'disabled' : ''}
            >
              ${owned ? 'Owned ✓' : this.esc(p.priceDisplay)}
            </button>
          </div>
        `;
      }).join('')}

      <div style="display:flex;gap:8px;margin-top:12px;">
        <button class="btn btn-secondary btn-sm" style="flex:1" id="btn-restore-purchases">Restore Purchases</button>
        <button class="btn btn-secondary btn-sm" style="flex:1" id="btn-privacy-settings">Privacy & Ads</button>
      </div>

      <div class="policy-footer">
        Purchases processed securely via Google Play Billing. Interstitial ads are never shown during active puzzle solving.
      </div>
    `;
  }

  // ==================== EVENT BINDING & DRAG ENGINE ====================

  private bindEvents(): void {
    this.root
      .querySelector('#btn-back-play')
      ?.addEventListener('click', () => this.navigate('chapters'));

    this.root
      .querySelector('#hud-hearts')
      ?.addEventListener('click', () => this.showHeartsInfoModal());

    this.root
      .querySelector('#hud-coins')
      ?.addEventListener('click', () => this.navigate('shop'));

    this.root
      .querySelector('#btn-audio-mode')
      ?.addEventListener('click', () => this.cycleAudioMode());

    this.root
      .querySelectorAll<HTMLElement>('[data-set-audio]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          const mode = btn.dataset.setAudio as BackgroundAudioMode;
          if (mode) this.setAudioMode(mode);
        });
      });

    this.root
      .querySelector('#btn-next-track')
      ?.addEventListener('click', () => {
        const title = soundEngine.nextMusicTrack();
        this.showToast(`Now Playing: ${title}`, 1800);
        this.render();
      });

    this.root
      .querySelector('#btn-toggle-theme')
      ?.addEventListener('click', () => this.toggleTheme());

    this.root
      .querySelector('#btn-toggle-sound')
      ?.addEventListener('click', () => {
        this.state.soundEnabled = !this.state.soundEnabled;
        soundEngine.soundEnabled = this.state.soundEnabled;
        savePlayerState(this.state);
        if (this.state.soundEnabled) soundEngine.playClick();
        this.render();
      });

    this.root.querySelectorAll<HTMLElement>('[data-nav]').forEach((el) => {
      el.addEventListener('click', () => {
        const target = el.dataset.nav as ScreenId;
        this.navigate(target);
      });
    });

    this.root
      .querySelector('#btn-play-next')
      ?.addEventListener('click', () => {
        if (this.state.savedSession) {
          this.resumeSavedSession(true);
          return;
        }
        soundEngine.playClick();
        this.startLetter(this.getNextCampaignLetter(), true);
      });

    this.root
      .querySelector('#btn-jump-level')
      ?.addEventListener('click', () => {
        const inp = this.root.querySelector<HTMLInputElement>('#jump-level-input');
        const num = Math.max(1, Math.min(HISTORICAL_LETTERS.length, Number(inp?.value || 1)));
        const target = HISTORICAL_LETTERS[num - 1];
        if (!target) return;
        if (!this.isLevelUnlocked(num)) {
          this.showToast(`Complete earlier levels to unlock Lv.${num}`);
          return;
        }
        this.selectedChapterId = target.chapter;
        soundEngine.playClick();
        this.startLetter(target, true);
      });

    // 400-level chapter & category filter chips
    this.root
      .querySelectorAll<HTMLElement>('[data-select-chapter]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          soundEngine.playClick();
          this.selectedChapterId = Number(btn.dataset.selectChapter);
          this.render();
        });
      });

    this.root
      .querySelectorAll<HTMLElement>('[data-select-cat]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          soundEngine.playClick();
          this.selectedCategory =
            (btn.dataset.selectCat as DocumentCategory | 'all') || 'all';
          this.render();
        });
      });

    this.root
      .querySelectorAll<HTMLElement>('[data-play-level]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.playLevel;
          if (this.state.savedSession && this.state.savedSession.letterId === id) {
            this.resumeSavedSession(true);
            return;
          }
          const letter = HISTORICAL_LETTERS.find((l) => l.id === id);
          if (letter) {
            soundEngine.playClick();
            this.startLetter(letter, true);
          }
        });
      });

    this.root
      .querySelectorAll<HTMLElement>('[data-archive-id]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          const letter = HISTORICAL_LETTERS.find(
            (l) => l.id === btn.dataset.archiveId
          );
          if (letter) {
            soundEngine.playClick();
            this.openArchiveViewer(letter);
          }
        });
      });

    this.root
      .querySelector('#btn-feed-shredder')
      ?.addEventListener('click', () => this.triggerShredding());

    this.root
      .querySelectorAll<HTMLElement>('[data-set-playmode]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          const mode = btn.dataset.setPlaymode as PlayBoardMode;
          if (mode) this.setPlayMode(mode);
        });
      });

    this.root
      .querySelector('#btn-toggle-playmode')
      ?.addEventListener('click', () => {
        this.setPlayMode(
          this.state.playMode === 'freeform' ? 'grid' : 'freeform'
        );
      });

    this.root
      .querySelector('#btn-scatter-desk')
      ?.addEventListener('click', () => this.scatterFreeformPieces());

    this.root
      .querySelector('#btn-check-board')
      ?.addEventListener('click', () => this.validateTentativeGridPieces());

    // Size & position Freeform Desk pieces proportionally to the mat!
    if (this.state.playMode === 'freeform' && this.activeGame?.phase === 'reconstruct') {
      this.layoutFreeformPieces();
    }

    // Bind On-Board tentative piece drag-to-swap (Grid Mode)
    this.root
      .querySelectorAll<HTMLElement>('[data-board-piece-id]')
      .forEach((slotEl) => {
        slotEl.addEventListener('pointerdown', (ev) => {
          const pid = slotEl.dataset.boardPieceId;
          if (pid) this.onPiecePointerDown(ev, slotEl, pid);
        });
      });

    // Bind Freeform Desk 60fps direct hand dragging
    this.root
      .querySelectorAll<HTMLElement>('[data-free-piece]')
      .forEach((el) => {
        el.addEventListener('pointerdown', (ev) =>
          this.onFreeformPointerDown(ev, el)
        );
      });

    this.root
      .querySelector('#btn-board-zoom')
      ?.addEventListener('click', () => {
        soundEngine.playClick();
        this.boardZoomed = !this.boardZoomed;
        this.render();
      });

    this.root
      .querySelector('#btn-loupe-selected')
      ?.addEventListener('click', () => {
        if (!this.activeGame?.selectedPieceId) return;
        soundEngine.playClick();
        this.loupePieceId = this.activeGame.selectedPieceId;
        this.loupeZoom = 1.6;
        this.render();
      });

    this.root
      .querySelector('#btn-open-all-pieces')
      ?.addEventListener('click', () => {
        soundEngine.playClick();
        this.showAllPiecesGrid = true;
        this.render();
      });

    this.root
      .querySelector('#btn-close-all-pieces')
      ?.addEventListener('click', () => {
        soundEngine.playClick();
        this.showAllPiecesGrid = false;
        this.render();
      });

    this.root
      .querySelectorAll<HTMLElement>('[data-grid-select]')
      .forEach((card) => {
        card.addEventListener('click', () => {
          const pid = card.dataset.gridSelect;
          if (!pid || !this.activeGame) return;
          soundEngine.playPickup();
          this.activeGame.selectedPieceId = pid;
          this.showAllPiecesGrid = false;
          this.render();
        });
      });

    this.root
      .querySelectorAll<HTMLElement>('[data-grid-zoom]')
      .forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const pid = btn.dataset.gridZoom;
          if (!pid) return;
          soundEngine.playClick();
          this.loupePieceId = pid;
          this.loupeZoom = 1.6;
          this.render();
        });
      });

    this.root
      .querySelectorAll<HTMLElement>('[data-grid-rotate]')
      .forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const pid = btn.dataset.gridRotate;
          if (pid) this.rotatePiece(pid);
        });
      });

    // HD Loupe Zoom modal bindings
    this.root
      .querySelector('#btn-close-loupe')
      ?.addEventListener('click', () => {
        soundEngine.playClick();
        this.loupePieceId = null;
        this.render();
      });

    this.root
      .querySelector('#btn-loupe-in')
      ?.addEventListener('click', () => {
        soundEngine.playClick();
        this.loupeZoom = Math.min(3.2, Number((this.loupeZoom + 0.45).toFixed(2)));
        this.render();
      });

    this.root
      .querySelector('#btn-loupe-out')
      ?.addEventListener('click', () => {
        soundEngine.playClick();
        this.loupeZoom = Math.max(0.9, Number((this.loupeZoom - 0.45).toFixed(2)));
        this.render();
      });

    const stepLoupe = (delta: number) => {
      if (!this.activeGame || !this.loupePieceId) return;
      const unplaced = this.activeGame.pieces.filter(
        (p) => !p.placed && !p.isMissing
      );
      if (unplaced.length <= 1) return;
      const cur = unplaced.findIndex((p) => p.id === this.loupePieceId);
      const nextIdx = (cur + delta + unplaced.length) % unplaced.length;
      soundEngine.playClick();
      this.loupePieceId = unplaced[nextIdx].id;
      this.render();
    };

    this.root
      .querySelector('#btn-loupe-prev')
      ?.addEventListener('click', () => stepLoupe(-1));

    this.root
      .querySelector('#btn-loupe-next')
      ?.addEventListener('click', () => stepLoupe(1));

    this.root
      .querySelector('#btn-loupe-rotate')
      ?.addEventListener('click', () => {
        if (this.loupePieceId) this.rotatePiece(this.loupePieceId);
      });

    this.root
      .querySelector('#btn-loupe-pick')
      ?.addEventListener('click', () => {
        if (!this.activeGame || !this.loupePieceId) return;
        soundEngine.playPickup();
        this.activeGame.selectedPieceId = this.loupePieceId;
        this.loupePieceId = null;
        this.showAllPiecesGrid = false;
        this.render();
      });

    this.root
      .querySelector('#btn-rotate-selected')
      ?.addEventListener('click', () => {
        if (this.activeGame?.selectedPieceId) {
          this.rotatePiece(this.activeGame.selectedPieceId);
        }
      });

    this.root
      .querySelector('#btn-peek')
      ?.addEventListener('click', () => this.triggerPeek());

    this.root
      .querySelector('#btn-hint')
      ?.addEventListener('click', () => this.useHint());

    this.root.querySelectorAll<HTMLElement>('[data-slot]').forEach((slotEl) => {
      slotEl.addEventListener('click', () => {
        if (!this.activeGame?.selectedPieceId) return;
        const idx = Number(slotEl.dataset.slot);
        this.attemptPlacePiece(this.activeGame.selectedPieceId, idx);
      });
    });

    this.root
      .querySelectorAll<HTMLElement>('[data-rotate-id]')
      .forEach((btn) => {
        btn.addEventListener('pointerdown', (e) => e.stopPropagation());
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const pid = btn.dataset.rotateId;
          if (pid) this.rotatePiece(pid);
        });
      });

    this.root
      .querySelectorAll<HTMLElement>('[data-piece-id]')
      .forEach((pieceEl) => {
        pieceEl.addEventListener('pointerdown', (ev) =>
          this.onPiecePointerDown(ev, pieceEl)
        );
      });

    this.root
      .querySelector('#btn-create-and-shred')
      ?.addEventListener('click', () => this.launchCustomLetter());

    this.root
      .querySelector('#shop-ad-heart')
      ?.addEventListener('click', () => {
        this.runRewardedAd('extra_life', () => {
          this.state.lives = Math.min(this.state.maxLives, this.state.lives + 1);
          savePlayerState(this.state);
          this.showToast('+1 Free Heart earned!');
          this.render();
        });
      });

    this.root
      .querySelector('#shop-ad-hint')
      ?.addEventListener('click', () => {
        this.runRewardedAd('free_hint', () => {
          this.state.hints += 1;
          savePlayerState(this.state);
          this.showToast('+1 Free Hint earned!');
          this.render();
        });
      });

    this.root
      .querySelector('#shop-coin-hint')
      ?.addEventListener('click', () => {
        if (this.state.coins < 20) return;
        this.state.coins -= 20;
        this.state.hints += 1;
        soundEngine.playSnap(2);
        savePlayerState(this.state);
        this.showToast('+1 Hint purchased!');
        this.render();
      });

    this.root
      .querySelector('#shop-coin-hearts')
      ?.addEventListener('click', () => {
        if (this.state.coins < 90) return;
        this.state.coins -= 90;
        this.state.lives = this.state.maxLives;
        soundEngine.playSnap(4);
        savePlayerState(this.state);
        this.showToast('Hearts refilled to 5/5!');
        this.render();
      });

    this.root
      .querySelectorAll<HTMLElement>('[data-buy-product]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          const prod = SHOP_PRODUCTS.find(
            (p) => p.id === btn.dataset.buyProduct
          );
          if (prod) this.handleShopPurchase(prod);
        });
      });

    this.root
      .querySelector('#btn-restore-purchases')
      ?.addEventListener('click', async () => {
        soundEngine.playClick();
        const skus = await monetizationService.restorePurchases();
        if (skus.includes('com.shreddedhistory.remove_ads') || skus.includes('com.shreddedhistory.archivist_bundle')) {
          this.state.removeAds = true;
        }
        if (skus.includes('com.shreddedhistory.archivist_bundle')) {
          this.state.unlimitedLives = true;
          this.state.lives = this.state.maxLives;
        }
        if (skus.includes('com.shreddedhistory.unlimited_lives')) {
          this.state.unlimitedLives = true;
          this.state.lives = this.state.maxLives;
        }
        savePlayerState(this.state);
        this.showToast(
          skus.length > 0
            ? `Restored ${skus.length} Google Play purchase(s) ✓`
            : 'Google Play purchase records synced ✓'
        );
        this.render();
      });

    this.root
      .querySelector('#btn-privacy-settings')
      ?.addEventListener('click', () => {
        soundEngine.playClick();
        this.showPrivacyPolicyModal();
      });

    this.root
      .querySelectorAll<HTMLElement>('[data-modal-action]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          const action = btn.dataset.modalAction;
          if (action && this.modalHandlers[action]) {
            soundEngine.playClick();
            this.modalHandlers[action]();
          }
        });
      });

    this.root.querySelector('#letter-viewer-image')?.addEventListener('click', () => {
      const details = this.root.querySelector<HTMLElement>('#letter-viewer-details');
      if (details) details.hidden = !details.hidden;
    });
  }

  private launchCustomLetter(): void {
    const titleEl = this.root.querySelector<HTMLInputElement>('#studio-title');
    const authorEl =
      this.root.querySelector<HTMLInputElement>('#studio-author');
    const bodyEl =
      this.root.querySelector<HTMLTextAreaElement>('#studio-body');
    const paperEl =
      this.root.querySelector<HTMLSelectElement>('#studio-paper');
    const cutEl = this.root.querySelector<HTMLSelectElement>('#studio-cut');
    const challengeEl =
      this.root.querySelector<HTMLSelectElement>('#studio-challenge');

    const title = titleEl?.value.trim() || 'Secret Archival Note';
    const author = authorEl?.value.trim() || 'The Archivist';
    const body =
      bodyEl?.value.trim() ||
      'A custom document created in the Shredded History Studio.';
    const paperStyle = (paperEl?.value as PaperStyle) || 'parchment';
    const cutPreset =
      (cutEl?.value as typeof this.studioForm.cutPreset) || 'strip-5';
    const challengePreset =
      (challengeEl?.value as typeof this.studioForm.challengePreset) ||
      'standard';

    this.studioForm = {
      title,
      author,
      body,
      paperStyle,
      cutPreset,
      challengePreset,
    };

    const baseCut =
      cutPreset === 'strip-4'
        ? { mode: 'strip' as const, cols: 4, rows: 1, allowRotation: false, maxMistakes: 3, previewSeconds: 3 }
        : cutPreset === 'strip-5'
        ? { mode: 'strip' as const, cols: 5, rows: 1, allowRotation: false, maxMistakes: 3, previewSeconds: 3 }
        : cutPreset === 'strip-6'
        ? { mode: 'strip' as const, cols: 6, rows: 1, allowRotation: false, maxMistakes: 3, previewSeconds: 3 }
        : cutPreset === 'rotated-6'
        ? { mode: 'rotated-strip' as const, cols: 6, rows: 1, allowRotation: true, maxMistakes: 3, previewSeconds: 3 }
        : cutPreset === 'cross-3x2'
        ? { mode: 'cross-cut' as const, cols: 3, rows: 2, allowRotation: false, maxMistakes: 3, previewSeconds: 3 }
        : { mode: 'cross-cut' as const, cols: 4, rows: 3, allowRotation: true, maxMistakes: 4, previewSeconds: 3.5 };

    const challengeExtras =
      challengePreset === 'no-guides'
        ? { hideSlotNumbers: true }
        : challengePreset === 'burned-water'
        ? { hideSlotNumbers: true, damages: ['burned', 'water'] as DamageEffect[] }
        : challengePreset === 'dirty-faded'
        ? { hideSlotNumbers: true, damages: ['dirty', 'faded'] as DamageEffect[] }
        : challengePreset === 'master-missing'
        ? {
            hideSlotNumbers: true,
            skipIntactPreview: true,
            damages: ['burned', 'water', 'dirty', 'faded'] as DamageEffect[],
            missingCount: 1,
          }
        : {};

    const shredConfig = { ...baseCut, ...challengeExtras };

    const category: DocumentCategory =
      paperStyle === 'receipt' ||
      paperStyle === 'shopping-list' ||
      paperStyle === 'study-notes' ||
      paperStyle === 'newspaper' ||
      paperStyle === 'modern-letter'
        ? paperStyle
        : 'historical';

    const lines = body.split(/\n+/).filter(Boolean);

    const customLetter: HistoricalLetter = {
      id: `custom-${Date.now()}`,
      levelNumber: 401,
      chapter: 0,
      chapterTitle: 'Custom Studio',
      category,
      title,
      author,
      recipient: 'Future Reader',
      year: String(new Date().getFullYear()),
      location: 'Archivist Studio',
      paperStyle,
      sealColor: '#8f2424',
      sealInitial: author[0] || 'A',
      stampText: 'CUSTOM',
      ornament: 'quill',
      headerLine: 'CUSTOM STUDIO • ORIGINAL DOCUMENT',
      salutation: 'Dear Reader,',
      paragraphs: lines,
      closing: 'Sealed & preserved by,',
      signature: author,
      shredConfig,
      historicalFact:
        'You authored and reconstructed this custom document in the Shredded History Paper Studio!',
      publicDomainNote: 'Original User Creation — Stored locally only.',
      isCustom: true,
    };

    soundEngine.playClick();
    this.startLetter(customLetter, false);
  }

  private layoutFreeformPieces(): void {
    const game = this.activeGame;
    const matEl = this.root.querySelector<HTMLElement>('#freeform-mat');
    const canvasEl = this.root.querySelector<HTMLElement>('#freeform-canvas');
    if (!game || !matEl || !canvasEl) return;

    const matW = matEl.offsetWidth;
    const matH = matEl.offsetHeight;
    const matLeft = matEl.offsetLeft - matW / 2;
    const matTop = matEl.offsetTop - matH / 2;

    this.root
      .querySelectorAll<HTMLElement>('[data-free-piece]')
      .forEach((el) => {
        const p = game.pieces.find((x) => x.id === el.dataset.freePiece);
        if (!p) return;
        const pw = Math.max(24, Math.round(p.wFrac * matW));
        const ph = Math.max(24, Math.round(p.hFrac * matH));
        el.style.width = `${pw}px`;
        el.style.height = `${ph}px`;

        if (p.placed) {
          const exactX = matLeft + (p.xFrac + p.wFrac / 2) * matW;
          const exactY = matTop + (p.yFrac + p.hFrac / 2) * matH;
          el.style.left = `${exactX}px`;
          el.style.top = `${exactY}px`;
        }
      });
  }

  private onFreeformPointerDown(ev: PointerEvent, el: HTMLElement): void {
    const game = this.activeGame;
    if (!game || game.phase !== 'reconstruct') return;
    const pid = el.dataset.freePiece;
    if (!pid) return;
    const piece = game.pieces.find((p) => p.id === pid);
    if (!piece || piece.placed || piece.isMissing) return;

    ev.stopPropagation();
    soundEngine.playPickup();
    game.selectedPieceId = pid;
    piece.zIndex = ++this.topFreeformZ;
    el.style.zIndex = String(piece.zIndex);
    el.classList.add('dragging');

    const canvasEl = this.root.querySelector<HTMLElement>('#freeform-canvas');
    const matEl = this.root.querySelector<HTMLElement>('#freeform-mat');
    if (!canvasEl || !matEl) return;

    const canvasRect = canvasEl.getBoundingClientRect();
    const startRect = el.getBoundingClientRect();
    const offsetX = ev.clientX - (startRect.left + startRect.width / 2);
    const offsetY = ev.clientY - (startRect.top + startRect.height / 2);
    let moved = false;

    const onMove = (mEv: PointerEvent) => {
      moved = true;
      const cRect = canvasEl.getBoundingClientRect();
      const cx = mEv.clientX - offsetX - cRect.left;
      const cy = mEv.clientY - offsetY - cRect.top;
      const clampedX = Math.max(18, Math.min(cRect.width - 18, cx));
      const clampedY = Math.max(18, Math.min(cRect.height - 18, cy));
      piece.deskX = (clampedX / cRect.width) * 100;
      piece.deskY = (clampedY / cRect.height) * 100;
      el.style.left = `${piece.deskX.toFixed(2)}%`;
      el.style.top = `${piece.deskY.toFixed(2)}%`;
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      el.classList.remove('dragging');

      // Check magnetic snap against true target position on the Restoration Mat!
      const cRect = canvasEl.getBoundingClientRect();
      const mRect = matEl.getBoundingClientRect();
      const pieceCenterX = cRect.left + (piece.deskX / 100) * cRect.width;
      const pieceCenterY = cRect.top + (piece.deskY / 100) * cRect.height;
      const targetX = mRect.left + (piece.xFrac + piece.wFrac / 2) * mRect.width;
      const targetY = mRect.top + (piece.yFrac + piece.hFrac / 2) * mRect.height;

      const dist = Math.hypot(pieceCenterX - targetX, pieceCenterY - targetY);
      const snapRadius = Math.max(26, Math.min(44, mRect.width * 0.14));
      const droppedOnMat =
        pieceCenterX >= mRect.left && pieceCenterX <= mRect.right &&
        pieceCenterY >= mRect.top && pieceCenterY <= mRect.bottom;

      if (moved && droppedOnMat && dist > snapRadius) {
        piece.wrongPlacement = true;
        game.mistakes = Math.min(game.maxMistakes, game.mistakes + 1);
        game.combo = 0;
        soundEngine.playWrong();
        this.persistActiveSession();
        this.render();
        if (game.mistakes >= game.maxMistakes) {
          this.showSecondChanceModal();
        } else {
          this.showToast(`Wrong spot · ${game.maxMistakes - game.mistakes} tries left`);
        }
        return;
      }

      if (moved && dist <= snapRadius) {
        if (piece.rotation !== 0) {
          soundEngine.playWrong();
          game.mistakes = Math.min(game.maxMistakes, game.mistakes + 1);
          piece.wrongPlacement = true;
          this.persistActiveSession();
          this.showToast('Upside down! Tap 180° to flip.');
          this.render();
          if (game.mistakes >= game.maxMistakes) this.showSecondChanceModal();
          return;
        }
        piece.wrongPlacement = false;
        piece.placed = true;
        piece.currentSlot = piece.slotIndex;
        game.combo += 1;
        game.lastSnappedSlot = piece.slotIndex;
        this.state.stats.totalShredsPlaced += 1;
        soundEngine.playSnap(game.combo - 1);

        const nextP = game.pieces.find((p) => !p.placed && !p.isMissing);
        game.selectedPieceId = nextP?.id ?? null;

        this.render();
        window.setTimeout(() => {
          if (this.activeGame) {
            this.activeGame.lastSnappedSlot = null;
            this.render();
          }
        }, 1000);

        if (game.pieces.every((p) => p.placed || p.isMissing)) {
          this.handleVictory();
        } else {
          this.persistActiveSession();
        }
        return;
      }

      // Stays cleanly where dropped on the desk for free hand sorting!
      if (!moved && canvasRect.width > 0) {
        this.render();
      } else {
        this.render();
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  private onPiecePointerDown(
    ev: PointerEvent,
    pieceEl: HTMLElement,
    explicitPieceId?: string
  ): void {
    const game = this.activeGame;
    if (!game || game.phase !== 'reconstruct') return;

    const pieceId = explicitPieceId ?? pieceEl.dataset.pieceId;
    if (!pieceId) return;
    const piece = game.pieces.find((p) => p.id === pieceId);
    if (!piece || piece.placed) return;

    soundEngine.playPickup();
    game.selectedPieceId = pieceId;

    this.dragState = {
      pieceId,
      ghostEl: null,
      startX: ev.clientX,
      startY: ev.clientY,
      moved: false,
      hoveredSlot: null,
    };

    const onMove = (moveEv: PointerEvent) => {
      if (!this.dragState) return;
      const dx = moveEv.clientX - this.dragState.startX;
      const dy = moveEv.clientY - this.dragState.startY;

      if (!this.dragState.moved && Math.hypot(dx, dy) > 8) {
        this.dragState.moved = true;
        const boardEl = this.root.querySelector<HTMLElement>('#restoration-board');
        const bRect = boardEl?.getBoundingClientRect();
        const w = bRect ? Math.max(36, Math.round(piece.wFrac * bRect.width)) : 64;
        const h = bRect ? Math.max(36, Math.round(piece.hFrac * bRect.height)) : 160;

        const ghost = document.createElement('div');
        ghost.className = 'drag-ghost';
        ghost.style.width = `${w}px`;
        ghost.style.height = `${h}px`;
        ghost.innerHTML = `<img src="${piece.dataUrl}" style="transform: rotate(${piece.rotation}deg)" />`;
        document.body.appendChild(ghost);
        this.dragState.ghostEl = ghost;
      }

      if (this.dragState.ghostEl) {
        this.dragState.ghostEl.style.left = `${moveEv.clientX}px`;
        this.dragState.ghostEl.style.top = `${moveEv.clientY}px`;

        const slots = this.root.querySelectorAll<HTMLElement>('.board-slot');
        let found: number | null = null;
        slots.forEach((s) => {
          const r = s.getBoundingClientRect();
          const inside =
            moveEv.clientX >= r.left &&
            moveEv.clientX <= r.right &&
            moveEv.clientY >= r.top &&
            moveEv.clientY <= r.bottom;
          if (inside && !s.classList.contains('filled')) {
            found = Number(s.dataset.slot);
            s.classList.add('hover-target');
          } else {
            s.classList.remove('hover-target');
          }
        });
        this.dragState.hoveredSlot = found;
      }
    };

    const onUp = (upEv: PointerEvent) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);

      const ds = this.dragState;
      this.dragState = null;

      this.root
        .querySelectorAll('.board-slot.hover-target')
        .forEach((el) => el.classList.remove('hover-target'));

      if (ds?.ghostEl) {
        ds.ghostEl.remove();
      }

      if (ds?.moved) {
        if (ds.hoveredSlot !== null) {
          this.placeOrSwapOnGrid(ds.pieceId, ds.hoveredSlot);
          return;
        }
        // Check if dragged from board back down into tray!
        const trayEl = this.root.querySelector<HTMLElement>('#tray-drop-zone');
        if (trayEl && piece.currentSlot !== null) {
          const tr = trayEl.getBoundingClientRect();
          if (upEv.clientY >= tr.top - 10) {
            piece.currentSlot = null;
            soundEngine.playPickup();
            this.persistActiveSession();
            this.render();
            return;
          }
        }
      }
      this.render();
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }
}

const appRoot = document.getElementById('app');
if (appRoot) {
  const gameApp = new ShreddedHistoryApp(appRoot);
  gameApp.init();
}


