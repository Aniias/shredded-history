export type PaperStyle =
  | 'parchment'
  | 'victorian'
  | 'telegram'
  | 'imperial'
  | 'notebook'
  | 'receipt'
  | 'shopping-list'
  | 'study-notes'
  | 'newspaper'
  | 'modern-letter';

export type DocumentCategory =
  | 'historical'
  | 'receipt'
  | 'shopping-list'
  | 'study-notes'
  | 'newspaper'
  | 'modern-letter'
  | 'photograph'
  | 'map'
  | 'poster'
  | 'blueprint'
  | 'music';

export type ShredMode = 'strip' | 'rotated-strip' | 'cross-cut';

export type ThemeMode = 'dark' | 'light';

export type BackgroundAudioMode = 'off' | 'music' | 'ambience';

export type PlayBoardMode = 'grid' | 'freeform';

export type DamageEffect = 'burned' | 'water' | 'dirty' | 'faded';

export interface ShredConfig {
  mode: ShredMode;
  cols: number;
  rows: number;
  allowRotation: boolean;
  maxMistakes: number;
  previewSeconds: number;
  /** Varied strip widths / row heights (narrow, wide, square, rectangular pieces) */
  irregularCuts?: boolean;
  /** Higher levels hide the 1, 2, 3... slot number guides */
  hideSlotNumbers?: boolean;
  /** Forensic paper damages applied to random shredded pieces in advanced levels */
  damages?: DamageEffect[];
  /** Number of permanently lost shreds in expert levels (player leaves their slots empty) */
  missingCount?: number;
  /** Expert levels skip showing the intact letter at the start (document arrives already shredded!) */
  skipIntactPreview?: boolean;
  /** Stray pieces from a different document mixed into the tray */
  decoyCount?: number;
  /** Shown as a badge; tougher levels pay more */
  tier?: 'normal' | 'tough' | 'expert';
}

export interface ReceiptItem {
  name: string;
  qty?: string;
  price: string;
}

export interface StudyNoteData {
  subject: string;
  dateLabel: string;
  topic: string;
  highlightedTerms: string[];
  bullets: string[];
  formulaBox?: string;
  marginNote: string;
}

export interface NewspaperData {
  masthead: string;
  editionLine: string;
  headline: string;
  subheadline: string;
  byline: string;
  leftColumn: string[];
  rightColumn: string[];
  caption: string;
  weatherBox: string;
}

export interface ShoppingListData {
  headerNote: string;
  items: Array<{ text: string; checked: boolean; starred?: boolean }>;
  footerReminder: string;
}

export interface HistoricalLetter {
  id: string;
  /** Stable key of the document itself, used by museum collections */
  docKey?: string;
  /** Full-page picture documents are drawn from this file */
  imageSrc?: string;
  /** Set on the daily letter (yyyy-mm-dd) */
  dailyDate?: string;
  levelNumber: number;
  chapter: number;
  chapterTitle: string;
  category: DocumentCategory;
  title: string;
  author: string;
  recipient: string;
  year: string;
  location: string;
  paperStyle: PaperStyle;
  sealColor: string;
  sealInitial: string;
  stampText?: string;
  ornament: 'compass' | 'stars' | 'quill' | 'crown' | 'music' | 'leaf' | 'bolt' | 'atom';
  headerLine: string;
  salutation: string;
  paragraphs: string[];
  closing: string;
  signature: string;
  shredConfig: ShredConfig;
  historicalFact: string;
  publicDomainNote: string;
  isCustom?: boolean;
  /** Optional rich payloads for specialized everyday documents */
  receiptData?: {
    storeName: string;
    storeSubtitle: string;
    receiptNo: string;
    cashier: string;
    items: ReceiptItem[];
    subtotal: string;
    tax: string;
    total: string;
    paymentMethod: string;
    footerNote: string;
  };
  shoppingData?: ShoppingListData;
  studyData?: StudyNoteData;
  newspaperData?: NewspaperData;
}

export interface ShredPiece {
  id: string;
  col: number;
  row: number;
  slotIndex: number;
  dataUrl: string;
  width: number;
  height: number;
  /** Exact normalized position & size on the 720x960 letter (supports irregular cuts!) */
  xFrac: number;
  yFrac: number;
  wFrac: number;
  hFrac: number;
  rotation: 0 | 180;
  /** Locked correctly in its final target position */
  placed: boolean;
  /** In Freeform mode, the player has dropped this piece incorrectly on the restoration mat */
  wrongPlacement?: boolean;
  /** In Grid Mode: slot index where player tentatively placed this piece (null = in tray) */
  currentSlot: number | null;
  /** In Freeform Desk Mode: current center X/Y in % of desk surface (0..100) */
  deskX: number;
  deskY: number;
  zIndex: number;
  trayTilt: number;
  /** Visual forensic damage applied to this shred */
  damage?: DamageEffect;
  /** True if this piece was lost in the shredder bin and never appears in tray */
  isMissing?: boolean;
  /** Belongs to another document; can never be placed */
  isDecoy?: boolean;
}

export interface LevelProgress {
  completed: boolean;
  stars: 0 | 1 | 2 | 3;
  bestTimeSec: number | null;
  bestMistakes: number | null;
}

/** Lightweight deterministic snapshot so mid-level progress survives app close / reload */
export interface SavedGameSession {
  letterId: string;
  levelNumber: number;
  customLetter?: HistoricalLetter;
  shredSeed: string;
  phase: 'inspect' | 'reconstruct';
  placedSlotIndices: number[];
  wrongPlacementPieceIds?: string[];
  rotations: Record<string, 0 | 180>;
  mistakes: number;
  lastMistakeLayout?: string | null;
  maxMistakes: number;
  combo: number;
  elapsedSec: number;
  freePeeksLeft: number;
  secondChanceUsed: boolean;
  hintsUsed?: number;
  continuesUsed?: number;
  removedDecoyIds?: string[];
  savedAt: number;
}

export type MatId = 'classic' | 'walnut' | 'velvet' | 'slate' | 'linen' | 'midnight' | 'brass';

export interface PlayerState {
  /** 2 = progress keyed by level number (L1, L2, ...) */
  schema: number;
  mat: MatId;
  ownedMats: MatId[];
  seenTools: string[];
  claimedCollections: string[];
  daily: { lastDone: string; streak: number; best: number };
  gift: { date: string; adsWatched: number };
  lossesInRow: number;
  boughtStarter?: boolean;
  lives: number;
  maxLives: number;
  lastLifeRegenAt: number;
  hints: number;
  coins: number;
  removeAds: boolean;
  unlimitedLives: boolean;
  soundEnabled: boolean;
  audioMode: BackgroundAudioMode;
  playMode: PlayBoardMode;
  hapticsEnabled: boolean;
  theme: ThemeMode;
  consentAccepted: boolean;
  progress: Record<string, LevelProgress>;
  lastPlayedLevelNumber: number;
  lastChapterId: number;
  savedSession: SavedGameSession | null;
  dailyMissions: {
    date: string;
    lettersCompleted: number;
    perfectLetters: number;
    quickLetters: number;
    claimed: { letters: boolean; perfect: boolean; quick: boolean };
  };
  completionsSinceAd: number;
  unlockedCustomStudio: boolean;
  stats: {
    lettersRestored: number;
    totalShredsPlaced: number;
    perfectRestorations: number;
  };
}

export type ScreenId =
  | 'home'
  | 'chapters'
  | 'play'
  | 'archive'
  | 'studio'
  | 'shop';

export type RewardType = 'second_chance' | 'extra_life' | 'free_hint' | 'double_coins' | 'coin_gift';

export interface ShopProduct {
  id: string;
  sku: string;
  title: string;
  subtitle: string;
  priceDisplay: string;
  badge?: string;
  type: 'non_consumable' | 'consumable';
  icon: string;
  accent: string;
  /** Coins or hints granted by consumable packs */
  grants?: { coins?: number; hints?: number };
  /** false once Google Play has answered and does not sell this item yet */
  available?: boolean;
  /** Hidden until Google Play confirms the item exists */
  needsStore?: boolean;
}


