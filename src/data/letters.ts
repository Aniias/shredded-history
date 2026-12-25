import {
  DamageEffect,
  DocumentCategory,
  HistoricalLetter,
  PaperStyle,
  ShredConfig,
} from '../types';
import { PICTURE_DOCS, PictureDoc } from './newDocs';

export interface ChapterMeta {
  id: number;
  title: string;
  subtitle: string;
  badge: string;
  accent: string;
  startLevel: number;
  endLevel: number;
}

const GRIDS: Array<[number, number]> = [
  [3, 2],
  [4, 2],
  [3, 3],
  [4, 3],
  [5, 3],
  [4, 4],
  [5, 4],
  [6, 4],
];

/**
 * Difficulty curve.
 *  - Levels 1-20 teach one tool at a time, a new one every two or three levels.
 *  - From level 21 the levels move in waves of ten: calm, then harder, with a
 *    "Tough one" on every 5th level and an "Expert" on every 10th.
 *  - Piece counts rise slowly underneath the wave (t goes 0 -> 1 by level 300).
 */
export function getShredConfigForLevel(level: number): ShredConfig {
  const make = (cols: number, rows: number, extra: Partial<ShredConfig> = {}): ShredConfig => {
    const pieces = cols * rows;
    const blind = Boolean(extra.skipIntactPreview);
    return {
      mode: rows > 1 ? 'cross-cut' : extra.allowRotation ? 'rotated-strip' : 'strip',
      cols,
      rows,
      allowRotation: false,
      maxMistakes: 3 + Math.floor(pieces / 6),
      previewSeconds: blind ? 0 : 3,
      irregularCuts: level > 3 && level % 3 !== 1,
      hideSlotNumbers: level > 4,
      tier: 'normal',
      ...extra,
    };
  };
  const flip = { allowRotation: true };
  const blind = { skipIntactPreview: true };

  switch (level) {
    case 1: return make(4, 1);
    case 2: return make(5, 1);
    case 3: return make(5, 1);
    case 4: return make(3, 2); // new: grid cut
    case 5: return make(5, 1, flip); // new: flipped strips
    case 6: return make(6, 1);
    case 7: return make(4, 2);
    case 8: return make(5, 1, { decoyCount: 2 }); // new: strays from another paper
    case 9: return make(6, 1, flip);
    case 10: return make(3, 3, { tier: 'tough' });
    case 11: return make(6, 1);
    case 12: return make(7, 1, { damages: ['burned'] }); // new: burned
    case 13: return make(4, 2, { decoyCount: 2 });
    case 14: return make(3, 2, blind); // new: no preview
    case 15: return make(4, 3, { tier: 'tough' });
    case 16: return make(7, 1);
    case 17: return make(4, 2, flip);
    case 18: return make(6, 1, { decoyCount: 3, ...flip });
    case 19: return make(3, 3, { damages: ['burned'] });
    case 20: return make(4, 3, { tier: 'expert', decoyCount: 2 });
  }

  const t = Math.min(1, (level - 20) / 280);
  const up = (from: number, to: number) => Math.round(from + (to - from) * t);
  const grid = (from: number, to: number) => GRIDS[up(from, to)];
  const late = level > 90;
  const two = (a: DamageEffect, b: DamageEffect): DamageEffect[] => (late ? [a, b] : [a]);

  switch (level % 10) {
    case 1: return make(up(6, 9), 1);
    case 2: return make(...grid(1, 4), level === 22 ? { damages: ['water'] } : {}); // new: water
    case 3: return make(up(6, 10), 1, flip);
    case 4: return make(...grid(0, 3), { decoyCount: up(2, 5) });
    case 5: return make(...grid(3, 5), { tier: 'tough', damages: two('burned', 'dirty'), ...(late ? flip : {}) });
    case 6: return make(...grid(0, 2));
    case 7: return make(...grid(1, 4), { ...blind, missingCount: 1 }); // new at 27: lost piece
    case 8: return make(up(7, 10), 1, { damages: two('water', 'faded'), ...(late ? flip : {}) });
    case 9: return make(...grid(1, 4), { ...flip, decoyCount: up(0, 3) });
    default:
      return make(...grid(4, 7), {
        tier: 'expert',
        ...blind,
        ...(late ? flip : {}),
        damages: late ? ['burned', 'water', 'dirty'] : ['burned', 'water'],
        missingCount: up(0, 3),
      });
  }
}

function chapterSubtitle(id: number): string {
  let max = 0;
  for (let l = (id - 1) * 20 + 1; l <= id * 20; l++) {
    const c = getShredConfigForLevel(l);
    max = Math.max(max, c.cols * c.rows);
  }
  return `Up to ${max} pieces`;
}

export const CHAPTERS: ChapterMeta[] = [
  { id: 1, title: 'First Fragments', subtitle: 'Learn the tools: flips, grids, fire and strays', badge: 'CH 01', accent: '#d97706', startLevel: 1, endLevel: 20 },
  { id: 2, title: 'Paper & Ink', subtitle: 'Water damage and the first lost pieces', badge: 'CH 02', accent: '#b45309', startLevel: 21, endLevel: 40 },
  { id: 3, title: 'Flipped Edges', subtitle: chapterSubtitle(3), badge: 'CH 03', accent: '#7c3aed', startLevel: 41, endLevel: 60 },
  { id: 4, title: 'City Chronicles', subtitle: chapterSubtitle(4), badge: 'CH 04', accent: '#2563eb', startLevel: 61, endLevel: 80 },
  { id: 5, title: 'The Quiet Desk', subtitle: chapterSubtitle(5), badge: 'CH 05', accent: '#0d9488', startLevel: 81, endLevel: 100 },
  { id: 6, title: 'Cross-Cut Awakening', subtitle: chapterSubtitle(6), badge: 'CH 06', accent: '#059669', startLevel: 101, endLevel: 120 },
  { id: 7, title: 'Double Blades', subtitle: chapterSubtitle(7), badge: 'CH 07', accent: '#dc2626', startLevel: 121, endLevel: 140 },
  { id: 8, title: 'Narrow Ribbons', subtitle: chapterSubtitle(8), badge: 'CH 08', accent: '#9333ea', startLevel: 141, endLevel: 160 },
  { id: 9, title: 'Scorched Archive', subtitle: chapterSubtitle(9), badge: 'CH 09', accent: '#ea580c', startLevel: 161, endLevel: 180 },
  { id: 10, title: 'Ninefold Embers', subtitle: chapterSubtitle(10), badge: 'CH 10', accent: '#ca8a04', startLevel: 181, endLevel: 200 },
  { id: 11, title: 'Rain-Soaked Vault', subtitle: chapterSubtitle(11), badge: 'CH 11', accent: '#0284c7', startLevel: 201, endLevel: 220 },
  { id: 12, title: 'Flooded Folios', subtitle: chapterSubtitle(12), badge: 'CH 12', accent: '#6d28d9', startLevel: 221, endLevel: 240 },
  { id: 13, title: 'Dust & Grime', subtitle: chapterSubtitle(13), badge: 'CH 13', accent: '#78350f', startLevel: 241, endLevel: 260 },
  { id: 14, title: 'Stained Threads', subtitle: chapterSubtitle(14), badge: 'CH 14', accent: '#c2410c', startLevel: 261, endLevel: 280 },
  { id: 15, title: 'Faded Ink', subtitle: chapterSubtitle(15), badge: 'CH 15', accent: '#475569', startLevel: 281, endLevel: 300 },
  { id: 16, title: 'Missing Evidence', subtitle: chapterSubtitle(16), badge: 'CH 16', accent: '#7e22ce', startLevel: 301, endLevel: 320 },
  { id: 17, title: 'Lost Fragments', subtitle: chapterSubtitle(17), badge: 'CH 17', accent: '#9f1239', startLevel: 321, endLevel: 340 },
  { id: 18, title: 'Grand Curator', subtitle: chapterSubtitle(18), badge: 'CH 18', accent: '#15803d', startLevel: 341, endLevel: 360 },
  { id: 19, title: 'Labyrinth of Ashes', subtitle: chapterSubtitle(19), badge: 'CH 19', accent: '#b45309', startLevel: 361, endLevel: 380 },
  { id: 20, title: 'Eternal Archive', subtitle: chapterSubtitle(20), badge: 'CH 20', accent: '#d97706', startLevel: 381, endLevel: 400 },
];

// ============================================================================
// HANDCRAFTED SIGNATURE PUBLIC DOMAIN HISTORICAL LETTERS (12 CORE TREASURES)
// ============================================================================
const SIGNATURE_HISTORICAL: Array<Omit<HistoricalLetter, 'levelNumber' | 'chapter' | 'chapterTitle' | 'shredConfig'>> = [
  {
    id: 'davinci-1482',
    category: 'historical',
    title: 'The Genius Applies for Work',
    author: 'Leonardo da Vinci',
    recipient: 'Ludovico Sforza, Duke of Milan',
    year: 'c. 1482',
    location: 'Florence & Milan',
    paperStyle: 'parchment',
    sealColor: '#8f2424',
    sealInitial: 'L',
    ornament: 'compass',
    headerLine: 'MILAN • ARCHIVE FOLIO I',
    salutation: 'Most Illustrious Lord,',
    paragraphs: [
      'Having now sufficiently considered the specimens of all those who proclaim themselves skilled contrivers of instruments of war, I shall endeavor to make myself understood by Your Excellency.',
      'I have plans for bridges, very light and strong, and suitable for carrying very easily. In time of peace I believe I can give perfect satisfaction in architecture, both public and private.',
      'I can further execute sculpture in marble, bronze, or clay, and also in painting whatever may be done, as well as any other, be he whom he may.',
    ],
    closing: 'Your humble servant,',
    signature: 'Leonardo da Vinci',
    historicalFact: 'Written around age 30, this famous letter is widely regarded as the earliest surviving professional résumé in history.',
    publicDomainNote: 'Adapted and shortened from the public domain original. Leonardo da Vinci (1452–1519).',
  },
  {
    id: 'galileo-1610',
    category: 'historical',
    title: 'Moons Around Jupiter',
    author: 'Galileo Galilei',
    recipient: 'Cosimo II de’ Medici',
    year: 'March 1610',
    location: 'Padua, Italy',
    paperStyle: 'parchment',
    sealColor: '#1f4273',
    sealInitial: 'G',
    ornament: 'stars',
    headerLine: 'SIDEREUS NUNCIUS • PADUA 1610',
    salutation: 'Most Serene Prince,',
    paragraphs: [
      'Great indeed are the things which in this brief treatise I propose for observation and consideration by all students of nature.',
      'By the aid of a spyglass lately devised by me, I have beheld four stars never seen from the creation of the world up to our own time, revolving about the planet Jupiter.',
      'These new wanderers move swiftly along their paths, proving beyond all doubt that the heavens hold wonders far beyond ancient belief.',
    ],
    closing: 'Most devotedly,',
    signature: 'Galileo Galilei',
    historicalFact: 'Galileo discovered Io, Europa, Ganymede, and Callisto through his handmade telescope in 1610.',
    publicDomainNote: 'Adapted and shortened from the public domain original. Galileo Galilei (1564–1642).',
  },
  {
    id: 'franklin-1752',
    category: 'historical',
    title: 'Catching Lightning in a Kite',
    author: 'Benjamin Franklin',
    recipient: 'Peter Collinson, Royal Society',
    year: 'October 19, 1752',
    location: 'Philadelphia',
    paperStyle: 'victorian',
    sealColor: '#7a4b1e',
    sealInitial: 'B',
    stampText: 'ROYAL SOCIETY',
    ornament: 'bolt',
    headerLine: 'PHILADELPHIA • OCT. 19, 1752',
    salutation: 'Dear Sir,',
    paragraphs: [
      'As frequent mention is made in public papers from Europe of the success of the Philadelphia experiment for drawing the electric fire from clouds, it may be agreeable to know how it is performed.',
      'Make a small cross of two light strips of cedar, tied to the four corners of a large silk handkerchief. Fix a sharp pointed wire to the top of the upright stick.',
      'As soon as any of the thunderclouds come over the kite, the pointed wire will draw the electric fire from them, and a key tied to the twine will yield a living spark.',
    ],
    closing: 'I am, with great respect,',
    signature: 'B. Franklin',
    historicalFact: 'Franklin never says in the letter that he flew the kite himself. A scientist in St. Petersburg was killed trying something similar the next year.',
    publicDomainNote: 'Adapted and shortened from the public domain original. Benjamin Franklin (1706–1790).',
  },
  {
    id: 'elizabeth-1588',
    category: 'historical',
    title: 'Before the Spanish Armada',
    author: 'Queen Elizabeth I',
    recipient: 'The Land Forces at Tilbury',
    year: 'August 9, 1588',
    location: 'Tilbury, Essex',
    paperStyle: 'imperial',
    sealColor: '#991b1b',
    sealInitial: 'E',
    ornament: 'crown',
    headerLine: 'ROYAL DISPATCH • TILBURY 1588',
    salutation: 'My Loving People,',
    paragraphs: [
      'We have been persuaded by some that are careful of our safety to take heed how we commit ourselves to armed multitudes; but I assure you I do not desire to live to distrust my faithful and loving people.',
      'I am come amongst you at this time, not for my recreation and disport, but being resolved, in the midst and heat of the battle, to live and die amongst you all.',
      'I know I have the body of a weak and feeble woman; but I have the heart and stomach of a king, and of a king of England too.',
    ],
    closing: 'Given under our Royal Hand,',
    signature: 'Elizabeth R.',
    historicalFact: 'Delivered on horseback as the Spanish Armada approached England, becoming one of England’s most famous speeches.',
    publicDomainNote: 'Adapted and shortened from the public domain original. Queen Elizabeth I (1533–1603).',
  },
  {
    id: 'douglass-1848',
    category: 'historical',
    title: 'An Open Letter on Liberty',
    author: 'Frederick Douglass',
    recipient: 'Published in The North Star',
    year: 'September 3, 1848',
    location: 'Rochester, New York',
    paperStyle: 'victorian',
    sealColor: '#1e3a5f',
    sealInitial: 'F',
    stampText: 'THE NORTH STAR',
    ornament: 'quill',
    headerLine: 'ROCHESTER • SEPTEMBER 3, 1848',
    salutation: 'Sir,',
    paragraphs: [
      'The long and intimate, though by no means friendly, relation which unhappily subsisted between you and myself leads me to hope that you will easily account for the great liberty which I now take in addressing you.',
      'I have selected this day on which to address you, because it is the anniversary of my emancipation—ten years since I stepped into the light of freedom.',
      'I am your fellow man, but not your slave. Every soul is born with the same sacred right to stand upright under the open sky.',
    ],
    closing: 'With no malice, only truth,',
    signature: 'Frederick Douglass',
    historicalFact: 'Published on the 10th anniversary of Douglass’s escape from slavery and reprinted across America and Europe.',
    publicDomainNote: 'Adapted and shortened from the public domain original. Frederick Douglass (1818–1895).',
  },
  {
    id: 'lincoln-1864',
    category: 'historical',
    title: 'Consolation on the Altar of Freedom',
    author: 'Abraham Lincoln',
    recipient: 'Mrs. Lydia Bixby, Boston',
    year: 'November 21, 1864',
    location: 'Executive Mansion, Washington',
    paperStyle: 'imperial',
    sealColor: '#2d3b4e',
    sealInitial: 'A',
    stampText: 'EXECUTIVE MANSION',
    ornament: 'quill',
    headerLine: 'EXECUTIVE MANSION • NOV. 21, 1864',
    salutation: 'Dear Madam,',
    paragraphs: [
      'I feel how weak and fruitless must be any word of mine which should attempt to beguile you from the grief of a loss so overwhelming.',
      'I pray that our Heavenly Father may assuage the anguish of your bereavement, and leave you only the cherished memory of the loved and lost.',
      'And the solemn pride that must be yours to have laid so costly a sacrifice upon the altar of freedom.',
    ],
    closing: 'Yours, very sincerely and respectfully,',
    signature: 'A. Lincoln',
    historicalFact: 'Praised alongside the Gettysburg Address as a masterpiece of concise American prose.',
    publicDomainNote: 'Adapted and shortened from the public domain original. Abraham Lincoln (1809–1865).',
  },
  {
    id: 'beethoven-1802',
    category: 'historical',
    title: 'The Heiligenstadt Testament',
    author: 'Ludwig van Beethoven',
    recipient: 'To His Brothers Carl & Johann',
    year: 'October 6, 1802',
    location: 'Heiligenstadt, Vienna',
    paperStyle: 'parchment',
    sealColor: '#5c2626',
    sealInitial: 'B',
    ornament: 'music',
    headerLine: 'HEILIGENSTADT • OCT. 6, 1802',
    salutation: 'For my brothers to be read after my death,',
    paragraphs: [
      'O ye men who think or say that I am malevolent, stubborn, or misanthropic, how greatly do ye wrong me. You do not know the secret cause which makes me seem that way.',
      'For six years now I have been hopelessly afflicted, losing that very sense which should be more perfect in me than in others—my hearing.',
      'It was only my Art that held me back. Ah, it seemed to me impossible to leave the world until I had brought forth all that I felt was within me.',
    ],
    closing: 'With joy I hasten to meet my music,',
    signature: 'Ludwig van Beethoven',
    historicalFact: 'Found hidden inside Beethoven’s desk after his death in 1827, revealing the courage behind his symphonies.',
    publicDomainNote: 'Adapted and shortened from the public domain original. Ludwig van Beethoven (1770–1827).',
  },
  {
    id: 'austen-1813',
    category: 'historical',
    title: 'My Own Darling Child',
    author: 'Jane Austen',
    recipient: 'Cassandra Austen',
    year: 'January 29, 1813',
    location: 'Chawton, Hampshire',
    paperStyle: 'victorian',
    sealColor: '#7c2d52',
    sealInitial: 'J',
    ornament: 'quill',
    headerLine: 'CHAWTON • JANUARY 29, 1813',
    salutation: 'My dearest Cassandra,',
    paragraphs: [
      'I want to tell you that I have got my own darling child from London. The first copy of Pride and Prejudice has arrived in our hands at last.',
      'I must confess that I think Elizabeth Bennet as delightful a creature as ever appeared in print, and how I shall be able to tolerate those who do not like her, I do not know.',
      'The work is rather too light, and bright, and sparkling; it wants shade—yet my heart is quite full of quiet delight tonight.',
    ],
    closing: 'Ever yours affectionately,',
    signature: 'Jane Austen',
    historicalFact: 'Celebrates the exact week Pride and Prejudice arrived in print in January 1813.',
    publicDomainNote: 'Adapted and shortened from the public domain original. Jane Austen (1775–1817).',
  },
  {
    id: 'vangogh-1888',
    category: 'historical',
    title: 'The Stars Always Make Me Dream',
    author: 'Vincent van Gogh',
    recipient: 'Theo van Gogh',
    year: 'July 9, 1888',
    location: 'Arles, France',
    paperStyle: 'notebook',
    sealColor: '#1d4ed8',
    sealInitial: 'V',
    ornament: 'stars',
    headerLine: 'ARLES • SUMMER 1888',
    salutation: 'My dear Theo,',
    paragraphs: [
      'For my part I know nothing with any certainty, but the sight of the stars makes me dream, in as simple a way as I dream about the black dots representing towns and villages on a map.',
      'Why, I ask myself, should the shining dots of the sky not be as accessible as the black dots on the map of France?',
      'Night is much more alive and richly colored than the day. I often think that cobalt blue and glowing yellow hold the truest peace.',
    ],
    closing: 'With a warm handshake,',
    signature: 'Vincent',
    historicalFact: 'Vincent wrote over 650 letters to his brother Theo—a timeless portrait of artistic devotion.',
    publicDomainNote: 'Adapted and shortened from the public domain original. Vincent van Gogh (1853–1890).',
  },
  {
    id: 'darwin-1859',
    category: 'historical',
    title: 'Endless Forms Most Beautiful',
    author: 'Charles Darwin',
    recipient: 'Joseph Dalton Hooker',
    year: 'November 1859',
    location: 'Down House, Kent',
    paperStyle: 'notebook',
    sealColor: '#1f5e3b',
    sealInitial: 'C',
    stampText: 'NATURAL HISTORY',
    ornament: 'leaf',
    headerLine: 'DOWN HOUSE • NOVEMBER 1859',
    salutation: 'My dear Hooker,',
    paragraphs: [
      'At last the volume is bound and ready to face the judgment of the scientific world, after twenty years of patient notes and doubt.',
      'There is grandeur in this view of life, with its several powers, having been originally breathed into a few forms or into one.',
      'Whilst this planet has gone cycling on according to the fixed law of gravity, from so simple a beginning endless forms most beautiful and most wonderful have been evolved.',
    ],
    closing: 'Ever yours sincerely,',
    signature: 'Ch. Darwin',
    historicalFact: 'Darwin refined his notes for two decades before sharing On the Origin of Species in 1859.',
    publicDomainNote: 'Adapted and shortened from the public domain original. Charles Darwin (1809–1882).',
  },
  {
    id: 'tesla-1899',
    category: 'historical',
    title: 'Lightning Across the Earth',
    author: 'Nikola Tesla',
    recipient: 'Colorado Springs Lab Log',
    year: 'July 3, 1899',
    location: 'Colorado Springs',
    paperStyle: 'telegram',
    sealColor: '#0f4c5c',
    sealInitial: 'T',
    stampText: 'LAB ARCHIVE 1899',
    ornament: 'bolt',
    headerLine: 'EXPERIMENTAL STATION • JULY 1899',
    salutation: 'Archival Field Dispatch,',
    paragraphs: [
      'Last night a violent electrical storm swept across the plain, affording an observation of the highest significance for wireless transmission.',
      'As the storm receded over two hundred miles away, my instruments recorded rhythmic stationary waves pulsing right through the body of the Earth itself.',
      'It is now certain: not merely messages, but energy itself may one day be whispered across oceans without a single strand of wire.',
    ],
    closing: 'Recorded at midnight,',
    signature: 'Nikola Tesla',
    historicalFact: 'In Colorado Springs in 1899, Tesla documented terrestrial stationary waves decades before global wireless networks.',
    publicDomainNote: 'Adapted and shortened from the public domain original. Nikola Tesla (1856–1943, 1899 notes).',
  },
  {
    id: 'curie-1898',
    category: 'historical',
    title: 'A Faint Blue Glow in the Dark',
    author: 'Marie Skłodowska-Curie',
    recipient: 'French Academy of Sciences',
    year: 'December 26, 1898',
    location: 'Rue Lhomond, Paris',
    paperStyle: 'telegram',
    sealColor: '#3b2e7e',
    sealInitial: 'M',
    stampText: 'PARIS ACADEMY',
    ornament: 'atom',
    headerLine: 'PARIS • DECEMBER 26, 1898',
    salutation: 'To the Academy of Sciences,',
    paragraphs: [
      'After months of refining tons of pitchblende ore in our modest shed, Pierre and I believe we have isolated a new, extraordinarily active chemical element.',
      'We propose to name this new substance Radium. In the quiet darkness of the laboratory, its tiny glass vials shine with a spontaneous, fairy-like bluish luminescence.',
      'We ask the Academy to examine our results, and to excuse the smallness of the sample. The rest is still hidden in many sacks of ore.',
    ],
    closing: 'Respectfully submitted,',
    signature: 'Marie Curie',
    historicalFact: 'Marie Curie was the first person to win two Nobel Prizes in two different sciences (Physics & Chemistry).',
    publicDomainNote: 'Adapted and shortened from the public domain original. Marie Curie (1867–1934, 1898 note).',
  },
];

// ============================================================================
// CURATED POOLS FOR 400 UNIQUE REAL-WORLD & HISTORICAL DOCUMENTS
// ============================================================================

const RECEIPT_STORES: Array<{
  name: string;
  sub: string;
  stamp: string;
  items: Array<[string, number]>;
}> = [
  { name: 'SUNRISE ARTISAN BAKERY', sub: '14 Maple Lane • Fresh Daily', stamp: 'PAID', items: [['Country Sourdough Loaf', 5.8], ['Almond Croissant', 4.25], ['Cinnamon Brioche Roll', 3.9], ['House Roast Espresso', 3.5], ['Wildflower Honey Jar', 7.4]] },
  { name: 'HARBOR BOOKSHOP & CAFE', sub: '88 Pier St • Independent Books', stamp: 'VERIFIED', items: [['Pocket Atlas of Stars', 14.5], ['Linen Field Notebook', 9.2], ['Brass Bookmark Clip', 4.75], ['Earl Grey Loose Tea', 6.4], ['Fountain Pen Ink Blue', 8.9]] },
  { name: 'GREENLEAF CORNER MARKET', sub: '220 Oak Ave • Organic Grocer', stamp: 'FRESH', items: [['Honeycrisp Apples 1kg', 4.6], ['Oat Milk Barista 1L', 3.95], ['Aged Cheddar Wedge', 6.8], ['Fresh Basil Bunch', 2.45], ['Extra Virgin Olive Oil', 11.5]] },
  { name: 'OLD TOWN HARDWARE CO.', sub: '19 Foundry Rd • Est. 1954', stamp: 'FINAL', items: [['Brass Picture Hooks', 3.4], ['Wood Glue 250ml', 5.6], ['Sandpaper Assortment', 4.9], ['Linen Masking Tape', 3.85], ['Pocket Tape Measure', 7.25]] },
  { name: 'BOTANICA FLOWER STALL', sub: 'Central Plaza • Morning Cut', stamp: 'GIFT', items: [['Dried Lavender Bundle', 6.5], ['White Peony Stems', 12.0], ['Terracotta Planter', 8.75], ['Potting Soil Bag 2L', 5.2], ['Kraft Wrapping Paper', 2.5]] },
  { name: 'MIDNIGHT VINYL & RECORDS', sub: '402 Mercer St • Hi-Fi Audio', stamp: 'RARE', items: [['Ambient Piano LP 180g', 24.0], ['Anti-Static Brush', 11.5], ['Protective Inner Sleeves', 7.8], ['Jazz Quartet 7-Inch', 9.5], ['Canvas Tote Bag', 6.0]] },
  { name: 'APOTHECARY & TEA HOUSE', sub: '77 Willow Row • Botanicals', stamp: 'HERBAL', items: [['Chamomile Blossom Tin', 8.4], ['Cedarwood Soy Candle', 14.2], ['Sea Salt Hand Balm', 9.6], ['Ceramic Tea Infuser', 11.0], ['Peppermint Drops', 4.25]] },
  { name: 'ARTIST ATELIER SUPPLIES', sub: '55 Gallery Way • Fine Arts', stamp: 'STUDIO', items: [['Cold-Press Sketchpad', 12.8], ['Prussian Blue Gouache', 6.9], ['Kolinsky Round Brush #4', 9.4], ['Charcoal Willow Sticks', 5.5], ['Kneaded Eraser Pack', 2.8]] },
  { name: 'GRAND CENTRAL TICKET OFFICE', sub: 'Platform 4 • Regional Rail', stamp: 'BOARDED', items: [['Scenic Coastal Express', 28.5], ['Window Seat Upgrade', 6.0], ['Dining Car Tea Voucher', 5.5], ['Luggage Locker Pass', 4.0], ['City Tram Day Card', 7.2]] },
  { name: 'CLOCKMAKER & REPAIR SHOP', sub: '12 Belltower Sq • Precision', stamp: 'SERVICED', items: [['Watch Crystal Polish', 15.0], ['Leather Strap 20mm', 22.5], ['Spring Bar Replacement', 4.5], ['Mainspring Calibration', 18.0], ['Microfiber Cloth', 3.25]] },
  { name: 'PAPER MILL STATIONERS', sub: '310 Elm Blvd • Fine Papers', stamp: 'ARCHIVAL', items: [['Cotton Letter Sheets 50', 11.4], ['Burgundy Sealing Wax', 6.8], ['Brass Monogram Stamp', 16.5], ['Airmail Envelopes 20', 5.4], ['Archival Archiving Glue', 4.9]] },
  { name: 'MOUNTAIN TRAIL OUTFITTERS', sub: '9 Ridge Rd • Base Camp', stamp: 'OUTDOOR', items: [['Insulated Steel Flask', 19.5], ['Topographic Trail Map', 8.2], ['Wool Hiking Socks', 12.4], ['Pocket Brass Compass', 14.8], ['Trail Mix Pouch', 4.6]] },
];

const SHOPPING_TEMPLATES = [
  { title: 'Sunday Morning Brunch', items: ['Fresh strawberries & figs', 'Warm sourdough baguette', 'Free-range farm eggs', 'Salted French butter', 'Ground Ethiopian coffee', 'Pure maple syrup', 'Sparkling mineral water'], note: 'Don’t forget the reusable canvas bag!' },
  { title: 'Rainy Day Cozy Pantry', items: ['Red lentils & chickpeas', 'Fresh ginger root', 'Cinnamon sticks & cloves', 'Chamomile herbal tea', 'Dark chocolate 70%', 'Oats for apple crumble', 'Beeswax dinner candles'], note: 'Pick up before 5pm rainstorm.' },
  { title: 'Art Studio Restock', items: ['300gsm watercolor block', 'Burnt sienna pigment tube', 'Fine black archival liner', 'Paper masking tape', 'Natural sea sponge', 'Wooden mixing palette', 'Glass rinse jars'], note: 'Check if student discount applies.' },
  { title: 'Balcony Herb Garden', items: ['Sweet basil seedlings', 'Fresh rosemary pot', 'Organic compost soil', 'Small brass watering can', 'Clay drainage pebbles', 'Wooden plant markers', 'Climbing jasmine trellis'], note: 'Ask nursery about morning sun.' },
  { title: 'Weekend Cabin Trip', items: ['Whole bean coffee & grinder', 'Marshmallows & graham crackers', 'Wool socks (2 pairs)', 'Headlamp AAA batteries', 'Pocket first-aid pouch', 'Sketchbook & 2B pencils', 'Paperback mystery novel'], note: 'Leave city by 7:30 AM sharp!' },
  { title: 'Homemade Pasta Night', items: ['00 Italian pastry flour', 'San Marzano tomatoes', 'Fresh mozzarella ball', 'Garlic cloves & shallots', 'Parmigiano-Reggiano wedge', 'Fresh flat-leaf parsley', 'Tiramisu ladyfingers'], note: 'Chill bowls 20 mins before serving.' },
  { title: 'Quiet Study Desk Setup', items: ['Warm amber desk lamp bulb', 'College-ruled refill pads', 'Pastel yellow highlighters', 'Fountain pen cartridges', 'Ceramic mug coaster', 'Index study flashcards', 'Brass binder clips'], note: 'Keep desk clutter-free!' },
  { title: 'Autumn Baking Checklist', items: ['Honeycrisp baking apples', 'Unbleached brown sugar', 'Ground cardamom & nutmeg', 'Unsalted creamery butter', 'Raw pecan halves', 'Vanilla bean pods', 'Parchment baking sheets'], note: 'Preheat oven to 180°C first.' },
  { title: 'Picnic in the Park', items: ['Woven picnic blanket', 'Brie & seeded crackers', 'Green seedless grapes', 'Homemade lemonade bottle', 'Paper napkins & knife', 'Portable chess set', 'Sunscreen & linen hat'], note: 'Meet near the west oak tree at 2pm.' },
  { title: 'Tea Tasting Evening', items: ['Jasmine silver needle tea', 'Aged oolong loose leaf', 'Lemon verbena sprigs', 'Shortbread butter biscuits', 'Raw blossom honey', 'Small porcelain teacups', 'Hourglass 3-min timer'], note: 'Boil filtered water to 85°C.' },
];

const STUDY_TOPICS = [
  { subject: 'ASTRONOMY 101', topic: 'Kepler’s Laws of Planetary Motion', terms: ['Ellipse', 'Perihelion', 'Orbital Period'], bullets: ['Every planet orbits the Sun in an ellipse, with the Sun located at one of the two focal points.', 'A line joining a planet and the Sun sweeps out equal areas during equal intervals of time.', 'The square of a planet’s orbital period is directly proportional to the cube of its semi-major axis.'], formula: 'T² = (4π² / GM) · a³', margin: 'Midterm!' },
  { subject: 'OPTICS & LIGHT', topic: 'Prism Dispersion & Refraction', terms: ['Snell’s Law', 'Wavelength', 'Spectrum'], bullets: ['White sunlight is a superposition of visible wavelengths from violet (380nm) to red (700nm).', 'Shorter wavelengths bend more steeply through glass, fanning light into a continuous rainbow.', 'Refraction occurs because light slows down when entering a denser transparent medium.'], formula: 'n₁ · sin(θ₁) = n₂ · sin(θ₂)', margin: 'Lab #4' },
  { subject: 'BOTANY SEMINAR', topic: 'Photosynthesis & Leaf Stomata', terms: ['Chlorophyll', 'ATP', 'Stomata'], bullets: ['Chloroplasts absorb red and blue photons while reflecting green light, giving foliage its color.', 'Microscopic stomata on the leaf underside regulate carbon dioxide intake and water vapor release.', 'Light-dependent reactions split water molecules, releasing breathable oxygen into the atmosphere.'], formula: '6CO₂ + 6H₂O + Light → C₆H₁₂O₆ + 6O₂', margin: 'Key Eq!' },
  { subject: 'MUSIC THEORY II', topic: 'Harmonic Intervals & Pentatonic Calm', terms: ['Consonance', 'Perfect Fifth', 'Cadence'], bullets: ['The pentatonic scale removes dissonant semitones, creating open, universally soothing melodies.', 'A perfect fifth corresponds to a clean 3:2 frequency ratio, anchoring Western and Eastern harmony.', 'Slow arpeggiated major-seventh chords evoke warmth, reflection, and gentle cognitive focus.'], formula: 'f₅ / f₁ = 3 : 2  (Perfect Fifth)', margin: 'Listen!' },
  { subject: 'ARCHITECTURE 204', topic: 'Roman Arches & Load Distribution', terms: ['Keystone', 'Voussoir', 'Compression'], bullets: ['A semicircular arch channels vertical weight outward and downward along pure compressive forces.', 'The wedge-shaped central keystone locks all neighboring stones into equilibrium without mortar.', 'Paired with thick abutments, arches enabled aqueducts and cathedrals to span vast open spaces.'], formula: 'ΣF_vertical = 0  |  Thrust = H', margin: 'Sketch!' },
  { subject: 'WORLD GEOGRAPHY', topic: 'Trade Winds & Ocean Gyres', terms: ['Coriolis Effect', 'Equatorial Drift', 'Gyre'], bullets: ['Uneven solar heating warms equatorial air, driving rising convection and steady surface trade winds.', 'Earth’s rotation deflects moving air and water clockwise in the Northern Hemisphere.', 'Historic sailing ships relied on these predictable wind belts to cross oceans reliably.'], formula: 'F_coriolis = -2m (ω × v)', margin: 'Map Q!' },
  { subject: 'CHEMISTRY 102', topic: 'Periodic Families & Noble Gases', terms: ['Valence Shell', 'Octet Rule', 'Inertness'], bullets: ['Elements in the same vertical column share identical outer-electron counts and chemical behavior.', 'Noble gases such as neon and argon possess full valence shells, resisting ordinary reactions.', 'Atomic radius shrinks across a period as rising nuclear charge pulls electrons tighter inward.'], formula: 'PV = n · R · T  (Ideal Gas)', margin: 'Review!' },
  { subject: 'CALCULUS I', topic: 'Fundamental Theorem of Calculus', terms: ['Derivative', 'Integral', 'Continuity'], bullets: ['Differentiation measures instantaneous rate of change—the exact slope of a curve at one point.', 'Integration accumulates infinitely thin slices to compute exact area, volume, or distance traveled.', 'The Fundamental Theorem proves differentiation and integration are exact inverse operations.'], formula: '∫[a→b] f′(x) dx = f(b) - f(a)', margin: 'Core!' },
  { subject: 'MARINE BIOLOGY', topic: 'Bioluminescence in the Deep Sea', terms: ['Luciferin', 'Abyssal Zone', 'Cold Light'], bullets: ['Below 200 meters sunlight vanishes, yet over 75% of deep-sea organisms produce living light.', 'The chemical oxidation of luciferin emits almost zero heat—nearly 100% pure luminous efficiency.', 'Blue-green wavelengths travel farthest through seawater, serving as signals and camouflage.'], formula: 'Luciferin + O₂ → Light + Oxyluciferin', margin: 'Essay!' },
  { subject: 'COGNITIVE SCIENCE', topic: 'Flow State & Tactile Focus', terms: ['Attention', 'Feedback Loop', 'Calm Flow'], bullets: ['Flow emerges when task challenge stays delicately balanced just above current comfort skill.', 'Clear visual landmarks and immediate tactile feedback quiet anxious mind-wandering.', 'Brief mindful puzzle sessions lower stress hormones and strengthen spatial pattern memory.'], formula: 'Flow = Skill ≈ Challenge + Feedback', margin: '★ Note' },
];

const NEWSPAPER_STORIES = [
  { masthead: 'THE DAILY CHRONICLE', headline: 'SKY BALLOON SOARS ABOVE PARIS', sub: 'Thousands Gaze Upward as Silk Sphere Drifts Into Autumn Clouds', left: ['Yesterday afternoon a vast painted linen balloon rose gently above the rooftops of Paris before an astonished crowd of scholars and citizens.', 'Guided only by warmed air from a brazier of straw, the bright vessel climbed higher than the cathedral spires, proving humanity may leave the ground.'], right: ['Observers along the Seine waved handkerchiefs as the craft drifted five miles across gardens and vineyards before landing softly in a meadow.', 'Academy scientists declared the voyage a triumph of quiet patience and atmospheric inquiry.'], caption: 'Engraving of the silk ascent over the river gardens.', weather: 'AUTUMN SKIES: Crisp air, light westerly breeze.' },
  { masthead: 'THE MARITIME GAZETTE', headline: 'TRANSATLANTIC CABLE SPEAKS!', sub: 'First Electric Greeting Travels Beneath Two Thousand Miles of Ocean', left: ['At dawn this morning, delicate brass galvanometers flickered in unison across both sides of the Atlantic Ocean, carrying greetings in minutes rather than weeks.', 'After years of storms and snapped lines, steamships successfully laid insulated copper wire along the deep ocean floor.'], right: ['Merchants, families, and scientists gathered outside the telegraph hall to witness the ribbon of dots and dashes arrive.', 'Editors hailed the underwater thread as a bridge of peace linking distant continents.'], caption: 'Steamship paying out insulated deep-sea telegraph cable.', weather: 'COASTAL OUTLOOK: Calm swells, clear horizon.' },
  { masthead: 'THE OBSERVATORY TIMES', headline: 'GREAT COMET RETURNS TONIGHT', sub: 'Luminous Silver Tail Stretches Across Eastern Horizon Before Dawn', left: ['Astronomers at the hilltop observatory report that the celebrated periodic comet has arrived precisely on schedule after seventy-six years in deep space.', 'Visible even to the unaided eye, its pale silver plume arcs gracefully past the winter constellations.'], right: ['City lamplighters dimmed promenade lanterns for an hour so families could admire the celestial visitor from park benches.', 'Sketches sent by readers will be preserved in the Royal Archive.'], caption: 'Telescopic plate showing the twin dust and ion tails.', weather: 'NIGHT VIEWING: Cloudless skies after midnight.' },
  { masthead: 'THE METROPOLIS HERALD', headline: 'GRAND PUBLIC LIBRARY OPENS DOORS', sub: 'Forty Thousand Volumes Welcome Citizens Under Vaulted Glass Roof', left: ['With the turning of a single brass key at nine o’clock, the new marble reading hall opened freely to students, artisans, and dreamers alike.', 'Natural daylight pours through arched skylights onto oak tables lined with green banker’s lamps.'], right: ['The chief librarian noted that every manuscript—from ancient star charts to neighborhood journals—now belongs equally to all.', 'Over two thousand readers signed the guest ledger before noon.'], caption: 'Main reading gallery beneath the sunlit iron dome.', weather: 'CITY FORECAST: Mild sunshine, gentle afternoon warmth.' },
  { masthead: 'THE SCIENTIFIC MERCURY', headline: 'SUNLIGHT CAPTURED ON SILVER PLATE', sub: 'New Photographic Craft Preserves Fleeting Street Scenes Forever', left: ['A quiet revolution in visual memory was unveiled this week as silver-coated copper plates captured rooftops and trees with microscopic sharpness.', 'Unlike ink sketches, the light-drawn image records every cobblestone and shadow directly from nature.'], right: ['Portrait studios and botanical societies alike foresee a new age in which distant mountains and loved faces may be preserved without fading.', 'Chemists continue refining exposure times from minutes down to seconds.'], caption: 'Early brass camera obscura mounted on walnut tripod.', weather: 'STUDIO LIGHT: Bright diffused morning clouds.' },
  { masthead: 'THE ALPINE DISPATCH', headline: 'MOUNTAIN RAILWAY REACHES SUMMIT', sub: 'Cogwheel Carriage Climbs Above the Pine Line in Smooth Ascent', left: ['Cheers echoed across the snow-dusted valley yesterday as the gleaming brass locomotive climbed the final switchback into the cloud station.', 'Engineered with interlocking steel teeth, the train ascends steep granite slopes safely and quietly.'], right: ['Travelers stepped onto the timber terrace to sip hot chocolate while watching hawks wheel below the ridge.', 'Botanists plan summer expeditions to catalog rare alpine wildflowers.'], caption: 'Viaduct bridge spanning the glacial canyon.', weather: 'SUMMIT REPORT: Clear alpine frost, bright sun.' },
  { masthead: 'THE HARBOR POST', headline: 'NEW LIGHTHOUSE BEAM PIERCES FOG', sub: 'Cut-Glass Fresnel Lens Guides Ships Twenty Miles From Shore', left: ['Mariners approaching the rocky headland last evening greeted a dazzling new amber beam turning steadily above the breakers.', 'Crafted from concentric rings of optical glass, the rotating prism focuses a modest lamp into a ribbon visible over the horizon.'], right: ['Harbor captains praised the keepers who tend the clockwork brass gears through winter gales.', 'Coastal trade insurance rates have already fallen sharply.'], caption: 'Cross-section of the stepped optical prism lantern.', weather: 'SEA BULLETIN: Light mist clearing before sunrise.' },
  { masthead: 'THE SYMPHONY REVIEW', headline: 'NEW CONCERTO MOVES HALL TO SILENCE', sub: 'Candlelit Premiere Ends in Ten Minutes of Warm Applause', left: ['Rarely has the wooden concert hall held so complete a hush as during the slow second movement of last night’s premiere.', 'A solitary cello voice answered gentle piano chords like rain falling onto courtyard cobblestones.'], right: ['Critics praised the composer for choosing tenderness and clarity over theatrical noise.', 'Sheet music editions printed at dawn sold out by midday.'], caption: 'Concert grand and chamber ensemble on the cedar stage.', weather: 'EVENING AIR: Cool twilight, starry sky.' },
];

const MODERN_LETTERS = [
  { title: 'Rainy Afternoon in Kyoto', author: 'Clara Lin', location: 'Kyoto, Japan', salutation: 'Dearest Maya,', body: ['I am writing this from a tiny cedar tea shop overlooking a moss garden while soft rain taps against the paper screens.', 'Earlier today I wandered through a quiet second-hand book alley and found an old pocket field guide to wildflowers that made me think of our summer walks.', 'Take a slow breath today—some of the best moments arrive when we stop hurrying.'], closing: 'Warmly from across the ocean,', sig: 'Clara', seal: '#1d4ed8' },
  { title: 'Postcard from Lisbon Tram 28', author: 'Mateo Silva', location: 'Lisbon, Portugal', salutation: 'Hello Old Friend,', body: ['The morning sunlight here turns every tiled hillside honey-gold, and the smell of warm custard tarts drifts right through the tram windows.', 'I spent an hour sketching the terracotta rooftops above the river while a street guitarist played soft acoustic chords nearby.', 'Saving a seat for you at this hilltop café whenever you make it to the Atlantic coast!'], closing: 'Until our next adventure,', sig: 'Mateo', seal: '#b45309' },
  { title: 'Notes from the Mountain Cabin', author: 'Hannah Brooks', location: 'Banff, Canada', salutation: 'Dear Sam,', body: ['No phone signal up here—just pine scent, a crackling stove, and a stack of books I have been meaning to read for three years.', 'Last evening we watched the alpenglow fade across the lake while owls called softly from the cedar trees.', 'Sending you a quiet piece of this mountain stillness inside this envelope.'], closing: 'With lots of peace,', sig: 'Hannah', seal: '#0f766e' },
  { title: 'The Little Bookshop Recommendation', author: 'Arthur Reed', location: 'Edinburgh, Scotland', salutation: 'Dear Elena,', body: ['As promised, here is the title of that unforgettable novel we talked about on the train—it is waiting for you on the third shelf by the window.', 'The shopkeeper even tucked a dried autumn leaf inside the cover as a bookmark.', 'Tell me what you think of the final chapter once the kettle is boiled!'], closing: 'Your fellow reader,', sig: 'Arthur', seal: '#7c2d52' },
  { title: 'Morning by the Aegean Harbor', author: 'Nadia Karam', location: 'Syros, Greece', salutation: 'My Dear Family,', body: ['Blue wooden fishing boats are rocking gently along the stone quay while bakers slide trays of sesame bread into brick ovens.', 'Every afternoon slows down into a sunlit hush where you can hear nothing but wind chimes and distant waves.', 'Counting the days until I can cook these island recipes for everyone back home.'], closing: 'All my love,', sig: 'Nadia', seal: '#0369a1' },
  { title: 'Letters from the Botanical Glasshouse', author: 'Julian Vance', location: 'Kew Gardens, London', salutation: 'Dear Priya,', body: ['Even in the middle of November, stepping inside the Victorian palm house feels like entering a warm emerald cathedral.', 'I sketched three rare ferns and sat under the iron arches listening to water droplets trickle down the glass roof.', 'Let’s bring our notebooks together next Sunday morning.'], closing: 'Always your friend,', sig: 'Julian', seal: '#15803d' },
  { title: 'Train Window Across the Alps', author: 'Sofia Moretti', location: 'Zurich → Milan', salutation: 'Dear Leo,', body: ['Our train is winding past emerald meadows and stone bridges while snow peaks shimmer right above the clouds.', 'I ordered an espresso in the dining car and wrote three pages of ideas I had been putting off all winter.', 'Sometimes a moving window is the finest cure for a crowded mind.'], closing: 'See you at the station,', sig: 'Sofia', seal: '#991b1b' },
  { title: 'Quiet Lantern Festival Night', author: 'Kenji Sato', location: 'Kanazawa, Japan', salutation: 'Dear Daniel,', body: ['Hundreds of warm paper lanterns floated slowly down the canal tonight, reflecting like golden fireflies across the dark water.', 'Everyone spoke in soft whispers, as if the whole neighborhood had agreed to guard the calm together.', 'I tucked a small folded crane inside this letter for good luck on your new project.'], closing: 'Wishing you clarity,', sig: 'Kenji', seal: '#6d28d9' },
];

const EXTRA_HISTORICAL_ARCHIVES = [
  { author: 'Ada Lovelace', year: 'July 1843', location: 'London, England', style: 'victorian' as PaperStyle, ornament: 'atom' as const, seal: '#7c2d52', title: 'Notes on the Analytical Engine', salutation: 'Dear Mr. Babbage,', body: ['The Analytical Engine weaves algebraical patterns just as the Jacquard loom weaves flowers and leaves.', 'It might act upon other things besides number, were objects found whose mutual fundamental relations could be expressed by abstract science.', 'Supposing the relations of pitched sounds were susceptible of such expression, the engine might compose elaborate pieces of music.'], fact: 'Ada Lovelace published the first computer algorithm in 1843 and foresaw computers creating music and art.' },
  { author: 'Johannes Kepler', year: 'March 1619', location: 'Linz, Austria', style: 'parchment' as PaperStyle, ornament: 'stars' as const, seal: '#1f4273', title: 'Harmony of the Worlds', salutation: 'To Fellow Astronomers,', body: ['Eighteen months ago the first dawn rose for me; three months ago the bright day; and a few days ago the full sun of a most wonderful contemplation.', 'Nothing holds me back now: I have stolen the golden vessels of the ancients to build a monument of celestial geometry.', 'Whether this book be read by contemporaries or by posterity matters not—it can wait a century for a reader.'], fact: 'Kepler deduced the mathematical laws of planetary orbits after years of meticulous calculations.' },
  { author: 'Florence Nightingale', year: 'May 1855', location: 'Scutari & London', style: 'imperial' as PaperStyle, ornament: 'quill' as const, seal: '#881b1b', title: 'On Clean Air & Data Charts', salutation: 'Respected Colleagues,', body: ['Observation tells us how the patient is, and reflection tells us what is to be done—yet fresh sunlight and clean water remain our quietest healers.', 'I have prepared rose-shaped statistical diagrams so that even the busiest officials may see at a glance how sanitation saves thousands of lives.', 'Let us never lose heart when small, disciplined habits can reshape an entire hospital.'], fact: 'Nightingale pioneered statistical data visualization alongside modern nursing standards.' },
  { author: 'Wolfgang A. Mozart', year: 'August 1781', location: 'Vienna, Austria', style: 'parchment' as PaperStyle, ornament: 'music' as const, seal: '#991b1b', title: 'Melodies in Vienna', salutation: 'Dearest Father,', body: ['This city is truly the finest land in the world for my craft, where even a quiet walk through the park fills my head with counterpoint.', 'Passions, whether violent or gentle, must never be expressed to the point of ugliness—music must always remain pleasing to the ear.', 'I am working through the morning hours so the new quartet may shine with effortless grace.'], fact: 'Mozart’s letters to his father Leopold capture the warmth, humor, and craft of 18th-century Vienna.' },
  { author: 'Isaac Newton', year: 'February 1676', location: 'Cambridge, England', style: 'parchment' as PaperStyle, ornament: 'compass' as const, seal: '#2d3b4e', title: 'On the Shoulders of Giants', salutation: 'Worthy Sir,', body: ['What Descartes did was a good step, and you have added much several ways, especially in taking the colors of thin plates into philosophical consideration.', 'If I have seen further than others, it is by standing upon the shoulders of giants who measured light and motion before me.', 'Truth is ever to be found in simplicity, and not in the multiplicity and confusion of things.'], fact: 'Newton’s 1676 letter to Robert Hooke popularized the enduring phrase "standing on the shoulders of giants."' },
  { author: 'Alexander von Humboldt', year: 'June 1802', location: 'Chimborazo, Andes', style: 'notebook' as PaperStyle, ornament: 'leaf' as const, seal: '#1f5e3b', title: 'The Web of Nature', salutation: 'My Dear Friend,', body: ['From the warm palms of the valley to the lichens clinging beside eternal snow, every zone of altitude reveals a living mirror of Earth’s climates.', 'Nature is not a scattered catalog of isolated curiosities, but a single woven fabric bound together by subtle threads of air, stone, and life.', 'My barometers and sketchbooks are full, yet wonder grows faster than ink can record.'], fact: 'Humboldt’s Andean field journals inspired Darwin and laid the foundations of modern ecology.' },
  { author: 'Michael Faraday', year: 'November 1831', location: 'Royal Institution, London', style: 'notebook' as PaperStyle, ornament: 'bolt' as const, seal: '#0f4c5c', title: 'A Spark From Magnetism', salutation: 'Dear Phillips,', body: ['I am busy just now again on electromagnetism, and think I have got hold of a good thing, though I cannot yet say whether it be a weed or a fish.', 'By plunging a simple bar magnet smoothly inside a coil of copper wire, the needle of my galvanometer leaped at once with an electric pulse.', 'Nothing is too wonderful to be true if it be consistent with the laws of nature.'], fact: 'Faraday’s 1831 discovery of electromagnetic induction powers virtually all modern electric generators.' },
  { author: 'Mary Shelley', year: 'October 1817', location: 'Marlow, England', style: 'victorian' as PaperStyle, ornament: 'quill' as const, seal: '#3b2e7e', title: 'From a Stormy Summer by the Lake', salutation: 'Dear Publisher,', body: ['The manuscript now completed began during an uncommonly wet summer beside Lake Geneva, when four friends promised each other a tale of wonder.', 'Every invention carries a moral echo, asking not only what human hands can build, but how tenderly we care for what we bring into the world.', 'I enclose the revised chapters written in fair hand for your careful perusal.'], fact: 'Mary Shelley drafted Frankenstein at age 18 during the famously stormy "Year Without a Summer" in 1816.' },
  { author: 'Jules Verne', year: 'September 1865', location: 'Paris, France', style: 'telegram' as PaperStyle, ornament: 'compass' as const, seal: '#1e3a5f', title: 'Voyages Beyond the Map', salutation: 'Dear Hetzel,', body: ['Anything one man can imagine, other men will one day make real—whether beneath twenty thousand leagues of ocean or soaring toward the moon.', 'I have checked every tide chart, submarine buoyancy table, and lunar trajectory so that our fiction rests firmly upon honest science.', 'Adventure begins the moment curiosity outruns fear.'], fact: 'Verne’s meticulous scientific notebooks anticipated submarines, space capsules, and global travel.' },
];

/** Short true stories shown after everyday papers. */
const EVERYDAY_FACTS: Record<string, string[]> = {
  receipt: [
    'Receipt paper has no ink. It is coated so that heat turns it black, which is why a receipt goes dark on a hot dashboard.',
    'The cash register was patented in 1883 by a saloon owner, James Ritty, who was tired of staff pocketing the takings.',
    'The first item ever sold by barcode scanner was a pack of chewing gum, in Ohio in 1974.',
    'Some of the oldest writing in the world is receipts: Sumerian clay tablets that count sheep, barley and beer.',
    'Prices ending in .99 work because we read from the left. The first digit does most of the talking.',
    'Thermal receipts fade in a few years. If you need one for a warranty, take a photo of it.',
  ],
  'shopping-list': [
    'Michelangelo drew his shopping list. The helper could not read, so he sketched the bread, the fish and the wine.',
    'People who shop with a list tend to buy less that they did not plan to.',
    'The spiral-bound notebook is younger than the telephone. It appeared in the 1920s.',
    'In 1633 a letter to an English country house asked for pewter spoons, a frying pan and greenfish. It turned up there almost 400 years later.',
    'Writing something by hand helps you remember it, even if you forget to take the list with you.',
  ],
  'study-notes': [
    'Students who write notes by hand often remember ideas better than those who type, because they have to choose what matters.',
    'The highlighter pen has been around since the 1960s. Rereading highlighted text is one of the weaker ways to study; testing yourself works better.',
    'The holes in loose-leaf paper come from the hole punch, patented in Germany in 1886.',
    'Spacing revision over several days beats one long night. This has been tested since the 1880s.',
    'The equals sign was invented in 1557 by Robert Recorde, who said no two things can be more equal than parallel lines.',
  ],
  newspaper: [
    'The first regularly printed newspaper appeared in Strasbourg in 1605.',
    'In 1835 a New York paper reported bat-people living on the Moon. Sales went up.',
    'Newsprint yellows because of lignin, the stuff that makes wood stiff. Paper made from cotton stays white for centuries.',
    'Headline writers count letters. That is why papers love short words like “row”, “bid” and “probe”.',
    'Weather maps have been printed in newspapers since 1875, when The Times ran the first one.',
    'The dots in old newspaper pictures are called halftone. Big dots look dark, small dots look light.',
  ],
  'modern-letter': [
    'The first postage stamp, the Penny Black, went on sale in Britain in 1840. Before that, the person who received the letter usually paid.',
    'Red and blue stripes on the edge told every sorter that this letter goes by plane.',
    'The first official airmail by aeroplane flew in India in 1911, about ten kilometres in 13 minutes.',
    'Children wrote to Santa so often that several countries gave him his own postcode. Canada’s is H0H 0H0.',
    'A letter from the front line of the First World War usually arrived in Britain within two days.',
  ],
};
const factFor = (kind: string, idx: number): string => {
  const list = EVERYDAY_FACTS[kind];
  return list[idx % list.length];
};

const SEASONS_YEARS = [
  'Spring 2024', 'Autumn 2024', 'Winter 2025', 'Summer 2025',
  'March 2025', 'October 2025', 'January 2026', 'May 2026',
  'July 2026', 'November 2026', 'April 2026', 'September 2026',
];

const HISTORICAL_ERA_YEARS = [
  '1648', '1712', '1768', '1794', '1815', '1837', '1854', '1872', '1885', '1896', '1904', '1911',
];

const CITIES = [
  'Vienna', 'Florence', 'Paris', 'London', 'Kyoto', 'Lisbon',
  'Prague', 'Edinburgh', 'Amsterdam', 'Zurich', 'Boston', 'Venice',
];

function getChapterForLevel(levelNumber: number): ChapterMeta {
  return (
    CHAPTERS.find(
      (c) => levelNumber >= c.startLevel && levelNumber <= c.endLevel
    ) ?? CHAPTERS[CHAPTERS.length - 1]
  );
}

type Slot =
  | { kind: 'signature'; i: number; pass: number }
  | { kind: 'picture'; doc: PictureDoc; pass: number }
  | { kind: DocumentCategory; pass: number };

/** Opening levels are hand-picked so that every early level looks different. */
const OPENING = [
  'sig:davinci-1482', 'photo-cat', 'shopping-list', 'lincoln-bedell-1860', 'poster-moon',
  'receipt', 'wright-telegram-1903', 'photo-plane', 'map-treasure', 'newspaper',
  'eanasir-1750', 'study-notes', 'poster-paris-1889', 'modern-letter', 'twain-1897',
  'plan-flyer', 'sig:galileo-1610', 'map-southpole', 'amundsen-1910', 'sky-orion',
  'keats-1819', 'receipt', 'poster-circus', 'music-ode', 'photo-canyon',
  'sig:elizabeth-1588', 'plan-airscrew', 'severa-100', 'chess-1851', 'photo-earth-day',
];

const SHORT_KINDS: DocumentCategory[] = ['receipt', 'newspaper', 'modern-letter', 'study-notes', 'shopping-list'];

/** Order of all 400 documents. No document comes back before level 107, and then with a harder cut. */
function planCampaign(): Slot[] {
  const slots: Slot[] = [];
  const byId = new Map(PICTURE_DOCS.map((p) => [p.id, p]));
  const usedPic = new Set<string>();
  const usedSig = new Set<number>();
  let shortIdx = 0;

  for (const key of OPENING) {
    if (key.startsWith('sig:')) {
      const i = SIGNATURE_HISTORICAL.findIndex((s) => s.id === key.slice(4));
      usedSig.add(i);
      slots.push({ kind: 'signature', i, pass: 1 });
    } else if (byId.has(key)) {
      usedPic.add(key);
      slots.push({ kind: 'picture', doc: byId.get(key)!, pass: 1 });
    } else {
      slots.push({ kind: key as DocumentCategory, pass: 1 });
    }
  }

  for (let pass = 1; slots.length < 400; pass++) {
    const letters = PICTURE_DOCS.filter((p) => p.category === 'historical' && !(pass === 1 && usedPic.has(p.id)));
    const art = PICTURE_DOCS.filter((p) => p.category !== 'historical' && !(pass === 1 && usedPic.has(p.id)));
    // spread photos, maps, posters, plans and music evenly
    const groups = new Map<string, PictureDoc[]>();
    for (const p of art) groups.set(p.category, [...(groups.get(p.category) ?? []), p]);
    const mixed: PictureDoc[] = art
      .map((p) => {
        const g = groups.get(p.category)!;
        return { p, k: (g.indexOf(p) + 0.5) / g.length };
      })
      .sort((x, y) => x.k - y.k)
      .map((x) => x.p);
    const sigs = SIGNATURE_HISTORICAL.map((_, i) => i).filter((i) => !(pass === 1 && usedSig.has(i)));
    let li = 0;
    let ai = 0;
    let si = 0;
    let extra = EXTRA_HISTORICAL_ARCHIVES.length;
    let step = 0;
    while (slots.length < 400 && (li < letters.length || ai < mixed.length || si < sigs.length)) {
      const turn = step++ % 5;
      if ((turn === 0 || turn === 3) && li < letters.length) {
        slots.push({ kind: 'picture', doc: letters[li++], pass });
      } else if (turn === 1 && ai < mixed.length) {
        slots.push({ kind: 'picture', doc: mixed[ai++], pass });
      } else if (turn === 2) {
        slots.push({ kind: SHORT_KINDS[shortIdx++ % SHORT_KINDS.length], pass });
      } else if (turn === 4 && si < sigs.length && step % 2 === 0) {
        slots.push({ kind: 'signature', i: sigs[si++], pass });
      } else if (turn === 4 && extra > 0) {
        extra--;
        slots.push({ kind: 'historical', pass });
      } else if (ai < mixed.length) {
        slots.push({ kind: 'picture', doc: mixed[ai++], pass });
      } else if (si < sigs.length) {
        slots.push({ kind: 'signature', i: sigs[si++], pass });
      }
    }
  }
  return slots.slice(0, 400);
}

const CUT_NAMES = ['', '', ' · Second Cut', ' · Third Cut', ' · Fourth Cut'];

function build400Campaign(): HistoricalLetter[] {
  const result: HistoricalLetter[] = [];
  const plan = planCampaign();

  let histIdx = 0;
  let recIdx = 0;
  let shopIdx = 0;
  let studyIdx = 0;
  let newsIdx = 0;
  let modIdx = 0;

  for (let levelNumber = 1; levelNumber <= 400; levelNumber++) {
    const chapter = getChapterForLevel(levelNumber);
    const shredConfig = getShredConfigForLevel(levelNumber);

    const slot = plan[levelNumber - 1];

    if (slot.kind === 'signature') {
      const sig = SIGNATURE_HISTORICAL[slot.i];
      result.push({
        ...sig,
        id: `L${levelNumber}-${sig.id}`,
        docKey: sig.id,
        title: sig.title + CUT_NAMES[slot.pass],
        levelNumber,
        chapter: chapter.id,
        chapterTitle: chapter.title,
        shredConfig,
      });
      continue;
    }

    if (slot.kind === 'picture') {
      result.push(pictureToLetter(slot.doc, levelNumber, chapter, shredConfig, CUT_NAMES[slot.pass]));
      continue;
    }

    const category: DocumentCategory = slot.kind;

    const city = CITIES[(levelNumber * 5) % CITIES.length];
    const seasonYear = SEASONS_YEARS[(levelNumber * 3) % SEASONS_YEARS.length];

    if (category === 'receipt') {
      const idx = recIdx++;
      const tpl = RECEIPT_STORES[idx % RECEIPT_STORES.length];
      const edition = Math.floor(idx / RECEIPT_STORES.length) + 1;
      const priceBump = (edition - 1) * 0.35 + ((levelNumber % 5) * 0.15);
      const items = tpl.items.map(([name, base], itemI) => {
        const qty = (idx + itemI) % 4 === 0 ? '2' : '1';
        const lineVal = (base + priceBump) * Number(qty);
        return {
          name,
          qty: qty === '1' ? undefined : qty,
          price: `$${lineVal.toFixed(2)}`,
          raw: lineVal,
        };
      });
      const subVal = items.reduce((s, it) => s + it.raw, 0);
      const taxVal = subVal * 0.08;
      const totVal = subVal + taxVal;

      result.push({
        id: `L${levelNumber}-receipt`,
        docKey: `receipt-${idx % RECEIPT_STORES.length}`,
        levelNumber,
        chapter: chapter.id,
        chapterTitle: chapter.title,
        category: 'receipt',
        title: tpl.name,
        author: tpl.name,
        recipient: 'Customer Copy',
        year: seasonYear,
        location: city,
        paperStyle: 'receipt',
        sealColor: '#b91c1c',
        sealInitial: 'R',
        stampText: tpl.stamp,
        ornament: 'quill',
        headerLine: tpl.name,
        salutation: 'Customer Receipt',
        paragraphs: items.map((i) => `${i.name} — ${i.price}`),
        closing: 'Thank you!',
        signature: tpl.name,
        shredConfig,
        historicalFact: factFor('receipt', idx),
        publicDomainNote: 'Written for this game.',
        receiptData: {
          storeName: tpl.name,
          storeSubtitle: `${city} • ${tpl.sub}`,
          receiptNo: `#${String(levelNumber * 17 + 104).slice(-4)}-${edition}`,
          cashier: `CLERK 0${(levelNumber % 9) + 1}`,
          items: items.map(({ name, qty, price }) => ({ name, qty, price })),
          subtotal: `$${subVal.toFixed(2)}`,
          tax: `$${taxVal.toFixed(2)}`,
          total: `$${totVal.toFixed(2)}`,
          paymentMethod: levelNumber % 2 === 0 ? `CARD **** ${1200 + levelNumber * 7}` : 'CASH TENDERED',
          footerNote: 'THANK YOU • KEEP RECEIPT FOR ARCHIVE',
        },
      });
    } else if (category === 'shopping-list') {
      const idx = shopIdx++;
      const tpl = SHOPPING_TEMPLATES[idx % SHOPPING_TEMPLATES.length];
      const edition = Math.floor(idx / SHOPPING_TEMPLATES.length) + 1;
      const rotatedItems = tpl.items.map((text, i) => ({
        text,
        checked: (i + idx) % 3 === 0,
        starred: (i + levelNumber) % 4 === 1,
      }));
      const titleSuffix = '';

      result.push({
        id: `L${levelNumber}-shopping`,
        docKey: `shopping-${idx % SHOPPING_TEMPLATES.length}`,
        levelNumber,
        chapter: chapter.id,
        chapterTitle: chapter.title,
        category: 'shopping-list',
        title: `${tpl.title}${titleSuffix}`,
        author: `${city} Household`,
        recipient: 'Market Errands',
        year: seasonYear,
        location: city,
        paperStyle: 'shopping-list',
        sealColor: '#d97706',
        sealInitial: 'S',
        ornament: 'leaf',
        headerLine: `${tpl.title} • ${seasonYear}`,
        salutation: 'To Pick Up:',
        paragraphs: tpl.items,
        closing: tpl.note,
        signature: 'Kitchen Notepad',
        shredConfig,
        historicalFact: factFor('shopping-list', idx),
        publicDomainNote: 'Written for this game.',
        shoppingData: {
          headerNote: `${tpl.title}${edition > 1 ? ` #${edition}` : ''}`,
          items: rotatedItems,
          footerReminder: `${tpl.note} (${seasonYear})`,
        },
      });
    } else if (category === 'study-notes') {
      const idx = studyIdx++;
      const tpl = STUDY_TOPICS[idx % STUDY_TOPICS.length];
      const partLabel = '';

      result.push({
        id: `L${levelNumber}-study`,
        docKey: `study-${idx % STUDY_TOPICS.length}`,
        levelNumber,
        chapter: chapter.id,
        chapterTitle: chapter.title,
        category: 'study-notes',
        title: `${tpl.topic}${partLabel}`,
        author: tpl.subject,
        recipient: 'University Binder',
        year: `Term ${((levelNumber % 4) + 1)} • ${seasonYear}`,
        location: `${city} University`,
        paperStyle: 'study-notes',
        sealColor: '#2563eb',
        sealInitial: 'N',
        ornament: 'atom',
        headerLine: `${tpl.subject} • SHEET #${levelNumber}`,
        salutation: tpl.topic,
        paragraphs: tpl.bullets,
        closing: tpl.formula,
        signature: tpl.subject,
        shredConfig,
        historicalFact: factFor('study-notes', idx),
        publicDomainNote: 'Written for this game.',
        studyData: {
          subject: `${tpl.subject} • SHEET ${levelNumber}`,
          dateLabel: seasonYear,
          topic: `${tpl.topic}${partLabel}`,
          highlightedTerms: tpl.terms,
          bullets: tpl.bullets,
          formulaBox: tpl.formula,
          marginNote: tpl.margin,
        },
      });
    } else if (category === 'newspaper') {
      const idx = newsIdx++;
      const tpl = NEWSPAPER_STORIES[idx % NEWSPAPER_STORIES.length];
      const edition = Math.floor(idx / NEWSPAPER_STORIES.length) + 1;
      const histYear = HISTORICAL_ERA_YEARS[(levelNumber * 2) % HISTORICAL_ERA_YEARS.length];

      result.push({
        id: `L${levelNumber}-news`,
        docKey: `news-${idx % NEWSPAPER_STORIES.length}`,
        levelNumber,
        chapter: chapter.id,
        chapterTitle: chapter.title,
        category: 'newspaper',
        title: tpl.headline,
        author: tpl.masthead,
        recipient: 'Morning Readers',
        year: `${city}, ${histYear}`,
        location: city,
        paperStyle: 'newspaper',
        sealColor: '#334155',
        sealInitial: 'P',
        ornament: (['compass', 'stars', 'bolt', 'music', 'leaf'] as const)[idx % 5],
        headerLine: tpl.masthead,
        salutation: tpl.sub,
        paragraphs: [...tpl.left, ...tpl.right],
        closing: tpl.weather,
        signature: tpl.masthead,
        shredConfig,
        historicalFact: factFor('newspaper', idx),
        publicDomainNote: 'Written for this game.',
        newspaperData: {
          masthead: tpl.masthead,
          editionLine: `${city.toUpperCase()}  •  VOL. ${edition + 12} NO. ${levelNumber}  •  ${histYear}  •  5 CENTS`,
          headline: tpl.headline,
          subheadline: tpl.sub,
          byline: `SPECIAL CORRESPONDENT • ${city.toUpperCase()}`,
          leftColumn: tpl.left,
          rightColumn: tpl.right,
          caption: `${tpl.caption} (Plate #${levelNumber})`,
          weatherBox: tpl.weather,
        },
      });
    } else if (category === 'modern-letter') {
      const idx = modIdx++;
      const tpl = MODERN_LETTERS[idx % MODERN_LETTERS.length];

      result.push({
        id: `L${levelNumber}-modern`,
        docKey: `modern-${idx % MODERN_LETTERS.length}`,
        levelNumber,
        chapter: chapter.id,
        chapterTitle: chapter.title,
        category: 'modern-letter',
        title: tpl.title,
        author: tpl.author,
        recipient: tpl.salutation.replace(',', ''),
        year: seasonYear,
        location: tpl.location,
        paperStyle: 'modern-letter',
        sealColor: tpl.seal,
        sealInitial: tpl.author[0],
        ornament: (['quill', 'leaf', 'stars', 'compass'] as const)[idx % 4],
        headerLine: `AIRMAIL CORRESPONDENCE • #${String(levelNumber).padStart(3, '0')}`,
        salutation: tpl.salutation,
        paragraphs: tpl.body,
        closing: tpl.closing,
        signature: tpl.sig,
        shredConfig,
        historicalFact: factFor('modern-letter', idx),
        publicDomainNote: 'Written for this game.',
      });
    } else {
      // Historical Archive letter
      const idx = histIdx++;
      const tpl = EXTRA_HISTORICAL_ARCHIVES[idx % EXTRA_HISTORICAL_ARCHIVES.length];
      const edition = Math.floor(idx / EXTRA_HISTORICAL_ARCHIVES.length) + 1;
      const styles: PaperStyle[] = ['parchment', 'victorian', 'imperial', 'notebook', 'telegram'];
      const chosenStyle = edition === 1 ? tpl.style : styles[(idx + edition) % styles.length];

      result.push({
        id: `L${levelNumber}-hist`,
        docKey: `hist-${idx % EXTRA_HISTORICAL_ARCHIVES.length}`,
        levelNumber,
        chapter: chapter.id,
        chapterTitle: chapter.title,
        category: 'historical',
        title: tpl.title,
        author: tpl.author,
        recipient: 'Historical Archive',
        year: tpl.year,
        location: tpl.location,
        paperStyle: chosenStyle,
        sealColor: tpl.seal,
        sealInitial: tpl.author[0],
        stampText: chosenStyle === 'telegram' || chosenStyle === 'notebook' ? `ARCHIVE ${levelNumber}` : undefined,
        ornament: tpl.ornament,
        headerLine: `${tpl.location.toUpperCase()} • FOLIO #${String(levelNumber).padStart(3, '0')}`,
        salutation: tpl.salutation,
        paragraphs: tpl.body,
        closing: 'Preserved for posterity,',
        signature: tpl.author,
        shredConfig,
        historicalFact: tpl.fact,
        publicDomainNote: `Adapted for this game from public domain writings of ${tpl.author}.`,
      });
    }
  }

  return result;
}

export function pictureToLetter(
  doc: PictureDoc,
  levelNumber: number,
  chapter: ChapterMeta,
  shredConfig: ShredConfig,
  suffix = ''
): HistoricalLetter {
  return {
    id: `L${levelNumber}-${doc.id}`,
    docKey: doc.id,
    imageSrc: `./images/docs/${doc.id}.webp`,
    levelNumber,
    chapter: chapter.id,
    chapterTitle: chapter.title,
    category: doc.category,
    title: doc.title + suffix,
    author: doc.author,
    recipient: doc.recipient,
    year: doc.year,
    location: doc.location,
    paperStyle: 'parchment',
    sealColor: '#8f2424',
    sealInitial: doc.author[0],
    ornament: 'quill',
    headerLine: '',
    salutation: '',
    paragraphs: [],
    closing: '',
    signature: '',
    shredConfig,
    historicalFact: doc.fact,
    publicDomainNote: doc.note,
  };
}

export const HISTORICAL_LETTERS: HistoricalLetter[] = build400Campaign();

export const CATEGORY_LABELS: Record<DocumentCategory | 'all', { label: string; icon: string }> = {
  all: { label: 'All', icon: '' },
  historical: { label: 'Letters', icon: '' },
  photograph: { label: 'Photos', icon: '' },
  map: { label: 'Maps & Stars', icon: '' },
  poster: { label: 'Posters', icon: '' },
  blueprint: { label: 'Plans', icon: '' },
  music: { label: 'Music & Games', icon: '' },
  receipt: { label: 'Receipts', icon: '' },
  'shopping-list': { label: 'Lists', icon: '' },
  'study-notes': { label: 'Study Notes', icon: '' },
  newspaper: { label: 'News', icon: '' },
  'modern-letter': { label: 'Airmail', icon: '' },
};
