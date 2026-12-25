import '@fontsource/cinzel/latin-600.css';
import '@fontsource/cinzel/latin-700.css';
import '@fontsource/cinzel/latin-800.css';
import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/latin-600.css';
import '@fontsource/cormorant-garamond/latin-700.css';
import '@fontsource/cormorant-garamond/latin-500-italic.css';
import '@fontsource/cormorant-garamond/latin-600-italic.css';
import '@fontsource/cormorant-garamond/latin-700-italic.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/inter/latin-800.css';
import '@fontsource/special-elite/latin-400.css';
import '@fontsource/dancing-script/latin-600.css';
import '@fontsource/dancing-script/latin-700.css';
import './styles.css';
import './styles-v11.css';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import {
  CATEGORY_LABELS,
  CHAPTERS,
  HISTORICAL_LETTERS,
  pictureToLetter,
} from './data/letters';
import { COLLECTIONS, Collection, PICTURE_DOCS } from './data/newDocs';
import {
  renderLetterToCanvas,
  shredLetterCanvas,
} from './engine/letterRenderer';
import { soundEngine } from './engine/soundEngine';
import {
  monetizationService,
  SHOP_PRODUCTS,
  visibleProducts,
} from './services/monetization';
import {
  applyLifeRegen,
  ECONOMY,
  getLevelProgress,
  getNextLifeCountdown,
  loadPlayerState,
  localDayKey,
  maxCompletedLevel,
  progressKey,
  savePlayerState,
} from './services/storage';
import {
  BackgroundAudioMode,
  DamageEffect,
  DocumentCategory,
  HistoricalLetter,
  MatId,
  PaperStyle,
  PlayBoardMode,
  PlayerState,
  RewardType,
  SavedGameSession,
  ScreenId,
  ShopProduct,
  ShredConfig,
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
  hintsUsed: number;
  continuesUsed: number;
  removedDecoyIds: string[];
}

const DESK_FOR: Record<DocumentCategory, string> = {
  historical: 'historical',
  receipt: 'receipt',
  'shopping-list': 'shopping-list',
  'study-notes': 'study-notes',
  newspaper: 'newspaper',
  'modern-letter': 'modern-letter',
  photograph: 'historical',
  map: 'historical',
  poster: 'receipt',
  blueprint: 'study-notes',
  music: 'newspaper',
};

const TOOLS: Record<string, { icon: string; title: string; text: string }> = {
  grid: { icon: 'grid', title: 'Cut both ways', text: 'This shredder cuts across as well as down. Look for corners first, then match the lines.' },
  flip: { icon: 'rotate', title: 'Upside down', text: 'Some pieces came out upside down. Tap a piece, then 180° to turn it before you place it.' },
  stray: { icon: 'stray', title: 'Strays in the pile', text: 'Pieces from another paper got mixed in. They fit nowhere, so leave them in the tray.' },
  damage: { icon: 'dmg-burned', title: 'Damaged paper', text: 'Fire, water and dirt hide part of the picture. Use the edges you can still read.' },
  blind: { icon: 'dmg-blind', title: 'Already shredded', text: 'Nobody saw this one whole. There is no preview, so read the pieces before you place them.' },
  lost: { icon: 'lost', title: 'A piece is gone', text: 'One piece never came out of the machine. Finish the rest and leave its place empty.' },
};

const MATS: Array<{ id: MatId; name: string; price: number }> = [
  { id: 'classic', name: 'Archive felt', price: 0 },
  { id: 'walnut', name: 'Walnut', price: 300 },
  { id: 'velvet', name: 'Red velvet', price: 500 },
  { id: 'slate', name: 'Slate', price: 500 },
  { id: 'linen', name: 'Linen', price: 700 },
  { id: 'midnight', name: 'Night sky', price: 900 },
  { id: 'brass', name: 'Brass plate', price: 1500 },
];

/** Daily letters rotate through seven cuts, one per weekday (Sunday first). */
const DAILY_CUTS: ShredConfig[] = [
  { mode: 'cross-cut', cols: 3, rows: 3, allowRotation: false, maxMistakes: 4, previewSeconds: 3, hideSlotNumbers: true },
  { mode: 'strip', cols: 7, rows: 1, allowRotation: false, maxMistakes: 4, previewSeconds: 3, hideSlotNumbers: true },
  { mode: 'cross-cut', cols: 4, rows: 2, allowRotation: false, maxMistakes: 4, previewSeconds: 3, hideSlotNumbers: true, decoyCount: 2 },
  { mode: 'rotated-strip', cols: 7, rows: 1, allowRotation: true, maxMistakes: 4, previewSeconds: 3, hideSlotNumbers: true },
  { mode: 'cross-cut', cols: 3, rows: 3, allowRotation: false, maxMistakes: 4, previewSeconds: 0, hideSlotNumbers: true, skipIntactPreview: true },
  { mode: 'cross-cut', cols: 4, rows: 3, allowRotation: false, maxMistakes: 5, previewSeconds: 3, hideSlotNumbers: true, tier: 'tough' },
  { mode: 'cross-cut', cols: 4, rows: 4, allowRotation: false, maxMistakes: 6, previewSeconds: 3, hideSlotNumbers: true, tier: 'expert' },
];

class ShreddedHistoryApp {
  private root: HTMLElement;
  private state!: PlayerState;
  private screen: ScreenId = 'home';
  private activeGame: ActiveGame | null = null;
  private letterPreviewCache = new Map<string, string>();
  private docImages = new Map<string, Promise<HTMLImageElement | null>>();
  private toastEl: HTMLElement | null = null;
  private toastTimer: number | null = null;
  private modalHtml: string | null = null;
  private modalHandlers: Record<string, () => void> = {};
  /** true while the player must choose a button (Back does not close it) */
  private modalLocked = false;
  private opening = false;
  private archiveShown = 24;
  private firstLevelOf = new Map<string, number>();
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
      case 'photograph':
        return 'doc-photo';
      case 'map':
        return 'doc-map';
      case 'poster':
        return 'doc-poster';
      case 'blueprint':
        return 'doc-plan';
      case 'music':
        return 'doc-music';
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

    HISTORICAL_LETTERS.forEach((l) => {
      if (l.docKey && !this.firstLevelOf.has(l.docKey)) this.firstLevelOf.set(l.docKey, l.levelNumber);
    });

    // Canvas text needs its fonts loaded up front, or the first papers draw in a fallback face.
    if (document.fonts) {
      const faces = ['700 20px Cinzel', '800 20px Cinzel', '600 20px "Cormorant Garamond"', '700 20px "Cormorant Garamond"', 'italic 600 20px "Cormorant Garamond"', 'italic 700 20px "Cormorant Garamond"', '400 20px "Special Elite"', '600 20px "Dancing Script"', '700 20px "Dancing Script"', '500 20px Inter', '700 20px Inter'];
      await Promise.race([
        Promise.all(faces.map((f) => document.fonts.load(f))),
        new Promise((resolve) => setTimeout(resolve, 900)),
      ]);
    }

    // Ads, consent and prices load behind the splash screen instead of blocking it.
    void monetizationService.initialize().then(async () => {
      this.applyEntitlements(await monetizationService.ownedSkus());
      if (this.screen === 'shop') this.render();
    });

    // Flush active level progress whenever app goes to background or tab closes
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (this.activeGame) this.persistActiveSession();
        soundEngine.pauseForBackground();
      } else {
        soundEngine.resumeFromBackground();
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
          if (!this.modalLocked) this.closeModal();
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
        this.renderWhenIdle();
      }
    }, 15000);
    window.setInterval(() => this.tickHeartTimer(), 1000);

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
    if (this.isSolved(game)) {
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
      hintsUsed: game.hintsUsed,
      continuesUsed: game.continuesUsed,
      removedDecoyIds: game.removedDecoyIds,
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
    void this.finishResume(session, letter);
    return true;
  }

  private async finishResume(session: SavedGameSession, letter: HistoricalLetter): Promise<void> {
    if (this.opening) return;
    this.opening = true;
    const { canvas, url: intactDataUrl } = await this.loadSource(letter);
    const pieces = shredLetterCanvas(canvas, letter.shredConfig, session.shredSeed);
    const gone = new Set(session.removedDecoyIds ?? []);
    pieces.push(...(await this.makeStrays(letter, session.shredSeed)).filter((p) => !gone.has(p.id)));
    this.opening = false;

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
      hintsUsed: session.hintsUsed ?? 0,
      continuesUsed: session.continuesUsed ?? 0,
      removedDecoyIds: session.removedDecoyIds ?? [],
    };

    if (!letter.isCustom) {
      this.selectedChapterId = letter.chapter;
    }
    soundEngine.setAmbienceScene(letter.category);
    this.screen = 'play';
    const restoredCount = session.placedSlotIndices.length;
    this.showToast(
      restoredCount > 0
        ? `Welcome back. ${restoredCount} pieces already placed.`
        : 'Welcome back.',
      1800
    );
    this.render();
    if (this.activeGame && this.activeGame.mistakes >= this.activeGame.maxMistakes) {
      this.showSecondChanceModal();
    }
  }

  // ---------- helpers ----------

  private deskDrag = false;

  /** Timers use this: redrawing during a drag would tear the piece out of the player's hand. */
  private renderWhenIdle(): void {
    if (this.dragState || this.deskDrag) {
      window.setTimeout(() => this.renderWhenIdle(), 250);
      return;
    }
    this.render();
  }

  private clearSnapGlow(): void {
    const game = this.activeGame;
    window.setTimeout(() => {
      if (!game || this.activeGame !== game) return;
      game.lastSnappedSlot = null;
      this.root.querySelectorAll('.just-snapped').forEach((el) => el.classList.remove('just-snapped'));
    }, 1000);
  }

  private isSolved(game: ActiveGame): boolean {
    return game.pieces.every((p) => p.placed || p.isMissing || p.isDecoy);
  }

  /** Papers that belong to this puzzle and can be placed. */
  private realPieces(game: ActiveGame): ShredPiece[] {
    return game.pieces.filter((p) => !p.isMissing && !p.isDecoy);
  }

  private levelLabel(letter: HistoricalLetter): string {
    if (letter.dailyDate) return 'Daily letter';
    return letter.isCustom ? 'Your paper' : `Level ${letter.levelNumber}`;
  }

  private loadImage(src: string): Promise<HTMLImageElement | null> {
    let pending = this.docImages.get(src);
    if (!pending) {
      pending = new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
      });
      this.docImages.set(src, pending);
      if (this.docImages.size > 12) {
        const first = this.docImages.keys().next().value;
        if (first) this.docImages.delete(first);
      }
    }
    return pending;
  }

  /** The intact document as a canvas to cut and a URL to show. */
  private async loadSource(letter: HistoricalLetter): Promise<{ canvas: HTMLCanvasElement; url: string }> {
    if (letter.imageSrc) {
      const img = await this.loadImage(letter.imageSrc);
      if (img) {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        canvas.getContext('2d')!.drawImage(img, 0, 0);
        return { canvas, url: letter.imageSrc };
      }
    }
    const canvas = renderLetterToCanvas(letter);
    return { canvas, url: canvas.toDataURL('image/webp', 0.92) };
  }

  /** Pieces from a different paper of the same kind, cut the same way. */
  private async makeStrays(letter: HistoricalLetter, seed: string): Promise<ShredPiece[]> {
    const count = letter.shredConfig.decoyCount ?? 0;
    if (count === 0) return [];
    let h = 7;
    for (const ch of seed) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0;
    const others = HISTORICAL_LETTERS.filter(
      (l) => l.category === letter.category && l.docKey !== letter.docKey
    );
    const pick = others[h % others.length];
    if (!pick) return [];
    const { canvas } = await this.loadSource(pick);
    const cut = shredLetterCanvas(
      canvas,
      { ...letter.shredConfig, missingCount: 0 },
      seed
    );
    return cut.slice(0, count).map((p, i) => ({
      ...p,
      id: `stray-${i}`,
      slotIndex: -1 - i,
      isDecoy: true,
      deskX: 12 + ((i * 37 + (h % 20)) % 76),
      deskY: i % 2 ? 90 : 10,
      zIndex: 40 + i,
    }));
  }

  private applyEntitlements(skus: string[]): void {
    if (skus.length === 0) return;
    const has = (id: string) => skus.includes(`com.shreddedhistory.${id}`);
    if (has('remove_ads') || has('archivist_bundle')) this.state.removeAds = true;
    if (has('unlimited_lives') || has('archivist_bundle')) {
      this.state.unlimitedLives = true;
      this.state.lives = this.state.maxLives;
    }
    if (has('starter_pack')) this.state.boughtStarter = true;
    void savePlayerState(this.state);
  }

  private tickHeartTimer(): void {
    const el = this.root.querySelector<HTMLElement>('#heart-timer');
    if (el) el.textContent = getNextLifeCountdown(this.state) ?? '';
  }

  // ---------- daily letter ----------

  private dailyLetter(): HistoricalLetter {
    const date = localDayKey();
    let h = 11;
    for (const ch of date) h = (Math.imul(h, 131) + ch.charCodeAt(0)) >>> 0;
    const doc = PICTURE_DOCS[h % PICTURE_DOCS.length];
    const cut = DAILY_CUTS[new Date().getDay()];
    return {
      ...pictureToLetter(doc, 0, CHAPTERS[0], cut),
      id: `daily-${date}`,
      dailyDate: date,
      isCustom: true,
    };
  }

  private dailyDone(): boolean {
    return this.state.daily.lastDone === localDayKey();
  }

  private currentStreak(): number {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const y = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const { lastDone, streak } = this.state.daily;
    return lastDone === localDayKey() || lastDone === y ? streak : 0;
  }

  // ---------- museum ----------

  private ownedDocs(): Set<string> {
    const owned = new Set<string>();
    for (const l of HISTORICAL_LETTERS) {
      if (l.docKey && getLevelProgress(this.state, l.id).completed) owned.add(l.docKey);
    }
    return owned;
  }

  private collectionProgress(c: Collection, owned = this.ownedDocs()): number {
    return c.docs.filter((d) => owned.has(d)).length;
  }

  private claimCollection(id: string): void {
    const c = COLLECTIONS.find((x) => x.id === id);
    if (!c || this.state.claimedCollections.includes(id)) return;
    if (this.collectionProgress(c) < c.docs.length) return;
    this.state.claimedCollections.push(id);
    this.state.coins += c.coins;
    this.state.hints += c.hints;
    void savePlayerState(this.state);
    soundEngine.playVictory();
    this.openModal(
      `<div style="margin-bottom:6px;">${this.icon('nav-desk', 'xl')}</div>
       <h2 class="modal-title">${this.esc(c.title)}</h2>
       <p class="modal-text">The room is complete. The museum thanks you with ${c.coins} coins and ${c.hints} hint${c.hints > 1 ? 's' : ''}.</p>
       <div class="modal-actions"><button class="btn btn-primary btn-full" data-modal-action="ok">Lovely</button></div>`,
      { ok: () => this.closeModal() }
    );
  }

  // ---------- new tools ----------

  private introduceTool(letter: HistoricalLetter): void {
    const c = letter.shredConfig;
    const wanted: string[] = [];
    if (c.rows > 1) wanted.push('grid');
    if (c.allowRotation) wanted.push('flip');
    if (c.decoyCount) wanted.push('stray');
    if (c.damages?.length) wanted.push('damage');
    if (c.skipIntactPreview) wanted.push('blind');
    if (c.missingCount) wanted.push('lost');
    const fresh = wanted.filter((t) => !this.state.seenTools.includes(t));
    if (fresh.length === 0) return;
    this.state.seenTools.push(...fresh);
    void savePlayerState(this.state);
    this.openModal(
      `<div class="hero-eyebrow">New</div>
       ${fresh
         .map(
           (t) => `<div class="tool-intro">${this.icon(TOOLS[t].icon, 'xl')}<div><strong>${TOOLS[t].title}</strong><p>${TOOLS[t].text}</p></div></div>`
         )
         .join('')}
       <div class="modal-actions"><button class="btn btn-primary btn-full" data-modal-action="ok">Got it</button></div>`,
      { ok: () => this.closeModal() }
    );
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


  private setAudioMode(mode: BackgroundAudioMode): void {
    const activeScene = this.activeGame?.letter.category ?? 'historical';
    this.state.audioMode = mode;
    soundEngine.setBackgroundAudioMode(mode, activeScene);
    savePlayerState(this.state);

    const sceneNames: Partial<Record<DocumentCategory, string>> = {
      historical: 'Quiet Antique Library',
      receipt: 'Cozy Café & Bakery',
      'shopping-list': 'Morning Kitchen & Market',
      'study-notes': 'Rainy Study Hall',
      newspaper: 'Rainy Morning Newsroom',
      'modern-letter': 'Afternoon Courtyard Breeze',
    };

    if (mode === 'ambience') {
      this.showToast(`Ambience: ${sceneNames[DESK_FOR[activeScene] as DocumentCategory] ?? 'Quiet Antique Library'}`, 2000);
    } else if (mode === 'music') {
      this.showToast('Music on', 1700);
    } else {
      this.showToast('Background sound off', 1500);
    }
    this.render();
  }



  private getOrRenderLetterUrl(letter: HistoricalLetter): string {
    if (letter.imageSrc) return letter.imageSrc;
    const cached = this.letterPreviewCache.get(letter.id);
    if (cached && !letter.isCustom) return cached;
    const canvas = renderLetterToCanvas(letter);
    const url = canvas.toDataURL('image/webp', 0.9);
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

  /** The toast lives outside the app root, so it never redraws the board. */
  private showToast(msg: string, duration = 2200): void {
    if (!this.toastEl) {
      this.toastEl = document.createElement('div');
      this.toastEl.className = 'toast-v11';
      this.toastEl.setAttribute('role', 'status');
      document.body.appendChild(this.toastEl);
    }
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('show');
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl?.classList.remove('show'), duration);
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

  /** Every level up to one past the furthest finished level is open (all of them in `npm run dev`). */
  private isLevelUnlocked(levelNumber: number): boolean {
    if (import.meta.env.DEV) return true;
    return levelNumber <= maxCompletedLevel(this.state) + 1;
  }

  private getNextCampaignLetter(): HistoricalLetter {
    const next = HISTORICAL_LETTERS[maxCompletedLevel(this.state)];
    if (next) return next;
    return HISTORICAL_LETTERS.find((l) => getLevelProgress(this.state, l.id).stars < 3) ?? HISTORICAL_LETTERS[0];
  }

  private getTotalStars(): number {
    return Object.values(this.state.progress).reduce(
      (sum, p) => sum + (p.stars || 0),
      0
    );
  }

  private describeCut(letter: HistoricalLetter): string {
    const c = letter.shredConfig;
    return `${c.cols * c.rows - (c.missingCount ?? 0)} pieces`;
  }

  /** Small icons that say what makes a level tricky. */
  private toolIcons(c: ShredConfig, size: 'xs' | 'sm' = 'xs'): string {
    const out: string[] = [];
    if (c.allowRotation) out.push('rotate');
    if (c.decoyCount) out.push('stray');
    if (c.damages?.some((d) => d === 'burned' || d === 'dirty' || d === 'faded')) out.push('dmg-burned');
    if (c.damages?.includes('water')) out.push('dmg-water');
    if (c.skipIntactPreview) out.push('dmg-blind');
    if (c.missingCount) out.push('lost');
    return out.map((n) => this.icon(n, size)).join('');
  }

  private tierBadge(c: ShredConfig): string {
    if (c.tier === 'expert') return '<span class="tier expert">Expert</span>';
    if (c.tier === 'tough') return '<span class="tier tough">Tough one</span>';
    return '';
  }

  private renderForensicPills(letter: HistoricalLetter): string {
    const c = letter.shredConfig;
    const pills: string[] = [];
    const pill = (icon: string, label: string) => pills.push(`<span class="forensic-pill">${this.icon(icon, 'xs')} ${label}</span>`);
    if (c.decoyCount) pill('stray', `${c.decoyCount} strays`);
    if (c.missingCount) pill('lost', `${c.missingCount} lost`);
    if (c.skipIntactPreview) pill('dmg-blind', 'No preview');
    if (c.damages?.includes('burned')) pill('dmg-burned', 'Burned');
    if (c.damages?.includes('water')) pill('dmg-water', 'Wet');
    if (pills.length === 0) return '';
    return `<div class="forensic-bar">${pills.join('')}</div>`;
  }

  // ==================== START & PLAY GAME ====================

  /**
   * Opens a level. Hearts are only lost by failing, so starting needs one but does not spend it.
   */
  private startLetter(letter: HistoricalLetter): void {
    applyLifeRegen(this.state);
    if (!letter.isCustom && !this.state.unlimitedLives && this.state.lives <= 0) {
      this.showOutOfLivesModal(() => this.startLetter(letter));
      return;
    }
    void this.openLetter(letter);
  }

  private async openLetter(letter: HistoricalLetter): Promise<void> {
    if (this.opening) return;
    this.opening = true;
    const { canvas, url: intactDataUrl } = await this.loadSource(letter);
    if (!letter.isCustom) {
      this.state.lastPlayedLevelNumber = letter.levelNumber;
      this.state.lastChapterId = letter.chapter;
      this.selectedChapterId = letter.chapter;
    }
    const shredSeed = `${letter.id}-${Date.now()}`;
    const pieces = shredLetterCanvas(canvas, letter.shredConfig, shredSeed);
    const strays = await this.makeStrays(letter, shredSeed);
    strays.forEach((p, i) => pieces.splice((i * 3 + 1) % (pieces.length + 1), 0, p));
    this.opening = false;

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
      hintsUsed: 0,
      continuesUsed: 0,
      removedDecoyIds: [],
    };

    this.boardZoomed = false;
    this.showAllPiecesGrid = false;
    this.loupePieceId = null;
    this.persistActiveSession();
    soundEngine.setAmbienceScene(letter.category);
    this.screen = 'play';
    if (blindStart) soundEngine.playPickup();
    this.render();
    this.introduceTool(letter);
  }

  private triggerShredding(): void {
    if (!this.activeGame || this.activeGame.phase !== 'inspect') return;
    this.activeGame.phase = 'shredding';
    soundEngine.playShredder(1.8);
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
    }, 1900);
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
        ? 'Open desk: drag pieces anywhere'
        : 'Grid board',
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
        this.showToast(`${game.combo} in a row!`, 1000);
      }

      this.render();
      this.clearSnapGlow();

      if (this.isSolved(game)) {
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
      this.showToast('Right place, but upside down. Tap 180° first.');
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
        this.clearSnapGlow();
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
    if (this.realPieces(game).every((p) => p.placed || p.currentSlot !== null)) {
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

    if (this.isSolved(game)) {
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
          this.renderWhenIdle();
        }
      }, 450);

      if (game.mistakes >= game.maxMistakes) {
        this.showSecondChanceModal();
      } else if (newAttempt) {
        const left = game.maxMistakes - game.mistakes;
        this.showToast(`${wrongCount} in the wrong place. ${left} ${left === 1 ? 'try' : 'tries'} left.`);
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

    this.state.hints -= 1;
    game.hintsUsed += 1;

    // A hint on a stray piece throws it out instead of placing it.
    const chosen = unplaced.find((p) => p.id === game.selectedPieceId);
    if (chosen?.isDecoy) {
      game.pieces = game.pieces.filter((p) => p !== chosen);
      game.removedDecoyIds.push(chosen.id);
      game.selectedPieceId = game.pieces.find((p) => !p.placed && !p.isMissing)?.id ?? null;
      soundEngine.playPickup();
      this.persistActiveSession();
      this.showToast('That one came from another paper. Thrown out.');
      this.render();
      return;
    }

    const target = chosen ?? unplaced.find((p) => !p.isDecoy) ?? unplaced[0];
    // Send whatever sits in the right place back to the tray.
    const squatter = game.pieces.find((p) => p !== target && !p.placed && p.currentSlot === target.slotIndex);
    if (squatter) {
      squatter.currentSlot = null;
      squatter.wrongPlacement = false;
    }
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
    this.render();

    if (this.isSolved(game)) {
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
    } else if (this.state.coins >= ECONOMY.peekPrice) {
      this.state.coins -= ECONOMY.peekPrice;
      savePlayerState(this.state);
    } else {
      this.showToast(`Another peek costs ${ECONOMY.peekPrice} coins.`);
      return;
    }

    soundEngine.playClick();
    game.isPeeking = true;
    this.render();

    window.setTimeout(() => {
      if (this.activeGame) {
        this.activeGame.isPeeking = false;
        this.renderWhenIdle();
      }
    }, 1800);
  }

  private handleVictory(): void {
    const game = this.activeGame;
    if (!game || game.victoryFinalized) return;
    const letter = game.letter;
    game.victoryFlash = true;
    game.victoryFinalized = true;
    this.render();
    soundEngine.playVictory();

    const elapsedSec = Math.max(
      1,
      game.accumulatedSec + Math.round((Date.now() - game.startedAt) / 1000)
    );
    // Hints count against the stars, so three stars means you did it yourself.
    const slips = game.mistakes + game.hintsUsed;
    const stars: 1 | 2 | 3 = slips === 0 ? 3 : slips <= 2 ? 2 : 1;

    let coinsEarned = 0;
    const bonusLines: string[] = [];
    const tierBonus = ECONOMY.tierBonus[letter.shredConfig.tier ?? 'normal'];
    const prev = getLevelProgress(this.state, letter.id);
    const ownedBefore = this.ownedDocs();

    if (letter.dailyDate) {
      if (!this.dailyDone()) {
        const streak = this.currentStreak() + 1;
        this.state.daily = {
          lastDone: letter.dailyDate,
          streak,
          best: Math.max(this.state.daily.best, streak),
        };
        coinsEarned = ECONOMY.dailyBase + ECONOMY.dailyPerStreakDay * Math.min(streak, ECONOMY.dailyStreakCap);
        bonusLines.push(`${this.icon('dmg-burned', 'xs')} ${streak} day${streak > 1 ? 's' : ''} in a row`);
        if (streak % 7 === 0) {
          this.state.hints += 3;
          bonusLines.push(`${this.icon('hint', 'xs')} A full week: +3 hints`);
        }
      }
    } else if (!letter.isCustom) {
      coinsEarned = prev.completed
        ? Math.max(0, stars - prev.stars) * ECONOMY.replayPerNewStar
        : ECONOMY.clearBase + ECONOMY.perStar * stars + tierBonus;
      this.state.completionsSinceAd += 1;
      this.state.lossesInRow = 0;
      this.state.progress[progressKey(letter.id)] = {
        completed: true,
        stars: Math.max(prev.stars, stars) as 0 | 1 | 2 | 3,
        bestTimeSec: prev.bestTimeSec === null ? elapsedSec : Math.min(prev.bestTimeSec, elapsedSec),
        bestMistakes: prev.bestMistakes === null ? game.mistakes : Math.min(prev.bestMistakes, game.mistakes),
      };
      const upcoming = HISTORICAL_LETTERS[letter.levelNumber];
      if (upcoming) {
        this.state.lastPlayedLevelNumber = upcoming.levelNumber;
        this.state.lastChapterId = upcoming.chapter;
      }
    }

    // Missions count new papers and the daily letter, not replays or your own papers.
    if (letter.dailyDate || (!letter.isCustom && !prev.completed)) {
      const m = this.state.dailyMissions;
      m.lettersCompleted += 1;
      if (slips === 0) m.perfectLetters += 1;
      if (letter.shredConfig.tier && letter.shredConfig.tier !== 'normal') m.quickLetters += 1;
      if (!m.claimed.letters && m.lettersCompleted >= 3) {
        m.claimed.letters = true;
        this.state.coins += 25;
        bonusLines.push(`${this.icon('coin', 'xs')} Mission done: +25 coins`);
      }
      if (!m.claimed.perfect && m.perfectLetters >= 2) {
        m.claimed.perfect = true;
        this.state.hints += 1;
        bonusLines.push(`${this.icon('hint', 'xs')} Mission done: +1 hint`);
      }
      if (!m.claimed.quick && m.quickLetters >= 1) {
        m.claimed.quick = true;
        this.state.coins += 35;
        bonusLines.push(`${this.icon('coin', 'xs')} Mission done: +35 coins`);
      }
    }

    this.state.coins += coinsEarned;
    this.state.stats.lettersRestored += 1;
    if (stars === 3) this.state.stats.perfectRestorations += 1;
    this.state.savedSession = null;
    void savePlayerState(this.state);

    const nextLetter = !letter.isCustom ? HISTORICAL_LETTERS[letter.levelNumber] ?? null : null;
    if (nextLetter?.imageSrc) void this.loadImage(nextLetter.imageSrc);

    const room = letter.docKey && !letter.isCustom ? COLLECTIONS.find((c) => c.docs.includes(letter.docKey!)) : undefined;
    const roomCount = room ? this.collectionProgress(room) : 0;
    const roomIsNew = room && !ownedBefore.has(letter.docKey!);
    const canDouble = coinsEarned >= 15;
    let doubled = false;

    const starIcons = [1, 2, 3]
      .map((n) => `<span class="v-star ${n <= stars ? 'on' : ''}" style="--d:${n * 0.14}s">${this.icon('star', 'lg')}</span>`)
      .join('');

    const html = () => `
      <div class="v-stars">${starIcons}</div>
      <button class="v-photo" data-modal-action="viewLetter" aria-label="View the whole paper"><img src="${game.intactDataUrl}" alt="${this.esc(letter.title)}" /></button>
      <h2 class="modal-title">${this.esc(letter.title)}</h2>
      <div class="v-by">${this.esc(letter.author)}, ${this.esc(letter.year)}</div>
      <p class="v-story">${this.esc(letter.historicalFact)}</p>
      <div class="v-source">${this.esc(letter.publicDomainNote)}</div>
      <div class="v-rewards">
        ${coinsEarned > 0 ? `<span>${this.icon('coin', 'xs')} +${doubled ? coinsEarned * 2 : coinsEarned} coins</span>` : ''}
        ${bonusLines.map((b) => `<span>${b}</span>`).join('')}
      </div>
      ${
        room
          ? `<button class="v-room" data-modal-action="museum" style="--accent:${room.accent}"><div><strong>${this.esc(room.title)}</strong><span>${roomCount}/${room.docs.length}${roomIsNew ? ' · new piece!' : ''}</span></div><i><b style="width:${(roomCount / room.docs.length) * 100}%"></b></i></button>`
          : ''
      }
      <div class="modal-actions">
        ${
          nextLetter
            ? `<button class="btn btn-primary btn-full" data-modal-action="nextLevel">Next paper</button>`
            : `<button class="btn btn-primary btn-full" data-modal-action="goHome">Back to the desk</button>`
        }
        ${canDouble && !doubled ? `<button class="btn btn-ad btn-full" data-modal-action="double">${this.icon('shop-ad', 'sm')} Watch an ad: double the coins</button>` : ''}
        ${nextLetter ? `<button class="btn btn-secondary btn-full" data-modal-action="goHome">Back to the desk</button>` : ''}
      </div>`;

    const handlers: Record<string, () => void> = {
      nextLevel: async () => {
        this.closeModal();
        await this.maybeShowCompletionAd();
        if (nextLetter) this.startLetter(nextLetter);
      },
      goHome: () => {
        this.closeModal();
        void this.maybeShowCompletionAd();
        this.navigate('home');
      },
      museum: () => {
        this.closeModal();
        this.navigate('archive');
      },
      double: () => {
        void this.runRewardedAd('double_coins', () => {
          doubled = true;
          this.state.coins += coinsEarned;
          void savePlayerState(this.state);
          this.showToast(`+${coinsEarned} coins`);
        }).then(() => this.openModal(html(), handlers));
      },
      viewLetter: () =>
        this.openLetterViewer(letter, game.intactDataUrl, () => this.openModal(html(), handlers)),
    };
    this.openModal(html(), handlers);
  }

  // ==================== MONETIZATION & POLICY MODALS ====================

  private showConsentModal(): void {
    this.openModal(
      `
      <div style="margin-bottom:8px;">${this.icon('doc-historical', 'xl')}</div>
      <h2 class="modal-title">Welcome to the archive</h2>
      <p class="modal-text">
        Every paper here went through the shredder: love letters, telegrams, maps, photographs, even a complaint about copper. Put them back together and find out what they say.
      </p>
      <div class="modal-actions">
        <button class="btn btn-primary btn-full" data-modal-action="accept">Open the first letter</button>
      </div>
      <div class="v-source" style="margin-top:12px">Progress stays on this device. The free game shows some ads. You can change ad privacy in Settings.</div>
      `,
      {
        accept: () => {
          this.state.consentAccepted = true;
          void savePlayerState(this.state);
          this.closeModal();
          if (maxCompletedLevel(this.state) === 0 && !this.state.savedSession) {
            this.startLetter(HISTORICAL_LETTERS[0]);
          }
        },
      }
    );
  }

  private showSecondChanceModal(): void {
    const game = this.activeGame;
    if (!game) return;
    const price = ECONOMY.continuePrices[Math.min(game.continuesUsed, ECONOMY.continuePrices.length - 1)];
    const left = this.realPieces(game).filter((p) => !p.placed).length;
    const free = Boolean(game.letter.isCustom) || this.state.unlimitedLives;

    this.openModal(
      `
      <div style="margin-bottom:6px;">${this.icon('broken-heart', 'xl')}</div>
      <h2 class="modal-title">Out of tries</h2>
      <p class="modal-text">
        Only ${left} piece${left === 1 ? '' : 's'} to go. Keep what you have placed and take two more tries?
      </p>
      <div class="modal-actions">
        ${
          game.secondChanceUsed
            ? ''
            : `<button class="btn btn-ad btn-full" data-modal-action="watchAd">${this.icon('shop-ad', 'sm')} Watch an ad: +2 tries</button>`
        }
        <button class="btn btn-primary btn-full" data-modal-action="buyCoins" ${this.state.coins < price ? 'disabled' : ''}>
          ${this.icon('coin', 'sm')} ${price} coins: +2 tries
        </button>
        <button class="btn btn-secondary btn-full" data-modal-action="restart">
          Start again${free ? '' : ' (lose 1 heart)'}
        </button>
      </div>
      `,
      {
        watchAd: async () => {
          let ok = false;
          await this.runRewardedAd('second_chance', () => {
            if (!this.activeGame) return;
            ok = true;
            this.activeGame.maxMistakes += 2;
            this.activeGame.secondChanceUsed = true;
            this.persistActiveSession();
            this.closeModal();
            this.showToast('Two more tries');
          });
          if (!ok && this.activeGame === game) this.showSecondChanceModal();
        },
        buyCoins: () => {
          if (this.state.coins < price || !this.activeGame) return;
          this.state.coins -= price;
          this.activeGame.maxMistakes += 2;
          this.activeGame.continuesUsed += 1;
          this.persistActiveSession();
          this.closeModal();
          this.showToast('Two more tries');
        },
        restart: () => {
          const letter = game.letter;
          this.closeModal();
          if (!free) {
            if (this.state.lives >= this.state.maxLives) this.state.lastLifeRegenAt = Date.now();
            this.state.lives = Math.max(0, this.state.lives - 1);
            this.state.lossesInRow += 1;
            // After two losses in a row the archive helps out.
            if (this.state.lossesInRow >= 2) {
              this.state.lossesInRow = 0;
              this.state.hints += 1;
              this.showToast('Tricky one. Here is a free hint.', 2600);
            }
          }
          this.state.savedSession = null;
          this.activeGame = null;
          this.screen = 'home';
          void savePlayerState(this.state);
          this.startLetter(letter);
        },
      },
      true
    );
  }

  private showOutOfLivesModal(onRecovered: () => void): void {
    this.render();
    const countdown = getNextLifeCountdown(this.state);
    this.openModal(
      `
      <div style="margin-bottom:6px;">${this.icon('heart', 'xl')}</div>
      <h2 class="modal-title">No hearts left</h2>
      <p class="modal-text">
        ${countdown ? `The next one is ready in <strong>${countdown}</strong>.` : 'One comes back every 20 minutes.'}
        The daily letter needs no hearts.
      </p>
      <div class="modal-actions">
        <button class="btn btn-ad btn-full" data-modal-action="adLife">${this.icon('shop-ad', 'sm')} Watch an ad: +1 heart</button>
        <button class="btn btn-primary btn-full" data-modal-action="coinLife" ${this.state.coins < ECONOMY.heartsPrice ? 'disabled' : ''}>
          ${this.icon('coin', 'sm')} ${ECONOMY.heartsPrice} coins: all 5 hearts
        </button>
        ${this.dailyDone() ? '' : `<button class="btn btn-secondary btn-full" data-modal-action="daily">${this.icon('calendar', 'sm')} Play the daily letter</button>`}
        <button class="btn btn-secondary btn-full" data-modal-action="close">Wait</button>
      </div>
      `,
      {
        adLife: async () => {
          this.closeModal();
          await this.runRewardedAd('extra_life', () => {
            this.state.lives = Math.min(this.state.maxLives, this.state.lives + 1);
            void savePlayerState(this.state);
            onRecovered();
          });
        },
        coinLife: () => {
          if (this.state.coins < ECONOMY.heartsPrice) return;
          this.state.coins -= ECONOMY.heartsPrice;
          this.state.lives = this.state.maxLives;
          void savePlayerState(this.state);
          this.closeModal();
          onRecovered();
        },
        daily: () => {
          this.closeModal();
          this.startLetter(this.dailyLetter());
        },
        close: () => this.closeModal(),
      }
    );
  }

  private showNeedHintModal(): void {
    this.openModal(
      `
      <div style="margin-bottom:6px;">${this.icon('hint', 'xl')}</div>
      <h2 class="modal-title">Out of hints</h2>
      <p class="modal-text">
        A hint puts the piece you picked exactly where it belongs, or throws it out if it is a stray.
      </p>
      <div class="modal-actions">
        <button class="btn btn-ad btn-full" data-modal-action="adHint">
          ${this.icon('shop-ad', 'sm')} Watch an ad: +1 hint
        </button>
        <button class="btn btn-primary btn-full" data-modal-action="coinHint" ${this.state.coins < ECONOMY.hintPrice ? 'disabled' : ''}>
          ${this.icon('coin', 'sm')} ${ECONOMY.hintPrice} coins: +1 hint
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
            this.showToast('+1 hint');
            this.render();
          });
        },
        coinHint: () => {
          if (this.state.coins < ECONOMY.hintPrice) return;
          this.state.coins -= ECONOMY.hintPrice;
          this.state.hints += 1;
          savePlayerState(this.state);
          this.closeModal();
          this.showToast('+1 hint');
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
      soundEngine.playSnap(3);
      onReward();
    } else {
      this.showToast('No ad right now. Try again in a moment.');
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
      case 'starter_pack':
        this.state.boughtStarter = true;
        this.state.coins += 400;
        this.state.hints += 6;
        break;
      case 'coins_600':
      case 'coins_2000':
        this.state.coins += product.grants?.coins ?? 0;
        break;
      case 'hearts_5':
        this.state.lives = this.state.maxLives;
        break;
    }

    soundEngine.playVictory();
    savePlayerState(this.state);
    this.showToast(`${product.title}: yours`);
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



  private showHeartsInfoModal(): void {
    applyLifeRegen(this.state);
    const countdown = getNextLifeCountdown(this.state);
    const canRefill =
      !this.state.unlimitedLives && this.state.lives < this.state.maxLives;
    const message = this.state.unlimitedLives
      ? 'Unlimited. Play as long as you like.'
      : `You have <strong>${this.state.lives} of ${this.state.maxLives}</strong>. Winning costs nothing. You lose one only when you start a level again after running out of tries.${countdown ? ` Next heart in <strong>${countdown}</strong>.` : ''}`;

    this.openModal(
      `
      <div style="margin-bottom:6px;">${this.icon('heart', 'xl')}</div>
      <h2 class="modal-title">Hearts</h2>
      <p class="modal-text">${message}</p>
      <div class="modal-actions">
        ${
          canRefill
            ? `<button class="btn btn-ad btn-full" data-modal-action="adLife">
                 ${this.icon('shop-ad', 'sm')} Watch an ad: +1 heart
               </button>
               <button class="btn btn-primary btn-full" data-modal-action="coinLife" ${this.state.coins < ECONOMY.heartsPrice ? 'disabled' : ''}>
                 ${this.icon('coin', 'sm')} ${ECONOMY.heartsPrice} coins: all 5 hearts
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
            this.showToast('+1 heart');
            this.render();
          });
        },
        coinLife: () => {
          if (this.state.coins < ECONOMY.heartsPrice) return;
          this.state.coins -= ECONOMY.heartsPrice;
          this.state.lives = this.state.maxLives;
          savePlayerState(this.state);
          this.closeModal();
          this.showToast('All hearts back');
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

  /** At most one ad per three finished papers, never in the first seven levels. */
  private async maybeShowCompletionAd(): Promise<void> {
    if (this.state.removeAds) {
      this.state.completionsSinceAd = 0;
      return;
    }
    if (this.state.completionsSinceAd < 3 || maxCompletedLevel(this.state) < 8) return;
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
      <p class="modal-text">${this.esc(letter.author)}, ${this.esc(letter.year)}</p>
      <button class="letter-preview-button" data-modal-action="viewLetter" aria-label="View restored letter full screen"><img src="${url}" alt="${this.esc(letter.title)}" style="width:100%;max-width:265px;border-radius:10px;border:2px solid var(--gold);margin:0 auto 5px;display:block;" /><span>Tap to view full screen</span></button>
      <div class="fact-box">
        <div class="fact-label">The story</div>
        <div class="fact-text">${this.esc(letter.historicalFact)}</div>
        <div class="pd-note">${this.esc(letter.publicDomainNote)}</div>
      </div>
      <div class="modal-actions">
        <button class="btn btn-primary btn-full" data-modal-action="replay">Shred it again</button>
        <button class="btn btn-secondary btn-full" data-modal-action="close">Close</button>
      </div>
      `;
    const archiveHandlers: Record<string, () => void> = {
      replay: () => {
        this.closeModal();
        this.startLetter(letter);
      },
      viewLetter: () =>
        this.openLetterViewer(letter, url, () =>
          this.openModal(archiveHtml, archiveHandlers)
        ),
      close: () => this.closeModal(),
    };
    this.openModal(archiveHtml, archiveHandlers);
  }

  private openModal(html: string, handlers: Record<string, () => void>, locked = false): void {
    const solvedGame = this.activeGame?.victoryFlash ? this.activeGame : null;
    if (solvedGame) {
      window.setTimeout(() => {
        if (this.activeGame !== solvedGame) return;
        solvedGame.victoryFlash = false;
        this.modalHtml = html;
        this.modalHandlers = handlers;
        this.modalLocked = locked;
        this.render();
      }, 2300);
      return;
    }
    this.modalHtml = html;
    this.modalHandlers = handlers;
    this.modalLocked = locked;
    this.render();
  }

  private closeModal(): void {
    this.modalHtml = null;
    this.modalHandlers = {};
    this.modalLocked = false;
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
    // The whole screen is redrawn, so remember where every scroller was.
    const scrollers = ['.screen-body', '#chapter-strip', '#category-strip', '#shred-tray', '.modal-card', '.freeform-stage-wrap', '.all-pieces-grid'];
    const sameView = this.lastView === this.viewKey();
    const kept = sameView
      ? scrollers.map((sel) => {
          const el = this.root.querySelector<HTMLElement>(sel);
          return el ? [el.scrollLeft, el.scrollTop] : null;
        })
      : [];

    const nextLife = getNextLifeCountdown(this.state);
    const showNav = this.screen !== 'play';
    const deskCategory = this.activeGame?.letter.category;
    const shellClass = deskCategory ? 'phone-shell has-desk-bg' : 'phone-shell';
    // Must be absolute: a relative url() inside a CSS variable resolves against /assets/.
    const shellStyle = deskCategory
      ? `style="--desk-bg-url: url('${new URL(`./images/desks/${DESK_FOR[deskCategory]}.jpg`, document.baseURI).href}');"`
      : '';

    this.root.innerHTML = `
      <div class="${shellClass}" data-theme="${this.state.theme}" ${shellStyle}>
        <header class="top-bar">
          ${
            this.screen === 'play'
              ? `<button class="icon-btn" id="btn-back-play" aria-label="Back">←</button>`
              : `<div class="top-brand">
                   <img class="brand-app-icon" src="./images/app-icon.png" alt="" />
                   <div class="top-title">SHREDDED<br/>HISTORY</div>
                 </div>`
          }
          <div class="hud-pills">
            <button class="hud-pill heart" id="hud-hearts" aria-label="Hearts">
              ${this.icon('heart', 'sm')}
              <span>${this.state.unlimitedLives ? '∞' : this.state.lives}</span>
              ${nextLife ? `<span id="heart-timer" class="heart-timer">${nextLife}</span>` : ''}
            </button>
            <button class="hud-pill coin" id="hud-coins" aria-label="Coins">
              ${this.icon('coin', 'sm')}
              <span>${this.state.coins.toLocaleString('en-US')}</span>
            </button>
            <button class="icon-btn" id="btn-settings" aria-label="Settings">${this.icon('gear', 'md')}</button>
          </div>
        </header>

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
                   <div class="splash-cta">Opening the archive…</div>
                 </div>
               </div>`
            : ''
        }
      </div>
    `;

    this.lastView = this.viewKey();
    scrollers.forEach((sel, i) => {
      const pos = kept[i];
      const el = pos ? this.root.querySelector<HTMLElement>(sel) : null;
      if (el && pos) {
        el.scrollLeft = pos[0];
        el.scrollTop = pos[1];
      }
    });
    if (!sameView) {
      this.root.querySelector('#chapter-strip .active')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
    this.bindEvents();
  }

  private lastView = '';
  private viewKey(): string {
    return `${this.screen}|${this.selectedChapterId}|${this.modalHtml ? 'm' : ''}`;
  }

  private renderBottomNav(): string {
    const items: Array<{ id: ScreenId; iconName: string; label: string }> = [
      { id: 'home', iconName: 'peek', label: 'Desk' },
      { id: 'chapters', iconName: 'nav-levels', label: 'Papers' },
      { id: 'archive', iconName: 'nav-desk', label: 'Museum' },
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
      ? saved.customLetter ?? HISTORICAL_LETTERS.find((l) => l.id === saved.letterId) ?? null
      : null;
    const letter = savedLetter ?? this.getNextCampaignLetter();
    const url = this.getOrRenderLetterUrl(letter);
    const cfg = letter.shredConfig;
    const owned = this.ownedDocs();
    const room =
      COLLECTIONS.find((c) => !this.state.claimedCollections.includes(c.id) && this.collectionProgress(c, owned) === c.docs.length) ??
      COLLECTIONS.filter((c) => !this.state.claimedCollections.includes(c.id))
        .sort((x, y) => this.collectionProgress(y, owned) / y.docs.length - this.collectionProgress(x, owned) / x.docs.length)[0];
    const streak = this.currentStreak();
    const dailyDone = this.dailyDone();
    const daily = this.dailyLetter();
    const giftsLeft = this.giftsLeft();

    return `
      <section class="desk-hero">
        <div class="hero-paper" aria-hidden="true">
          ${[0, 1, 2, 3, 4]
            .map(
              (i) => `<div class="hero-slice" style="background-image:url('${url}');background-position:${i * 25}% 50%;--r:${(i - 2) * 4}deg;--x:${(i - 2) * 9}px;--y:${Math.abs(i - 2) * 7}px;--d:${i * 0.3}s"></div>`
            )
            .join('')}
        </div>
        <div class="hero-text">
          <div class="hero-kicker">${this.levelLabel(letter)} ${this.tierBadge(cfg)}</div>
          <h1>${this.esc(letter.title)}</h1>
          <p>${this.esc(letter.author)}, ${this.esc(letter.year)}</p>
        </div>
        <button class="btn btn-primary btn-full btn-big" id="btn-play-next">${savedLetter ? 'Continue' : 'Play'}</button>
      </section>

      <div class="home-row">
        <button class="home-tile ${dailyDone ? 'done' : 'live'}" id="btn-daily">
          ${daily.imageSrc ? `<span class="tile-thumb ${dailyDone ? '' : 'veil'}" style="background-image:url('${daily.imageSrc}')"></span>` : ''}
          <span class="tile-body">
            <strong>Daily letter</strong>
            <span>${dailyDone ? 'Done. A new one tomorrow.' : `+${ECONOMY.dailyBase + ECONOMY.dailyPerStreakDay * Math.min(streak + 1, ECONOMY.dailyStreakCap)} coins, no hearts`}</span>
            <span class="streak">${this.icon('dmg-burned', 'xs')} ${streak} day${streak === 1 ? '' : 's'}</span>
          </span>
        </button>
        <button class="home-tile" id="btn-gift" ${giftsLeft === 0 ? 'disabled' : ''}>
          <span class="tile-icon">${this.icon('gift', 'xl')}</span>
          <span class="tile-body">
            <strong>${giftsLeft === 0 ? 'Back tomorrow' : `+${ECONOMY.giftCoins} coins`}</strong>
            <span>${giftsLeft === 0 ? 'All gifts opened' : `for one ad, ${giftsLeft} left today`}</span>
          </span>
        </button>
      </div>

      ${
        room
          ? `<button class="room-card" data-nav="archive" style="--accent:${room.accent}">
              <div class="room-head"><strong>${this.esc(room.title)}</strong><span>${this.collectionProgress(room, owned)}/${room.docs.length}</span></div>
              ${this.renderRoomThumbs(room, owned)}
              <div class="room-foot">${this.collectionProgress(room, owned) === room.docs.length ? 'Complete. Tap to claim your reward.' : this.esc(room.blurb)}</div>
            </button>`
          : ''
      }

      ${this.renderDailyMissions()}
    `;
  }

  private giftsLeft(): number {
    if (this.state.gift.date !== localDayKey()) this.state.gift = { date: localDayKey(), adsWatched: 0 };
    return Math.max(0, ECONOMY.giftsPerDay - this.state.gift.adsWatched);
  }

  private docThumb(docKey: string): string {
    const level = this.firstLevelOf.get(docKey);
    const letter = level ? HISTORICAL_LETTERS[level - 1] : undefined;
    return letter ? this.getOrRenderLetterUrl(letter) : '';
  }

  private renderRoomThumbs(room: Collection, owned: Set<string>): string {
    return `<div class="room-thumbs">${room.docs
      .map((d) =>
        owned.has(d)
          ? `<span class="room-thumb" style="background-image:url('${this.docThumb(d)}')"></span>`
          : `<span class="room-thumb missing"><b>?</b><small>${this.firstLevelOf.get(d) ?? ''}</small></span>`
      )
      .join('')}</div>`;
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
      { key: 'letters' as const, label: 'Restore 3 new papers', value: m.lettersCompleted, goal: 3, reward: '+25 coins' },
      { key: 'perfect' as const, label: 'Two without a slip or a hint', value: m.perfectLetters, goal: 2, reward: '+1 hint' },
      { key: 'quick' as const, label: 'Beat a tough or expert paper', value: m.quickLetters, goal: 1, reward: '+35 coins' },
    ];
    return `<section class="daily-missions">
      <h2>Today</h2>
      ${missions.map((mission) => `<div class="daily-mission ${m.claimed[mission.key] ? 'complete' : ''}">
        <div><strong>${mission.label}</strong><span>${Math.min(mission.value, mission.goal)}/${mission.goal} · ${m.claimed[mission.key] ? 'done' : mission.reward}</span></div>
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
      <h2 class="section-heading">Papers</h2>
      <p class="section-sub">${maxCompletedLevel(this.state)} of ${HISTORICAL_LETTERS.length} restored, ${this.getTotalStars()} of ${HISTORICAL_LETTERS.length * 3} stars</p>

      <div class="filter-strip" id="chapter-strip">
        ${CHAPTERS.map(
          (ch) => `
          <button class="filter-chip ${ch.id === this.selectedChapterId ? 'active' : ''}" data-select-chapter="${ch.id}">
            ${ch.startLevel}–${ch.endLevel}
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
            ${activeChapter.startLevel}–${activeChapter.endLevel}
          </span>
        </div>

        <div class="level-list">
          ${
            chapterLevels.length === 0
              ? `<div style="padding:14px;text-align:center;color:var(--text-muted);font-size:12.5px;">None of these in this chapter. Try another one.</div>`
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
                      ? `<span class="play-tag">Play</span>`
                      : this.icon('lock', 'sm');
                    return `
                      <button class="level-row ${unlocked ? 'unlocked' : ''}" data-play-level="${letter.id}" ${unlocked ? '' : 'disabled'}>
                        <div class="level-thumb ${unlocked ? '' : 'locked'}" ${letter.imageSrc ? `style="background-image:url('${letter.imageSrc}')"` : ''}>${letter.imageSrc ? '' : this.icon(this.categoryIconName(letter.category), 'md')}<b>${letter.levelNumber}</b></div>
                        <div class="level-info">
                          <div class="level-title">${this.esc(letter.title)}</div>
                          <div class="level-author">
                            <span>${catMeta.label}</span><span>${this.describeCut(letter)}</span>${this.toolIcons(letter.shredConfig)}${this.tierBadge(letter.shredConfig)}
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
    const survivingPieces = this.realPieces(game);
    const placedCount = survivingPieces.filter((p) => p.placed).length;
    const totalCount = cols * rows;
    const allSolved = this.isSolved(game);
    const remainingTries = Math.max(0, game.maxMistakes - game.mistakes);

    const headerHtml = `
      <div class="play-header">
        <div class="play-meta">
          <div class="play-title">${this.esc(game.letter.title)}</div>
          <div class="play-subtitle">${this.levelLabel(game.letter)} · ${placedCount} of ${survivingPieces.length} placed ${this.tierBadge(game.letter.shredConfig)}</div>
        </div>
        <div class="integrity-bar" aria-label="${remainingTries} tries left">
          <span class="mistake-count">Tries</span>
          ${Array.from({ length: game.maxMistakes })
            .map((_, i) => `<span class="integrity-pip ${i >= remainingTries ? 'lost' : ''}"></span>`)
            .join('')}
        </div>
      </div>
      ${this.renderForensicPills(game.letter)}
    `;

    if (game.phase === 'inspect' || game.phase === 'shredding') {
      const isFeeding = game.phase === 'shredding';
      const shown = Math.min(cols, 8);
      const gear = (x: number, y: number, r: number, n: number, dir: string) => {
        let d = '';
        for (let k = 0; k < n; k++) {
          const at = (q: number, rad: number) => {
            const a = ((k + q) / n) * Math.PI * 2;
            return `${(Math.cos(a) * rad).toFixed(1)} ${(Math.sin(a) * rad).toFixed(1)}`;
          };
          d += `${k ? 'L' : 'M'}${at(0, r)}L${at(0.25, r)}L${at(0.36, r * 1.2)}L${at(0.64, r * 1.2)}L${at(0.75, r)}`;
        }
        return `<g transform="translate(${x} ${y})"><g class="gear ${dir}"><path d="${d}z" fill="url(#brass)" stroke="#4a2d0a" stroke-width="1.6"/><circle r="${r * 0.62}" fill="#3a2612"/><path d="M-${r * 0.62} 0H${r * 0.62}M0 -${r * 0.62}V${r * 0.62}" stroke="url(#brass)" stroke-width="4"/><circle r="${r * 0.2}" fill="url(#brass)"/></g></g>`;
      };
      return `
        ${headerHtml}
        <div class="shredder-stage ${isFeeding ? 'feeding' : ''}">
          <div class="shred-in">
            <img src="${game.intactDataUrl}" alt="${this.esc(game.letter.title)}" />
          </div>
          <div class="machine">
            <svg viewBox="0 0 360 96" aria-hidden="true">
              <defs>
                <linearGradient id="brass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3d48a"/><stop offset=".5" stop-color="#b98028"/><stop offset="1" stop-color="#6e4510"/></linearGradient>
                <linearGradient id="iron" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a4a3c"/><stop offset=".18" stop-color="#3a2f27"/><stop offset="1" stop-color="#1a1410"/></linearGradient>
              </defs>
              ${gear(26, 58, 20, 11, 'cw')}${gear(334, 58, 20, 11, 'ccw')}
              <path d="M40 14h280q12 0 14 12l8 48q2 16-14 16H32q-16 0-14-16l8-48q2-12 14-12z" fill="url(#iron)" stroke="#0d0906" stroke-width="2"/>
              <path d="M46 18h268" stroke="#a08a70" stroke-opacity=".6" stroke-width="1.6"/>
              <rect x="44" y="24" width="272" height="13" rx="6.5" fill="#080503" stroke="url(#brass)" stroke-width="2.4"/>
              <g class="teeth">${Array.from({ length: 26 }, (_, i) => `<path d="M${50 + i * 10.2} 25v11" stroke="#d9a94c" stroke-opacity=".75" stroke-width="1.8"/>`).join('')}</g>
              <rect x="116" y="49" width="128" height="26" rx="4" fill="url(#brass)" stroke="#4a2d0a"/>
              <text x="180" y="67" text-anchor="middle" font-family="Cinzel" font-weight="800" font-size="13" fill="#3a2208">MARK IV</text>
              ${[62, 96, 264, 298].map((x) => `<circle cx="${x}" cy="62" r="5" fill="url(#brass)" stroke="#4a2d0a"/><path d="M${x - 3} 60l6 4" stroke="#4a2d0a" stroke-width="1.4"/>`).join('')}
              ${gear(76, 84, 13, 9, 'ccw')}${gear(284, 84, 13, 9, 'cw')}
            </svg>
          </div>
          <div class="shred-out">
            ${Array.from({ length: shown })
              .map(
                (_, i) => `<div class="out-strip" style="background-image:url('${game.intactDataUrl}');background-size:${shown * 100}% auto;background-position:${(i / Math.max(1, shown - 1)) * 100}% 100%;--d:${(i * 0.05).toFixed(2)}s;--r:${((i * 7) % 5) - 2}deg"></div>`
              )
              .join('')}
          </div>
          ${isFeeding ? '<div class="shred-spacer"></div>' : `<div class="look-hint">Take a good look. ${totalCount} pieces${allowRotation ? ', some upside down' : ''}.</div><button class="btn btn-primary btn-full btn-big" id="btn-feed-shredder">Shred it</button>`}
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
            ${this.icon('peek', 'xs')}
          </button>

          <div class="freeform-canvas" id="freeform-canvas">
            <div class="freeform-mat mat-${this.state.mat} ${game.victoryFlash ? 'victory-flash' : ''}" id="freeform-mat">
              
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
            Grid
          </button>
          <button class="tool-btn" id="btn-loupe-selected" ${selectedPiece ? '' : 'disabled'} title="Zoom selected piece">
            ${this.icon('peek', 'xs')} Read
          </button>
          ${
            allowRotation
              ? `<button class="tool-btn ${selectedPiece ? 'highlight' : ''}" id="btn-rotate-selected" ${selectedPiece ? '' : 'disabled'}>
                   ${this.icon('rotate', 'xs')} 180°
                 </button>`
              : `<button class="tool-btn" id="btn-scatter-desk" title="Spread pieces">
                   Spread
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
      const sample = game.pieces.find((p) => p.col === c && !p.isDecoy);
      return `${((sample?.wFrac ?? 1 / cols) * 100).toFixed(2)}fr`;
    }).join(' ');
    const rowFracs = Array.from({ length: rows }, (_, r) => {
      const sample = game.pieces.find((p) => p.row === r && !p.isDecoy);
      return `${((sample?.hFrac ?? 1 / rows) * 100).toFixed(2)}fr`;
    }).join(' ');

    return `
      ${headerHtml}

      <div class="board-wrap ${this.boardZoomed ? 'zoomed' : ''}">
        <button class="board-zoom-fab" id="btn-board-zoom" title="Zoom Restoration Board">
          ${this.icon('peek', 'xs')}
        </button>
        <div
          class="restoration-board mat-${this.state.mat} ${game.victoryFlash ? 'victory-flash' : ''}"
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

          ${game.victoryFlash ? this.renderHeal(game) : ''}
          ${
            game.isPeeking
              ? `<img src="${game.intactDataUrl}" alt="Peek" style="position:absolute;inset:6px;width:calc(100% - 12px);height:calc(100% - 12px);object-fit:fill;opacity:0.42;pointer-events:none;border-radius:4px;" />`
              : ''
          }
        </div>
      </div>

      <div class="play-toolbar">
        <button class="tool-btn" id="btn-toggle-playmode" title="Switch to Freeform Desk Mode">
          Desk
        </button>
        <button class="tool-btn" id="btn-loupe-selected" ${selectedPiece ? '' : 'disabled'} title="Zoom in & read selected piece">
          ${this.icon('peek', 'xs')} Read
        </button>
        ${
          allowRotation
            ? `<button class="tool-btn ${selectedPiece ? 'highlight' : ''}" id="btn-rotate-selected" ${selectedPiece ? '' : 'disabled'}>
                 ${this.icon('rotate', 'xs')} 180°
               </button>`
            : tentativeCount > 0
            ? `<button class="tool-btn highlight" id="btn-check-board">
                 Check
               </button>`
            : !game.letter.shredConfig.skipIntactPreview
            ? `<button class="tool-btn" id="btn-peek">
                 ${this.icon('dmg-blind', 'xs')} Peek${game.freePeeksLeft > 0 ? '' : ` (${ECONOMY.peekPrice})`}
               </button>`
            : ''
        }
        <button class="tool-btn highlight" id="btn-hint">
          ${this.icon('hint', 'xs')} Hint (${this.state.hints})
        </button>
      </div>

      <div class="tray-container" id="tray-drop-zone">
        <div class="tray-header">
          <span>${!allSolved ? `${unplacedPieces.length} in the tray` : unplacedPieces.length ? 'Left over: strays from another paper' : ''}</span>
          <button class="tray-action-link" id="btn-open-all-pieces">
            See all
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

  /** The cuts close up, a light passes over, and gold dust falls. */
  private renderHeal(game: ActiveGame): string {
    const lost = game.pieces.some((p) => p.isMissing);
    const dust = Array.from({ length: 26 }, (_, i) => {
      const x = (i * 37) % 100;
      const size = 3 + ((i * 7) % 5);
      return `<i style="left:${x}%;width:${size}px;height:${size}px;--d:${((i * 13) % 10) / 14}s;--dx:${((i * 29) % 60) - 30}px"></i>`;
    }).join('');
    return `${lost ? '' : `<img class="heal-img" src="${game.intactDataUrl}" alt="" />`}<div class="heal-light"></div><div class="heal-dust">${dust}</div>`;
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
            <div class="play-title">All pieces (${unplaced.length})</div>
            <div class="play-subtitle">Tap to pick one up. Tap the glass to read it.</div>
          </div>
          <button class="btn btn-secondary btn-sm" id="btn-close-all-pieces">Done</button>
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
            <span class="hero-eyebrow" style="margin:0;">Piece ${idx + 1} of ${unplaced.length}</span>
            <button class="icon-btn" id="btn-close-loupe" style="width:28px;height:28px;font-size:13px;">✕</button>
          </div>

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
                     ${this.icon('rotate', 'xs')} Turn it 180°
                   </button>`
                : ''
            }
            <button class="btn btn-primary btn-full" id="btn-loupe-pick">
              Pick this one
            </button>
          </div>
        </div>
      </div>
    `;
  }

  private renderArchiveScreen(): string {
    const owned = this.ownedDocs();
    const seen = new Set<string>();
    const papers = HISTORICAL_LETTERS.filter((l) => {
      if (!getLevelProgress(this.state, l.id).completed || seen.has(l.docKey ?? l.id)) return false;
      seen.add(l.docKey ?? l.id);
      return true;
    });
    const rooms = [...COLLECTIONS].sort((x, y) => {
      const rank = (c: Collection) => {
        if (this.state.claimedCollections.includes(c.id)) return -1;
        const p = this.collectionProgress(c, owned) / c.docs.length;
        return p === 1 ? 2 : p;
      };
      return rank(y) - rank(x);
    });

    return `
      <h2 class="section-heading">Museum</h2>
      <p class="section-sub">Fill a room to earn its reward. Numbers show where a paper is hiding.</p>
      ${rooms
        .map((c) => {
          const n = this.collectionProgress(c, owned);
          const claimed = this.state.claimedCollections.includes(c.id);
          const ready = n === c.docs.length && !claimed;
          return `<section class="room-card static" style="--accent:${c.accent}">
            <div class="room-head"><strong>${this.esc(c.title)}</strong><span>${n}/${c.docs.length}</span></div>
            <div class="room-foot">${this.esc(c.blurb)}</div>
            <div class="room-thumbs">${c.docs
              .map((d) =>
                owned.has(d)
                  ? `<button class="room-thumb" data-archive-id="${HISTORICAL_LETTERS[(this.firstLevelOf.get(d) ?? 1) - 1].id}" style="background-image:url('${this.docThumb(d)}')" aria-label="Open"></button>`
                  : `<span class="room-thumb missing"><b>?</b><small>${this.firstLevelOf.get(d) ?? ''}</small></span>`
              )
              .join('')}</div>
            ${
              ready
                ? `<button class="btn btn-primary btn-full btn-sm" data-claim-room="${c.id}">Claim ${c.coins} coins and ${c.hints} hint${c.hints > 1 ? 's' : ''}</button>`
                : claimed
                ? '<div class="room-done">Room complete</div>'
                : `<div class="room-reward">${this.icon('coin', 'xs')} ${c.coins} ${this.icon('hint', 'xs')} ${c.hints}</div>`
            }
          </section>`;
        })
        .join('')}

      <h2 class="section-heading" style="margin-top:20px">All papers (${papers.length})</h2>
      ${
        papers.length === 0
          ? '<p class="section-sub">Restore your first paper and it will hang here.</p>'
          : `<div class="archive-grid">${papers
              .slice(0, this.archiveShown)
              .map(
                (l) => `<button class="archive-card" data-archive-id="${l.id}">
                  <div class="archive-thumb"><img src="${this.getOrRenderLetterUrl(l)}" alt="" loading="lazy" /></div>
                  <div class="archive-name">${this.esc(l.title)}</div>
                  <div class="archive-year">${this.esc(l.year)}</div>
                </button>`
              )
              .join('')}</div>
            ${papers.length > this.archiveShown ? '<button class="btn btn-secondary btn-full" id="btn-more-papers" style="margin-top:12px">Show more</button>' : ''}`
      }
    `;
  }

  private renderStudioScreen(): string {
    return `
      <h2 class="section-heading">Studio</h2>
      <p class="section-sub">Write something, shred it, then hand the phone to a friend.</p>

      <div class="chapter-block">
        <div class="form-group">
          <label class="form-label" for="studio-title">Title</label>
          <input class="form-input" id="studio-title" maxlength="44" value="${this.esc(this.studioForm.title)}" />
        </div>
        <div class="form-group">
          <label class="form-label" for="studio-author">From</label>
          <input class="form-input" id="studio-author" maxlength="32" value="${this.esc(this.studioForm.author)}" />
        </div>
        <div class="form-group">
          <label class="form-label" for="studio-body">Text (one line per item for lists and receipts)</label>
          <textarea class="form-textarea" id="studio-body" maxlength="340">${this.esc(this.studioForm.body)}</textarea>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div class="form-group">
            <label class="form-label" for="studio-paper">Paper</label>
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
            <label class="form-label" for="studio-cut">Cut</label>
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
          <label class="form-label" for="studio-challenge">Difficulty</label>
          <select class="form-select" id="studio-challenge">
            <option value="standard" ${this.studioForm.challengePreset === 'standard' ? 'selected' : ''}>Normal</option>
            <option value="no-guides" ${this.studioForm.challengePreset === 'no-guides' ? 'selected' : ''}>No numbers on the board</option>
            <option value="burned-water" ${this.studioForm.challengePreset === 'burned-water' ? 'selected' : ''}>Burned and wet</option>
            <option value="dirty-faded" ${this.studioForm.challengePreset === 'dirty-faded' ? 'selected' : ''}>Dirty and faded</option>
            <option value="master-missing" ${this.studioForm.challengePreset === 'master-missing' ? 'selected' : ''}>No preview, damaged, one piece lost</option>
          </select>
        </div>

        <button class="btn btn-primary btn-full" id="btn-create-and-shred">
          ${this.icon('studio-pen', 'sm')} Shred it
        </button>
      </div>
    `;
  }

  private renderShopScreen(): string {
    const { coins } = this.state;
    const giftsLeft = this.giftsLeft();
    const full = this.state.unlimitedLives || this.state.lives >= this.state.maxLives;
    const products = visibleProducts();
    return `
      <h2 class="section-heading">Shop</h2>

      <div class="shop-group">Free, for one ad</div>
      <div class="shop-trio">
        <button class="shop-tile ad" id="shop-ad-coins" ${giftsLeft === 0 ? 'disabled' : ''}>${this.icon('coin', 'lg')}<strong>+${ECONOMY.giftCoins}</strong><span>${giftsLeft} left today</span></button>
        <button class="shop-tile ad" id="shop-ad-hint">${this.icon('hint', 'lg')}<strong>+1 hint</strong><span>you have ${this.state.hints}</span></button>
        <button class="shop-tile ad" id="shop-ad-heart" ${full ? 'disabled' : ''}>${this.icon('heart', 'lg')}<strong>+1 heart</strong><span>${full ? 'all full' : `${this.state.lives} of ${this.state.maxLives}`}</span></button>
      </div>

      <div class="shop-group">For coins</div>
      <div class="shop-trio two">
        <button class="shop-tile" id="shop-coin-hint" ${coins < ECONOMY.hintPrice ? 'disabled' : ''}>${this.icon('hint', 'lg')}<strong>1 hint</strong><span class="price">${this.icon('coin', 'xs')} ${ECONOMY.hintPrice}</span></button>
        <button class="shop-tile" id="shop-coin-hearts" ${full || coins < ECONOMY.heartsPrice ? 'disabled' : ''}>${this.icon('heart', 'lg')}<strong>All hearts</strong><span class="price">${this.icon('coin', 'xs')} ${ECONOMY.heartsPrice}</span></button>
      </div>

      <div class="shop-group">Desk mats</div>
      <div class="mat-row">
        ${MATS.map((m) => {
          const owned = this.state.ownedMats.includes(m.id);
          const on = this.state.mat === m.id;
          return `<button class="mat-card ${on ? 'on' : ''}" data-mat="${m.id}" ${!owned && coins < m.price ? 'data-poor="1"' : ''}>
            <span class="mat-swatch mat-${m.id}"></span><strong>${m.name}</strong>
            <span class="price">${on ? 'In use' : owned ? 'Use' : `${this.icon('coin', 'xs')} ${m.price}`}</span></button>`;
        }).join('')}
      </div>

      <div class="shop-group">Support the archive</div>
      ${products
        .map((p) => {
          const owned =
            (p.id === 'remove_ads' && this.state.removeAds) ||
            (p.id === 'unlimited_lives' && this.state.unlimitedLives) ||
            (p.id === 'archivist_bundle' && this.state.removeAds && this.state.unlimitedLives) ||
            (p.id === 'starter_pack' && this.state.boughtStarter);
          return `
          <div class="shop-card ${p.badge ? 'featured' : ''}">
            ${p.badge ? `<span class="shop-badge">${p.badge}</span>` : ''}
            <div class="shop-icon">${this.icon(p.icon, 'lg')}</div>
            <div class="shop-info">
              <div class="shop-title">${this.esc(p.title)}</div>
              <div class="shop-sub">${this.esc(p.subtitle)}</div>
            </div>
            <button class="btn ${owned ? 'btn-secondary' : 'btn-primary'} btn-sm" data-buy-product="${p.id}" ${owned ? 'disabled' : ''}>
              ${owned ? 'Owned' : this.esc(p.priceDisplay)}
            </button>
          </div>`;
        })
        .join('')}
      <div style="display:flex;gap:8px;margin-top:12px;">
        <button class="btn btn-secondary btn-sm" style="flex:1" id="btn-restore-purchases">Restore purchases</button>
        <button class="btn btn-secondary btn-sm" style="flex:1" id="btn-privacy-settings">Privacy and ads</button>
      </div>
    `;
  }

  private showSettings(): void {
    const st = this.state;
    const seg = (name: string, options: Array<[string, string]>, current: string) =>
      `<div class="seg">${options
        .map(([v, label]) => `<button data-modal-action="${name}:${v}" class="${current === v ? 'on' : ''}">${label}</button>`)
        .join('')}</div>`;
    const again = (fn: () => void) => () => {
      fn();
      void savePlayerState(st);
      this.showSettings();
    };
    this.openModal(
      `<h2 class="modal-title">Settings</h2>
       <div class="set-row"><span>Background</span>${seg('audio', [['music', 'Music'], ['ambience', 'Room'], ['off', 'Off']], st.audioMode)}</div>
       ${st.audioMode === 'music' ? `<button class="set-track" data-modal-action="track">${this.icon('music', 'xs')} ${this.esc(soundEngine.currentTrackTitle)} <u>next</u></button>` : ''}
       <div class="set-row"><span>Sounds</span>${seg('sfx', [['on', 'On'], ['off', 'Off']], st.soundEnabled ? 'on' : 'off')}</div>
       <div class="set-row"><span>Vibration</span>${seg('hap', [['on', 'On'], ['off', 'Off']], st.hapticsEnabled ? 'on' : 'off')}</div>
       <div class="set-row"><span>Light</span>${seg('theme', [['dark', 'Evening'], ['light', 'Morning']], st.theme)}</div>
       <div class="set-row"><span>Board</span>${seg('play', [['grid', 'Grid'], ['freeform', 'Open desk']], st.playMode)}</div>
       <div class="modal-actions" style="margin-top:14px">
         <button class="btn btn-secondary btn-full btn-sm" data-modal-action="privacy">Privacy and ads</button>
         <button class="btn btn-primary btn-full" data-modal-action="close">Done</button>
       </div>`,
      {
        'audio:music': again(() => this.setAudioMode('music')),
        'audio:ambience': again(() => this.setAudioMode('ambience')),
        'audio:off': again(() => this.setAudioMode('off')),
        track: again(() => void soundEngine.nextMusicTrack()),
        'sfx:on': again(() => (soundEngine.soundEnabled = st.soundEnabled = true)),
        'sfx:off': again(() => (soundEngine.soundEnabled = st.soundEnabled = false)),
        'hap:on': again(() => (soundEngine.hapticsEnabled = st.hapticsEnabled = true)),
        'hap:off': again(() => (soundEngine.hapticsEnabled = st.hapticsEnabled = false)),
        'theme:dark': again(() => { st.theme = 'dark'; this.applyThemeToDocument(); }),
        'theme:light': again(() => { st.theme = 'light'; this.applyThemeToDocument(); }),
        'play:grid': again(() => (st.playMode = 'grid')),
        'play:freeform': again(() => (st.playMode = 'freeform')),
        privacy: () => this.showPrivacyPolicyModal(),
        close: () => this.closeModal(),
      }
    );
  }

  private pickMat(id: MatId): void {
    const mat = MATS.find((m) => m.id === id);
    if (!mat) return;
    if (!this.state.ownedMats.includes(id)) {
      if (this.state.coins < mat.price) {
        this.showToast(`${mat.price - this.state.coins} coins to go`);
        return;
      }
      this.state.coins -= mat.price;
      this.state.ownedMats.push(id);
      soundEngine.playVictory();
      this.showToast(`${mat.name} is yours`);
    } else {
      soundEngine.playClick();
    }
    this.state.mat = id;
    void savePlayerState(this.state);
    this.render();
  }

  private watchForCoins(): void {
    if (this.giftsLeft() === 0) return;
    void this.runRewardedAd('coin_gift', () => {
      this.state.gift.adsWatched += 1;
      this.state.coins += ECONOMY.giftCoins;
      void savePlayerState(this.state);
      this.showToast(`+${ECONOMY.giftCoins} coins`);
      this.render();
    });
  }

  // ==================== EVENT BINDING & DRAG ENGINE ====================

  private bindEvents(): void {
    this.root
      .querySelector('#btn-back-play')
      ?.addEventListener('click', () => this.navigate('home'));

    this.root
      .querySelector('#hud-hearts')
      ?.addEventListener('click', () => this.showHeartsInfoModal());

    this.root
      .querySelector('#hud-coins')
      ?.addEventListener('click', () => this.navigate('shop'));

    this.root.querySelector('#btn-settings')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.showSettings();
    });
    this.root.querySelector('#btn-daily')?.addEventListener('click', () => {
      if (this.dailyDone()) {
        this.showToast('Already restored. Come back tomorrow.');
        return;
      }
      soundEngine.playClick();
      const saved = this.state.savedSession;
      if (saved?.letterId === `daily-${localDayKey()}`) this.resumeSavedSession(false);
      else this.startLetter(this.dailyLetter());
    });
    this.root.querySelector('#btn-gift')?.addEventListener('click', () => this.watchForCoins());
    this.root.querySelector('#shop-ad-coins')?.addEventListener('click', () => this.watchForCoins());
    this.root.querySelector('#btn-more-papers')?.addEventListener('click', () => {
      this.archiveShown += 24;
      this.render();
    });
    this.root.querySelectorAll<HTMLElement>('[data-claim-room]').forEach((el) =>
      el.addEventListener('click', () => this.claimCollection(el.dataset.claimRoom!))
    );
    this.root.querySelectorAll<HTMLElement>('[data-mat]').forEach((el) =>
      el.addEventListener('click', () => this.pickMat(el.dataset.mat as MatId))
    );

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
        this.startLetter(this.getNextCampaignLetter());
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
          if (letter && this.isLevelUnlocked(letter.levelNumber)) {
            soundEngine.playClick();
            this.startLetter(letter);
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
          this.showToast('+1 heart');
          this.render();
        });
      });

    this.root
      .querySelector('#shop-ad-hint')
      ?.addEventListener('click', () => {
        this.runRewardedAd('free_hint', () => {
          this.state.hints += 1;
          savePlayerState(this.state);
          this.showToast('+1 hint');
          this.render();
        });
      });

    this.root
      .querySelector('#shop-coin-hint')
      ?.addEventListener('click', () => {
        if (this.state.coins < ECONOMY.hintPrice) return;
        this.state.coins -= ECONOMY.hintPrice;
        this.state.hints += 1;
        soundEngine.playSnap(2);
        savePlayerState(this.state);
        this.showToast('+1 hint');
        this.render();
      });

    this.root
      .querySelector('#shop-coin-hearts')
      ?.addEventListener('click', () => {
        if (this.state.coins < ECONOMY.heartsPrice) return;
        this.state.coins -= ECONOMY.heartsPrice;
        this.state.lives = this.state.maxLives;
        soundEngine.playSnap(4);
        savePlayerState(this.state);
        this.showToast('All hearts back');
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
        this.applyEntitlements(skus);
        this.showToast(
          skus.length > 0
            ? `Restored ${skus.length} purchase${skus.length > 1 ? 's' : ''}`
            : 'No earlier purchases found'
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
    this.startLetter(customLetter);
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

        if (!p.placed) {
          const cw = canvasEl.offsetWidth;
          const ch = canvasEl.offsetHeight;
          const clamp = (v: number, half: number, size: number) =>
            half * 2 >= size ? size / 2 : Math.max(half, Math.min(size - half, v));
          p.deskX = (clamp((p.deskX / 100) * cw, pw / 2, cw) / cw) * 100;
          p.deskY = (clamp((p.deskY / 100) * ch, ph / 2, ch) / ch) * 100;
          el.style.left = `${p.deskX.toFixed(2)}%`;
          el.style.top = `${p.deskY.toFixed(2)}%`;
        }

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
    this.deskDrag = true;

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
      this.deskDrag = false;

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

      if (moved && droppedOnMat && (piece.isDecoy || dist > snapRadius)) {
        piece.wrongPlacement = true;
        game.mistakes = Math.min(game.maxMistakes, game.mistakes + 1);
        game.combo = 0;
        soundEngine.playWrong();
        this.persistActiveSession();
        this.render();
        if (game.mistakes >= game.maxMistakes) {
          this.showSecondChanceModal();
        } else {
          this.showToast(`Not there. ${game.maxMistakes - game.mistakes} ${game.maxMistakes - game.mistakes === 1 ? 'try' : 'tries'} left.`);
        }
        return;
      }

      if (moved && !piece.isDecoy && dist <= snapRadius) {
        if (piece.rotation !== 0) {
          soundEngine.playWrong();
          game.mistakes = Math.min(game.maxMistakes, game.mistakes + 1);
          piece.wrongPlacement = true;
          this.persistActiveSession();
          this.showToast('Right place, but upside down. Tap 180° first.');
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
        this.clearSnapGlow();

        if (this.isSolved(game)) {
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


