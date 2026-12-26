import {
  DamageEffect,
  HistoricalLetter,
  PaperStyle,
  ShredConfig,
  ShredPiece,
} from '../types';

export const LETTER_WIDTH = 720;
export const LETTER_HEIGHT = 960;

function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Realistic organic paper fiber, cellulose streaks, and subtle surface texture */
function drawRealisticPaperTexture(
  ctx: CanvasRenderingContext2D,
  rand: () => number,
  options: {
    fiberCount: number;
    speckCount: number;
    fiberColor: string;
    speckDark: string;
    speckLight: string;
    creaseYs?: number[];
    edgeVignette: string;
  }
): void {
  // Directional micro-fibers (gives genuine tactile paper weave)
  ctx.save();
  ctx.strokeStyle = options.fiberColor;
  ctx.lineWidth = 0.8;
  for (let i = 0; i < options.fiberCount; i++) {
    const x = rand() * LETTER_WIDTH;
    const y = rand() * LETTER_HEIGHT;
    const len = 8 + rand() * 28;
    const angle = (rand() - 0.5) * 0.6 + (rand() > 0.5 ? 0 : Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    ctx.stroke();
  }

  // Pulp grain & mineral speckles
  for (let i = 0; i < options.speckCount; i++) {
    const px = rand() * LETTER_WIDTH;
    const py = rand() * LETTER_HEIGHT;
    const size = 0.7 + rand() * 1.8;
    ctx.fillStyle = rand() > 0.48 ? options.speckDark : options.speckLight;
    ctx.fillRect(px, py, size, size);
  }

  // Realistic paper fold crease shadows
  if (options.creaseYs) {
    for (const fy of options.creaseYs) {
      const grad = ctx.createLinearGradient(0, fy - 10, 0, fy + 10);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.45, 'rgba(35, 25, 14, 0.11)');
      grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.22)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, fy - 10, LETTER_WIDTH, 20);
    }
  }

  // Soft edge depth vignette
  const vig = ctx.createRadialGradient(
    LETTER_WIDTH / 2,
    LETTER_HEIGHT / 2,
    LETTER_WIDTH * 0.34,
    LETTER_WIDTH / 2,
    LETTER_HEIGHT / 2,
    LETTER_HEIGHT * 0.66
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, options.edgeVignette);
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, LETTER_WIDTH, LETTER_HEIGHT);

  // Crisp subtle paper rim highlight
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, LETTER_WIDTH - 3, LETTER_HEIGHT - 3);
  ctx.restore();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 99
): number {
  const words = text.split(' ');
  let line = '';
  let currentY = y;
  let lineCount = 0;

  for (let n = 0; n < words.length; n++) {
    const testLine = line + (line ? ' ' : '') + words[n];
    if (ctx.measureText(testLine).width > maxWidth && n > 0) {
      ctx.fillText(line, x, currentY);
      line = words[n];
      currentY += lineHeight;
      lineCount++;
      if (lineCount >= maxLines) return currentY;
    } else {
      line = testLine;
    }
  }
  if (line && lineCount < maxLines) {
    ctx.fillText(line, x, currentY);
    currentY += lineHeight;
  }
  return currentY;
}

function drawOrnament(
  ctx: CanvasRenderingContext2D,
  ornament: HistoricalLetter['ornament'],
  cx: number,
  cy: number,
  color: string
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;

  switch (ornament) {
    case 'compass':
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, -26);
        ctx.lineTo(5, -6);
        ctx.lineTo(-5, -6);
        ctx.closePath();
        ctx.fill();
      }
      break;
    case 'stars':
      for (const [x, y, r] of [
        [-22, 4, 5],
        [0, -6, 9],
        [22, 4, 5],
        [12, 12, 3.5],
      ]) {
        ctx.beginPath();
        ctx.arc(x, y, r * 0.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(x - r, y);
        ctx.lineTo(x + r, y);
        ctx.moveTo(x, y - r);
        ctx.lineTo(x, y + r);
        ctx.stroke();
      }
      break;
    case 'crown':
      ctx.beginPath();
      ctx.moveTo(-22, 12);
      ctx.lineTo(-26, -8);
      ctx.lineTo(-10, 2);
      ctx.lineTo(0, -14);
      ctx.lineTo(10, 2);
      ctx.lineTo(26, -8);
      ctx.lineTo(22, 12);
      ctx.closePath();
      ctx.stroke();
      ctx.fillRect(-22, 14, 44, 4);
      break;
    case 'bolt':
      ctx.beginPath();
      ctx.moveTo(4, -22);
      ctx.lineTo(-12, 2);
      ctx.lineTo(0, 2);
      ctx.lineTo(-6, 22);
      ctx.lineTo(14, -4);
      ctx.lineTo(1, -4);
      ctx.closePath();
      ctx.fill();
      break;
    case 'music':
      ctx.beginPath();
      ctx.arc(-10, 12, 6, 0, Math.PI * 2);
      ctx.arc(12, 8, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(-4, 12);
      ctx.lineTo(-4, -14);
      ctx.lineTo(18, -18);
      ctx.lineTo(18, 8);
      ctx.stroke();
      break;
    case 'leaf':
      ctx.beginPath();
      ctx.moveTo(-22, 14);
      ctx.quadraticCurveTo(-8, -22, 24, -14);
      ctx.quadraticCurveTo(10, 18, -22, 14);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-22, 14);
      ctx.lineTo(18, -10);
      ctx.stroke();
      break;
    case 'atom':
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 3);
        ctx.beginPath();
        ctx.ellipse(0, 0, 24, 9, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'quill':
    default:
      ctx.beginPath();
      ctx.moveTo(-22, 18);
      ctx.quadraticCurveTo(4, -18, 24, -18);
      ctx.quadraticCurveTo(14, 4, -14, 14);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-24, 20);
      ctx.lineTo(20, -14);
      ctx.stroke();
      break;
  }
  ctx.restore();
}

function drawWaxSeal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  initial: string,
  rand: () => number
): void {
  ctx.save();
  ctx.translate(x, y);

  ctx.shadowColor = 'rgba(20, 10, 5, 0.48)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetX = 3;
  ctx.shadowOffsetY = 6;

  ctx.beginPath();
  const points = 32;
  for (let i = 0; i <= points; i++) {
    const angle = (i / points) * Math.PI * 2;
    const radius = 44 + Math.sin(angle * 5) * 3.0 + (rand() - 0.5) * 4.5;
    const px = Math.cos(angle) * radius;
    const py = Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();

  ctx.fillStyle = color;
  ctx.fill();

  ctx.shadowColor = 'transparent';
  const grad = ctx.createRadialGradient(-16, -16, 4, 0, 0, 48);
  grad.addColorStop(0, 'rgba(255,255,255,0.42)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.02)');
  grad.addColorStop(1, 'rgba(10,4,2,0.52)');
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 245, 225, 0.4)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 31, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.36)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 27, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 244, 214, 0.9)';
  ctx.font = '800 32px "Cinzel", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(initial.toUpperCase(), 0, 2);
  ctx.restore();
}

function drawRubberStamp(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.16);
  ctx.globalAlpha = 0.52;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 3;

  const w = Math.max(170, text.length * 13 + 30);
  const h = 44;
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  ctx.lineWidth = 1.2;
  ctx.strokeRect(-w / 2 + 5, -h / 2 + 5, w - 10, h - 10);

  ctx.font = '700 17px "Cinzel", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 1);
  ctx.restore();
}

// ============================================================================
// SPECIALIZED DOCUMENT RENDERERS (REALISTIC SUBSTRATE PER DOCUMENT TYPE!)
// ============================================================================

/** 1. THERMAL STORE RECEIPT RENDERER */
function renderReceiptDocument(
  ctx: CanvasRenderingContext2D,
  letter: HistoricalLetter,
  rand: () => number
): void {
  // Subtle desk backdrop peeking behind zigzag top/bottom tear edges
  ctx.fillStyle = '#d6d1c6';
  ctx.fillRect(0, 0, LETTER_WIDTH, LETTER_HEIGHT);

  // Thermal paper shape with authentic serrated zigzag top & bottom edge
  ctx.save();
  ctx.beginPath();
  const toothW = 18;
  const topY = 26;
  const botY = LETTER_HEIGHT - 26;
  ctx.moveTo(0, topY);
  for (let x = 0; x < LETTER_WIDTH; x += toothW) {
    ctx.lineTo(x + toothW / 2, topY - 12);
    ctx.lineTo(x + toothW, topY);
  }
  ctx.lineTo(LETTER_WIDTH, botY);
  for (let x = LETTER_WIDTH; x > 0; x -= toothW) {
    ctx.lineTo(x - toothW / 2, botY + 12);
    ctx.lineTo(x - toothW, botY);
  }
  ctx.closePath();

  const paperGrad = ctx.createLinearGradient(0, 0, LETTER_WIDTH, LETTER_HEIGHT);
  paperGrad.addColorStop(0, '#fafaf8');
  paperGrad.addColorStop(0.5, '#f2f2ee');
  paperGrad.addColorStop(1, '#e8e8e2');
  ctx.fillStyle = paperGrad;
  ctx.fill();
  ctx.clip();

  // Subtle vertical thermal printhead roller streaks
  ctx.strokeStyle = 'rgba(130, 130, 125, 0.045)';
  ctx.lineWidth = 2;
  for (let x = 30; x < LETTER_WIDTH; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, LETTER_HEIGHT);
    ctx.stroke();
  }

  drawRealisticPaperTexture(ctx, rand, {
    fiberCount: 160,
    speckCount: 450,
    fiberColor: 'rgba(120, 120, 115, 0.05)',
    speckDark: 'rgba(60, 60, 60, 0.05)',
    speckLight: 'rgba(255, 255, 255, 0.3)',
    creaseYs: [330, 650],
    edgeVignette: 'rgba(70, 70, 65, 0.14)',
  });

  const rd: NonNullable<HistoricalLetter['receiptData']> = letter.receiptData ?? {
    storeName: letter.author.toUpperCase(),
    storeSubtitle: `${letter.location} • TEL (555) 014-8820`,
    receiptNo: `#${String(letter.levelNumber).padStart(4, '0')}-89`,
    cashier: 'CLERK 04',
    items: letter.paragraphs.map((p, idx) => ({
      name: p.slice(0, 26),
      price: `$${(3.25 + idx * 2.4).toFixed(2)}`,
    })),
    subtotal: '$14.65',
    tax: '$1.17',
    total: '$15.82',
    paymentMethod: 'VISA **** 4821',
    footerNote: 'THANK YOU FOR SHOPPING LOCAL!',
  };

  // Store Header
  ctx.fillStyle = '#1f2328';
  ctx.textAlign = 'center';
  ctx.font = '700 32px "Special Elite", "Courier New", monospace';
  ctx.fillText(rd.storeName, LETTER_WIDTH / 2, 108, LETTER_WIDTH - 90);

  ctx.font = '600 18px "Courier New", monospace';
  ctx.fillStyle = '#475569';
  ctx.fillText(rd.storeSubtitle, LETTER_WIDTH / 2, 140, LETTER_WIDTH - 90);

  // Dotted separator
  ctx.fillStyle = '#2c3138';
  ctx.font = '700 18px "Courier New", monospace';
  ctx.fillText('==========================================', LETTER_WIDTH / 2, 174);

  // Meta row
  ctx.textAlign = 'left';
  ctx.font = '600 19px "Courier New", monospace';
  ctx.fillText(`DATE: ${letter.year}`, 58, 208);
  ctx.fillText(`RECEIPT: ${rd.receiptNo}`, 58, 236);
  ctx.textAlign = 'right';
  ctx.fillText(rd.cashier, LETTER_WIDTH - 58, 208);
  ctx.fillText(`FOLIO #${letter.levelNumber}`, LETTER_WIDTH - 58, 236);

  ctx.textAlign = 'center';
  ctx.fillText('------------------------------------------', LETTER_WIDTH / 2, 268);

  // Column headers
  ctx.font = '700 19px "Courier New", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('ITEM DESCRIPTION', 58, 298);
  ctx.textAlign = 'right';
  ctx.fillText('AMOUNT', LETTER_WIDTH - 58, 298);

  // Itemized lines
  let y = 340;
  ctx.font = '600 21px "Courier New", monospace';
  for (const item of rd.items) {
    ctx.fillStyle = '#1b1f24';
    ctx.textAlign = 'left';
    const label = item.qty ? `${item.qty}x ${item.name}` : item.name;
    ctx.fillText(label, 58, y, 470);
    ctx.textAlign = 'right';
    ctx.fillText(item.price, LETTER_WIDTH - 58, y);
    y += 42;
  }

  y = Math.max(y + 10, 610);
  ctx.fillStyle = '#334155';
  ctx.textAlign = 'center';
  ctx.font = '700 18px "Courier New", monospace';
  ctx.fillText('------------------------------------------', LETTER_WIDTH / 2, y);

  // Subtotal / Tax / Total
  y += 38;
  ctx.font = '600 21px "Courier New", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('SUBTOTAL', 58, y);
  ctx.textAlign = 'right';
  ctx.fillText(rd.subtotal, LETTER_WIDTH - 58, y);

  y += 34;
  ctx.textAlign = 'left';
  ctx.fillText('SALES TAX', 58, y);
  ctx.textAlign = 'right';
  ctx.fillText(rd.tax, LETTER_WIDTH - 58, y);

  y += 46;
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 30px "Courier New", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('TOTAL', 58, y);
  ctx.textAlign = 'right';
  ctx.fillText(rd.total, LETTER_WIDTH - 58, y);

  y += 36;
  ctx.fillStyle = '#475569';
  ctx.font = '600 18px "Courier New", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`PAID: ${rd.paymentMethod}`, 58, y);
  ctx.textAlign = 'right';
  ctx.fillText('APPROVED ✓', LETTER_WIDTH - 58, y);

  // Stamp on receipt
  if (letter.stampText) {
    drawRubberStamp(ctx, letter.stampText, LETTER_WIDTH - 175, 555, '#b91c1c');
  }

  // Vector Barcode
  const bcY = 808;
  const bcX = 125;
  const bcW = LETTER_WIDTH - 250;
  let curX = bcX;
  ctx.fillStyle = '#18181b';
  while (curX < bcX + bcW) {
    const barW = rand() > 0.65 ? 5 : rand() > 0.35 ? 3 : 1.5;
    if (rand() > 0.38) {
      ctx.fillRect(curX, bcY, barW, 56);
    }
    curX += barW + 2.5;
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#334155';
  ctx.font = '600 16px "Courier New", monospace';
  ctx.fillText(rd.footerNote, LETTER_WIDTH / 2, 892);
  ctx.restore();
}

/** 2. HANDWRITTEN NOTEPAD SHOPPING LIST RENDERER */
function renderShoppingListDocument(
  ctx: CanvasRenderingContext2D,
  letter: HistoricalLetter,
  rand: () => number
): void {
  // Warm legal-pad yellow paper gradient
  const bg = ctx.createLinearGradient(0, 0, LETTER_WIDTH, LETTER_HEIGHT);
  bg.addColorStop(0, '#fef9d7');
  bg.addColorStop(1, '#f4e6a3');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, LETTER_WIDTH, LETTER_HEIGHT);

  // Red top glue binding band + spiral ring punches
  ctx.fillStyle = '#b45309';
  ctx.fillRect(0, 0, LETTER_WIDTH, 34);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(0, 34, LETTER_WIDTH, 4);

  for (let x = 44; x < LETTER_WIDTH - 20; x += 48) {
    ctx.fillStyle = '#3c2e1e';
    ctx.beginPath();
    ctx.arc(x, 54, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 52);
    ctx.stroke();
  }

  // Translucent scotch tape piece at top-right corner
  ctx.save();
  ctx.translate(LETTER_WIDTH - 105, 86);
  ctx.rotate(0.28);
  ctx.fillStyle = 'rgba(255, 255, 240, 0.45)';
  ctx.strokeStyle = 'rgba(200, 190, 150, 0.45)';
  ctx.fillRect(-70, -18, 140, 36);
  ctx.strokeRect(-70, -18, 140, 36);
  ctx.restore();

  // Pale cyan horizontal notepad rules
  ctx.strokeStyle = 'rgba(56, 142, 198, 0.28)';
  ctx.lineWidth = 1.4;
  for (let y = 148; y < LETTER_HEIGHT - 54; y += 52) {
    ctx.beginPath();
    ctx.moveTo(32, y);
    ctx.lineTo(LETTER_WIDTH - 32, y);
    ctx.stroke();
  }

  // Left pink margin line
  ctx.strokeStyle = 'rgba(220, 68, 68, 0.36)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(96, 80);
  ctx.lineTo(96, LETTER_HEIGHT - 40);
  ctx.stroke();

  drawRealisticPaperTexture(ctx, rand, {
    fiberCount: 280,
    speckCount: 450,
    fiberColor: 'rgba(130, 105, 45, 0.08)',
    speckDark: 'rgba(110, 85, 30, 0.06)',
    speckLight: 'rgba(255, 255, 245, 0.2)',
    creaseYs: [490],
    edgeVignette: 'rgba(128, 96, 30, 0.2)',
  });

  const sd = letter.shoppingData ?? {
    headerNote: letter.title,
    items: letter.paragraphs.map((p, idx) => ({
      text: p,
      checked: idx === 0,
      starred: idx === 1,
    })),
    footerReminder: `Note by ${letter.author} • ${letter.year}`,
  };

  // Handwritten title
  ctx.fillStyle = '#1e293b';
  ctx.font = '700 44px "Dancing Script", cursive, Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(sd.headerNote, 114, 134, LETTER_WIDTH - 160);

  // Underline scribble
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(114, 144);
  ctx.quadraticCurveTo(300, 152, 540, 141);
  ctx.stroke();

  // Checklist items
  let y = 200;
  for (const item of sd.items) {
    // Checkbox
    ctx.strokeStyle = '#1e3a5f';
    ctx.lineWidth = 2.6;
    ctx.strokeRect(114, y - 24, 26, 26);

    if (item.checked) {
      ctx.strokeStyle = '#15803d';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(118, y - 10);
      ctx.lineTo(126, y - 2);
      ctx.lineTo(144, y - 24);
      ctx.stroke();
    }

    ctx.fillStyle = item.checked ? '#64748b' : '#1e293b';
    ctx.font = '700 32px "Dancing Script", cursive, Georgia, serif';
    ctx.fillText(item.text, 158, y, LETTER_WIDTH - 220);

    if (item.checked) {
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(156, y - 9);
      ctx.lineTo(156 + Math.min(360, ctx.measureText(item.text).width), y - 9);
      ctx.stroke();
    }

    if (item.starred) {
      ctx.fillStyle = '#dc2626';
      ctx.font = '700 26px Georgia, serif';
      ctx.fillText('★', 58, y);
    }
    y += 52;
  }

  // Bottom sticky reminder box
  ctx.save();
  ctx.translate(LETTER_WIDTH - 245, LETTER_HEIGHT - 135);
  ctx.rotate(-0.04);
  ctx.fillStyle = 'rgba(254, 215, 170, 0.78)';
  ctx.shadowColor = 'rgba(0,0,0,0.18)';
  ctx.shadowBlur = 10;
  ctx.fillRect(0, 0, 200, 92);
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = '#7c2d12';
  ctx.font = '700 21px "Dancing Script", cursive, serif';
  wrapText(ctx, sd.footerReminder, 14, 30, 172, 26, 3);
  ctx.restore();

  // Dog-eared bottom-left corner curl
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, LETTER_HEIGHT - 64);
  ctx.lineTo(64, LETTER_HEIGHT);
  ctx.lineTo(0, LETTER_HEIGHT);
  ctx.closePath();
  ctx.fillStyle = '#d4c37d';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, LETTER_HEIGHT - 64);
  ctx.lineTo(64, LETTER_HEIGHT);
  ctx.lineTo(54, LETTER_HEIGHT - 54);
  ctx.closePath();
  ctx.fillStyle = '#e7d897';
  ctx.fill();
  ctx.restore();
}

/** 3. COLLEGE-RULED STUDY / LECTURE NOTES RENDERER */
function renderStudyNotesDocument(
  ctx: CanvasRenderingContext2D,
  letter: HistoricalLetter,
  rand: () => number
): void {
  // Crisp white-cool binder paper
  const bg = ctx.createLinearGradient(0, 0, LETTER_WIDTH, LETTER_HEIGHT);
  bg.addColorStop(0, '#fcfdff');
  bg.addColorStop(1, '#eef3f9');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, LETTER_WIDTH, LETTER_HEIGHT);

  // College-ruled pale blue lines
  ctx.strokeStyle = 'rgba(96, 165, 250, 0.34)';
  ctx.lineWidth = 1.25;
  for (let y = 136; y < LETTER_HEIGHT - 44; y += 36) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(LETTER_WIDTH, y);
    ctx.stroke();
  }

  // Classic double red/pink vertical margin rule
  ctx.strokeStyle = 'rgba(239, 68, 68, 0.45)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(96, 0);
  ctx.lineTo(96, LETTER_HEIGHT);
  ctx.moveTo(102, 0);
  ctx.lineTo(102, LETTER_HEIGHT);
  ctx.stroke();

  // 3 realistic punched binder holes along the left edge
  for (const hy of [160, 480, 800]) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(46, hy, 18, 0, Math.PI * 2);
    ctx.fillStyle = '#292524';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.7)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }

  drawRealisticPaperTexture(ctx, rand, {
    fiberCount: 220,
    speckCount: 380,
    fiberColor: 'rgba(100, 116, 139, 0.055)',
    speckDark: 'rgba(71, 85, 105, 0.045)',
    speckLight: 'rgba(255, 255, 255, 0.35)',
    creaseYs: [480],
    edgeVignette: 'rgba(71, 85, 105, 0.14)',
  });

  const st = letter.studyData ?? {
    subject: 'LECTURE NOTES',
    dateLabel: letter.year,
    topic: letter.title,
    highlightedTerms: ['Key Concept', 'Remember'],
    bullets: letter.paragraphs,
    formulaBox: 'E = m · c²',
    marginNote: 'Exam!',
  };

  // Header subject & date
  ctx.fillStyle = '#1e40af';
  ctx.font = '700 18px "Inter", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(st.subject.toUpperCase(), 118, 56);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#475569';
  ctx.fillText(st.dateLabel, LETTER_WIDTH - 42, 56);

  // Neon yellow highlighter behind Topic title!
  ctx.fillStyle = 'rgba(253, 224, 71, 0.58)';
  ctx.fillRect(114, 74, Math.min(540, st.topic.length * 19 + 44), 42);

  // Handwritten Topic Heading
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 32px "Cormorant Garamond", Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(st.topic, 122, 106, LETTER_WIDTH - 165);

  // Double ink underline
  ctx.strokeStyle = '#1d4ed8';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(118, 120);
  ctx.lineTo(LETTER_WIDTH - 56, 120);
  ctx.stroke();

  // Highlighted Key Terms pill strip (mint green highlighter)
  let y = 170;
  ctx.fillStyle = 'rgba(134, 239, 172, 0.48)';
  ctx.fillRect(116, y - 24, LETTER_WIDTH - 165, 32);
  ctx.fillStyle = '#065f46';
  ctx.font = '700 19px "Inter", sans-serif';
  ctx.fillText(`KEY TERMS: ${st.highlightedTerms.join('  •  ')}`, 124, y - 2, LETTER_WIDTH - 180);

  // Lecture Bullets
  y = 236;
  ctx.fillStyle = '#1e293b';
  ctx.font = '600 24px "Cormorant Garamond", Georgia, serif';
  for (let i = 0; i < st.bullets.length; i++) {
    ctx.fillStyle = '#2563eb';
    ctx.fillText(`${i + 1}.`, 118, y);
    ctx.fillStyle = '#1e293b';
    y = wrapText(ctx, st.bullets[i], 148, y, LETTER_WIDTH - 196, 36, 4);
    y += 18;
  }

  // Red margin annotation
  ctx.save();
  ctx.fillStyle = '#dc2626';
  ctx.font = '700 20px "Dancing Script", cursive, serif';
  ctx.translate(64, 340);
  ctx.rotate(-0.14);
  ctx.textAlign = 'center';
  ctx.fillText(`★ ${st.marginNote}`, 0, 0);
  ctx.restore();

  // Boxed Formula / Diagram Callout at bottom
  if (st.formulaBox) {
    const boxY = Math.max(y + 12, 745);
    ctx.fillStyle = 'rgba(219, 234, 254, 0.65)';
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 2.5;
    ctx.fillRect(126, boxY, LETTER_WIDTH - 186, 110);
    ctx.strokeRect(126, boxY, LETTER_WIDTH - 186, 110);

    ctx.fillStyle = '#1e3a8a';
    ctx.font = '700 14px "Inter", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('CORE FORMULA / SUMMARY', 144, boxY + 28);

    ctx.fillStyle = '#0f172a';
    ctx.font = '700 27px "Special Elite", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(st.formulaBox, 126 + (LETTER_WIDTH - 186) / 2, boxY + 74, LETTER_WIDTH - 220);
  }
}

/** 4. CLASSIC MULTI-COLUMN NEWSPAPER CLIPPING RENDERER */
function renderNewspaperDocument(
  ctx: CanvasRenderingContext2D,
  letter: HistoricalLetter,
  rand: () => number
): void {
  // Coarse fibrous aged newsprint background
  const bg = ctx.createLinearGradient(0, 0, LETTER_WIDTH, LETTER_HEIGHT);
  bg.addColorStop(0, '#eae5d8');
  bg.addColorStop(1, '#d9d2c0');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, LETTER_WIDTH, LETTER_HEIGHT);

  drawRealisticPaperTexture(ctx, rand, {
    fiberCount: 620,
    speckCount: 1100,
    fiberColor: 'rgba(85, 76, 62, 0.11)',
    speckDark: 'rgba(55, 48, 38, 0.11)',
    speckLight: 'rgba(255, 252, 240, 0.16)',
    creaseYs: [480],
    edgeVignette: 'rgba(72, 62, 45, 0.28)',
  });

  const np = letter.newspaperData ?? {
    masthead: 'THE DAILY CHRONICLE',
    editionLine: `${letter.location.toUpperCase()}  •  ${letter.year.toUpperCase()}  •  PRICE 5 CENTS`,
    headline: letter.title.toUpperCase(),
    subheadline: `Special Report from ${letter.author}`,
    byline: `BY ${letter.author.toUpperCase()}`,
    leftColumn: letter.paragraphs.slice(0, 2),
    rightColumn: letter.paragraphs.slice(1),
    caption: `Fig. 1 — Archival press plate, ${letter.year}.`,
    weatherBox: 'FORECAST: Clear skies & gentle breeze.',
  };

  // Masthead top rules
  ctx.fillStyle = '#1a1815';
  ctx.fillRect(36, 36, LETTER_WIDTH - 72, 5);
  ctx.fillRect(36, 45, LETTER_WIDTH - 72, 1.5);

  ctx.textAlign = 'center';
  ctx.font = '800 42px "Cinzel", Georgia, serif';
  ctx.fillText(np.masthead, LETTER_WIDTH / 2, 98, LETTER_WIDTH - 90);

  ctx.fillRect(36, 112, LETTER_WIDTH - 72, 2);
  ctx.font = '700 14px "Inter", sans-serif';
  ctx.fillStyle = '#3f3a32';
  ctx.fillText(np.editionLine, LETTER_WIDTH / 2, 134, LETTER_WIDTH - 80);
  ctx.fillStyle = '#1a1815';
  ctx.fillRect(36, 144, LETTER_WIDTH - 72, 3);

  // Dramatic Banner Headline
  ctx.font = '800 34px "Cinzel", Georgia, serif';
  ctx.fillText(np.headline, LETTER_WIDTH / 2, 194, LETTER_WIDTH - 84);

  ctx.font = 'italic 600 22px "Cormorant Garamond", Georgia, serif';
  ctx.fillStyle = '#3c352d';
  ctx.fillText(np.subheadline, LETTER_WIDTH / 2, 226, LETTER_WIDTH - 90);

  ctx.fillStyle = '#1a1815';
  ctx.fillRect(210, 240, LETTER_WIDTH - 420, 1.5);

  // Two-column layout divider
  const colDividerX = LETTER_WIDTH / 2;
  ctx.strokeStyle = 'rgba(26, 24, 21, 0.45)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(colDividerX, 260);
  ctx.lineTo(colDividerX, LETTER_HEIGHT - 50);
  ctx.stroke();

  // Left Column: Byline + Editorial text
  ctx.textAlign = 'left';
  ctx.fillStyle = '#1a1815';
  ctx.font = '700 14px "Inter", sans-serif';
  ctx.fillText(np.byline, 44, 278);

  ctx.font = '600 22px "Cormorant Garamond", Georgia, serif';
  let leftY = 312;
  for (const p of np.leftColumn) {
    leftY = wrapText(ctx, p, 44, leftY, colDividerX - 66, 29, 9);
    leftY += 16;
  }

  // Right Column: Engraved halftone illustration box + Continuation
  const imgX = colDividerX + 20;
  const imgW = LETTER_WIDTH - colDividerX - 64;
  const imgY = 266;
  const imgH = 195;

  ctx.fillStyle = '#cfc7b4';
  ctx.fillRect(imgX, imgY, imgW, imgH);
  ctx.strokeStyle = '#1a1815';
  ctx.lineWidth = 2;
  ctx.strokeRect(imgX, imgY, imgW, imgH);

  // Vintage crosshatch engraving lines inside illustration box
  ctx.strokeStyle = 'rgba(26, 24, 21, 0.18)';
  ctx.lineWidth = 1;
  for (let y = imgY + 6; y < imgY + imgH; y += 6) {
    ctx.beginPath();
    ctx.moveTo(imgX + 4, y);
    ctx.lineTo(imgX + imgW - 4, y);
    ctx.stroke();
  }
  drawOrnament(ctx, letter.ornament, imgX + imgW / 2, imgY + imgH / 2 - 6, '#1a1815');

  // Caption under engraving
  ctx.fillStyle = '#3f3a32';
  ctx.font = 'italic 600 16px "Cormorant Garamond", Georgia, serif';
  wrapText(ctx, np.caption, imgX, imgY + imgH + 22, imgW, 20, 2);

  // Right column article text
  ctx.fillStyle = '#1a1815';
  ctx.font = '600 22px "Cormorant Garamond", Georgia, serif';
  let rightY = imgY + imgH + 68;
  for (const p of np.rightColumn) {
    rightY = wrapText(ctx, p, imgX, rightY, imgW, 29, 9);
    rightY += 16;
  }

  // Weather / Classified footer box
  ctx.strokeStyle = '#1a1815';
  ctx.lineWidth = 2;
  ctx.strokeRect(44, LETTER_HEIGHT - 118, colDividerX - 66, 68);
  ctx.font = '700 13px "Inter", sans-serif';
  ctx.fillText('EDITION BULLETIN', 56, LETTER_HEIGHT - 94);
  ctx.font = '600 18px "Cormorant Garamond", Georgia, serif';
  wrapText(ctx, np.weatherBox, 56, LETTER_HEIGHT - 70, colDividerX - 90, 20, 2);
}

/** 5. MODERN COTTON STATIONERY / AIRMAIL LETTER RENDERER */
function renderModernLetterDocument(
  ctx: CanvasRenderingContext2D,
  letter: HistoricalLetter,
  rand: () => number
): void {
  const bg = ctx.createLinearGradient(0, 0, LETTER_WIDTH, LETTER_HEIGHT);
  bg.addColorStop(0, '#ffffff');
  bg.addColorStop(1, '#f4f1ea');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, LETTER_WIDTH, LETTER_HEIGHT);

  // Authentic red-and-navy diagonal airmail border stripes
  const stripeSize = 22;
  const band = 16;
  for (let x = -20; x < LETTER_WIDTH + 20; x += stripeSize * 2) {
    ctx.fillStyle = '#c81e1e';
    ctx.fillRect(x, 0, stripeSize, band);
    ctx.fillRect(x, LETTER_HEIGHT - band, stripeSize, band);
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(x + stripeSize, 0, stripeSize, band);
    ctx.fillRect(x + stripeSize, LETTER_HEIGHT - band, stripeSize, band);
  }

  drawRealisticPaperTexture(ctx, rand, {
    fiberCount: 240,
    speckCount: 300,
    fiberColor: 'rgba(100, 95, 88, 0.05)',
    speckDark: 'rgba(80, 75, 70, 0.04)',
    speckLight: 'rgba(255, 255, 255, 0.3)',
    creaseYs: [320, 640],
    edgeVignette: 'rgba(55, 48, 40, 0.11)',
  });

  // Modern Postage Stamp in Top-Right + Wavy Cancellation Marks
  const stX = LETTER_WIDTH - 140;
  const stY = 58;
  ctx.fillStyle = letter.sealColor;
  ctx.fillRect(stX, stY, 82, 98);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.setLineDash([5, 5]);
  ctx.strokeRect(stX, stY, 82, 98);
  ctx.setLineDash([]);
  drawOrnament(ctx, letter.ornament, stX + 41, stY + 46, '#ffffff');
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 12px "Inter", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('AIRMAIL', stX + 41, stY + 86);

  // Postal cancellation waves
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.42)';
  ctx.lineWidth = 1.8;
  for (let w = 0; w < 4; w++) {
    ctx.beginPath();
    const wy = stY + 26 + w * 14;
    ctx.moveTo(stX - 68, wy);
    ctx.bezierCurveTo(stX - 45, wy - 8, stX - 25, wy + 8, stX + 12, wy);
    ctx.stroke();
  }

  // Clean Modern Letterhead
  ctx.textAlign = 'left';
  ctx.fillStyle = '#1e3a8a';
  ctx.font = '700 14px "Inter", sans-serif';
  ctx.fillText(letter.headerLine.toUpperCase(), 62, 82);

  ctx.fillStyle = '#0f172a';
  ctx.font = '700 30px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(letter.title, 62, 122, LETTER_WIDTH - 230);

  ctx.fillStyle = '#64748b';
  ctx.font = '500 16px "Inter", sans-serif';
  ctx.fillText(`${letter.location} • ${letter.year}`, 62, 152);

  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(62, 174, LETTER_WIDTH - 124, 2);

  // Salutation & Body
  ctx.fillStyle = '#0f172a';
  ctx.font = '600 24px "Cormorant Garamond", Georgia, serif';
  let y = 232;
  ctx.fillText(letter.salutation, 62, y);
  y += 46;

  ctx.font = '500 24px "Cormorant Garamond", Georgia, serif';
  for (const para of letter.paragraphs) {
    y = wrapText(ctx, para, 62, y, LETTER_WIDTH - 124, 36);
    y += 22;
  }

  const sigY = Math.min(Math.max(y + 24, 735), 795);
  ctx.fillStyle = '#475569';
  ctx.font = 'italic 600 22px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(letter.closing, 62, sigY);

  ctx.fillStyle = '#1e3a8a';
  ctx.font = '700 44px "Dancing Script", cursive, Georgia, serif';
  ctx.fillText(letter.signature, 68, sigY + 56);
}

// ============================================================================
// CLASSIC ARCHIVAL LETTER RENDERER (PARCHMENT, VICTORIAN, IMPERIAL, NOTEBOOK, TELEGRAM)
// ============================================================================
interface Palette {
  bgTop: string;
  bgBottom: string;
  vignette: string;
  borderOuter: string;
  borderInner: string;
  inkPrimary: string;
  inkMuted: string;
  accent: string;
  bodyFont: string;
  titleFont: string;
  sigFont: string;
}

function getClassicPalette(style: PaperStyle): Palette {
  switch (style) {
    case 'victorian':
      return {
        bgTop: '#faf5ea',
        bgBottom: '#eadcc3',
        vignette: 'rgba(92, 74, 52, 0.24)',
        borderOuter: '#4b3b2c',
        borderInner: '#9e8463',
        inkPrimary: '#231b15',
        inkMuted: '#5b4b3c',
        accent: '#6f2c3f',
        bodyFont: '600 24.5px "Cormorant Garamond", Georgia, serif',
        titleFont: '700 30px "Cinzel", Georgia, serif',
        sigFont: '700 44px "Dancing Script", cursive, Georgia, serif',
      };
    case 'imperial':
      return {
        bgTop: '#f8f0dc',
        bgBottom: '#e3d0a6',
        vignette: 'rgba(110, 62, 24, 0.28)',
        borderOuter: '#7f1d1d',
        borderInner: '#b48a3e',
        inkPrimary: '#1f1612',
        inkMuted: '#5e3f2f',
        accent: '#881b1b',
        bodyFont: '600 25px "Cormorant Garamond", Georgia, serif',
        titleFont: '800 31px "Cinzel", Georgia, serif',
        sigFont: '700 46px "Dancing Script", cursive, Georgia, serif',
      };
    case 'notebook':
      return {
        bgTop: '#f2ead9',
        bgBottom: '#ddd0b2',
        vignette: 'rgba(72, 62, 42, 0.25)',
        borderOuter: '#475544',
        borderInner: '#8a9a80',
        inkPrimary: '#1f2620',
        inkMuted: '#4b5748',
        accent: '#285240',
        bodyFont: '600 24.5px "Cormorant Garamond", Georgia, serif',
        titleFont: '700 29px "Cinzel", Georgia, serif',
        sigFont: '700 42px "Dancing Script", cursive, Georgia, serif',
      };
    case 'telegram':
      return {
        bgTop: '#f4efe3',
        bgBottom: '#e0d7c1',
        vignette: 'rgba(65, 58, 46, 0.24)',
        borderOuter: '#334155',
        borderInner: '#64748b',
        inkPrimary: '#1e242b',
        inkMuted: '#475569',
        accent: '#0f4c5c',
        bodyFont: '400 20.5px "Special Elite", "Courier New", monospace',
        titleFont: '700 27px "Cinzel", Georgia, serif',
        sigFont: '700 40px "Dancing Script", cursive, Georgia, serif',
      };
    case 'parchment':
    default:
      return {
        bgTop: '#f3e5c3',
        bgBottom: '#dbc798',
        vignette: 'rgba(104, 67, 25, 0.34)',
        borderOuter: '#7a5228',
        borderInner: '#a77b43',
        inkPrimary: '#2a1d11',
        inkMuted: '#63482d',
        accent: '#8a3a1e',
        bodyFont: '600 25px "Cormorant Garamond", Georgia, serif',
        titleFont: '700 32px "Cinzel", Georgia, serif',
        sigFont: '700 44px "Dancing Script", cursive, Georgia, serif',
      };
  }
}

function renderClassicArchivalLetter(
  ctx: CanvasRenderingContext2D,
  letter: HistoricalLetter,
  rand: () => number
): void {
  const pal = getClassicPalette(letter.paperStyle);

  const bg = ctx.createLinearGradient(0, 0, LETTER_WIDTH, LETTER_HEIGHT);
  bg.addColorStop(0, pal.bgTop);
  bg.addColorStop(1, pal.bgBottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, LETTER_WIDTH, LETTER_HEIGHT);

  // Organic tea/age stains
  for (let i = 0; i < 10; i++) {
    const sx = rand() * LETTER_WIDTH;
    const sy = rand() * LETTER_HEIGHT;
    const sr = 55 + rand() * 145;
    const stain = ctx.createRadialGradient(sx, sy, 5, sx, sy, sr);
    stain.addColorStop(0, 'rgba(130, 92, 42, 0.09)');
    stain.addColorStop(1, 'rgba(130, 92, 42, 0)');
    ctx.fillStyle = stain;
    ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
  }

  // Era-specific subtle background rulings
  if (letter.paperStyle === 'notebook') {
    ctx.strokeStyle = 'rgba(71, 95, 78, 0.14)';
    ctx.lineWidth = 1;
    for (let y = 175; y < LETTER_HEIGHT - 80; y += 34) {
      ctx.beginPath();
      ctx.moveTo(56, y);
      ctx.lineTo(LETTER_WIDTH - 56, y);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(155, 55, 55, 0.24)';
    ctx.beginPath();
    ctx.moveTo(92, 56);
    ctx.lineTo(92, LETTER_HEIGHT - 56);
    ctx.stroke();
  } else if (letter.paperStyle === 'victorian') {
    ctx.strokeStyle = 'rgba(110, 88, 60, 0.09)';
    ctx.lineWidth = 1;
    for (let y = 195; y < LETTER_HEIGHT - 120; y += 38) {
      ctx.beginPath();
      ctx.moveTo(64, y);
      ctx.lineTo(LETTER_WIDTH - 64, y);
      ctx.stroke();
    }
  }

  drawRealisticPaperTexture(ctx, rand, {
    fiberCount: 440,
    speckCount: 820,
    fiberColor: 'rgba(105, 74, 38, 0.095)',
    speckDark: 'rgba(92, 62, 30, 0.085)',
    speckLight: 'rgba(255, 252, 240, 0.15)',
    creaseYs: letter.paperStyle === 'telegram' ? [320, 640] : [480],
    edgeVignette: pal.vignette,
  });

  // Double archival border & corner ornaments
  ctx.strokeStyle = pal.borderOuter;
  ctx.lineWidth = 3.5;
  ctx.strokeRect(28, 28, LETTER_WIDTH - 56, LETTER_HEIGHT - 56);

  ctx.strokeStyle = pal.borderInner;
  ctx.lineWidth = 1.4;
  ctx.strokeRect(38, 38, LETTER_WIDTH - 76, LETTER_HEIGHT - 76);

  ctx.fillStyle = pal.accent;
  for (const [cx, cy] of [
    [38, 38],
    [LETTER_WIDTH - 38, 38],
    [38, LETTER_HEIGHT - 38],
    [LETTER_WIDTH - 38, LETTER_HEIGHT - 38],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }

  drawOrnament(ctx, letter.ornament, LETTER_WIDTH / 2, 82, pal.accent);

  ctx.fillStyle = pal.inkMuted;
  ctx.font = '700 15px "Cinzel", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(letter.headerLine.toUpperCase(), LETTER_WIDTH / 2, 128);

  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(110, 144);
  ctx.lineTo(LETTER_WIDTH - 110, 144);
  ctx.stroke();

  ctx.fillStyle = pal.inkPrimary;
  ctx.font = pal.titleFont;
  ctx.fillText(letter.title, LETTER_WIDTH / 2, 186, LETTER_WIDTH - 120);

  ctx.fillStyle = pal.accent;
  ctx.font = 'italic 600 19px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(
    `${letter.author}  —  ${letter.location}, ${letter.year}`,
    LETTER_WIDTH / 2,
    218,
    LETTER_WIDTH - 120
  );

  const ribbonGrad = ctx.createLinearGradient(70, 0, LETTER_WIDTH - 70, 0);
  ribbonGrad.addColorStop(0, 'rgba(0,0,0,0)');
  ribbonGrad.addColorStop(0.18, pal.accent);
  ribbonGrad.addColorStop(0.82, pal.borderOuter);
  ribbonGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = ribbonGrad;
  ctx.fillRect(70, 234, LETTER_WIDTH - 140, 3);

  const leftMargin = letter.paperStyle === 'notebook' ? 108 : 74;
  const maxTextWidth = LETTER_WIDTH - leftMargin - 74;
  ctx.textAlign = 'left';

  ctx.fillStyle = pal.inkPrimary;
  ctx.font =
    letter.paperStyle === 'telegram'
      ? '700 21px "Special Elite", monospace'
      : 'italic 700 27px "Cormorant Garamond", Georgia, serif';
  let cursorY = 286;
  ctx.fillText(letter.salutation, leftMargin, cursorY);
  cursorY += 44;

  ctx.font = pal.bodyFont;
  const lineH = letter.paperStyle === 'telegram' ? 32 : 35;
  for (const para of letter.paragraphs) {
    cursorY = wrapText(ctx, para, leftMargin, cursorY, maxTextWidth, lineH);
    cursorY += 20;
  }

  const sigY = Math.min(Math.max(cursorY + 24, 760), 806);
  ctx.fillStyle = pal.inkMuted;
  ctx.font = 'italic 600 23px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(letter.closing, leftMargin, sigY);

  ctx.fillStyle = pal.inkPrimary;
  ctx.font = pal.sigFont;
  ctx.fillText(letter.signature, leftMargin + 10, sigY + 54);

  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(leftMargin + 8, sigY + 66);
  ctx.quadraticCurveTo(leftMargin + 140, sigY + 56, leftMargin + 250, sigY + 70);
  ctx.stroke();

  if (letter.stampText) {
    drawRubberStamp(ctx, letter.stampText, LETTER_WIDTH - 165, 290, pal.accent);
  }

  drawWaxSeal(
    ctx,
    LETTER_WIDTH - 132,
    LETTER_HEIGHT - 134,
    letter.sealColor,
    letter.sealInitial,
    rand
  );

  ctx.fillStyle = pal.inkMuted;
  ctx.font = '600 13px "Cinzel", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    'SHREDDED HISTORY ARCHIVE',
    LETTER_WIDTH / 2,
    LETTER_HEIGHT - 48
  );
}

/**
 * Step 1: Procedurally generate the intact document with substrate matching its exact type
 * (historical parchment, store receipt, shopping list, study notes, newspaper, modern airmail).
 */
export function renderLetterToCanvas(letter: HistoricalLetter): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = LETTER_WIDTH;
  canvas.height = LETTER_HEIGHT;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(hashString(letter.id + letter.title));

  switch (letter.paperStyle) {
    case 'receipt':
      renderReceiptDocument(ctx, letter, rand);
      break;
    case 'shopping-list':
      renderShoppingListDocument(ctx, letter, rand);
      break;
    case 'study-notes':
      renderStudyNotesDocument(ctx, letter, rand);
      break;
    case 'newspaper':
      renderNewspaperDocument(ctx, letter, rand);
      break;
    case 'modern-letter':
      renderModernLetterDocument(ctx, letter, rand);
      break;
    default:
      renderClassicArchivalLetter(ctx, letter, rand);
      break;
  }

  return canvas;
}

/**
 * Applies realistic forensic physical damage to an individual shredded piece:
 * burned edges, water-soaked ink bleed, mud/grime smudges, or faded unreadable wash.
 */
function applyForensicDamage(
  pctx: CanvasRenderingContext2D,
  sw: number,
  sh: number,
  damage: DamageEffect,
  rand: () => number
): void {
  pctx.save();

  if (damage === 'burned') {
    // Charred scorch crescent + warm amber singed halo + ash speckles
    const cx = rand() > 0.5 ? sw * 0.15 : sw * 0.85;
    const cy = sh * (0.22 + rand() * 0.55);
    const radius = Math.min(sw, sh) * (0.58 + rand() * 0.35);

    const scorch = pctx.createRadialGradient(cx, cy, radius * 0.12, cx, cy, radius);
    scorch.addColorStop(0, 'rgba(18, 10, 6, 0.94)');
    scorch.addColorStop(0.45, 'rgba(48, 22, 9, 0.82)');
    scorch.addColorStop(0.74, 'rgba(146, 64, 14, 0.45)');
    scorch.addColorStop(1, 'rgba(146, 64, 14, 0)');
    pctx.fillStyle = scorch;
    pctx.fillRect(0, 0, sw, sh);

    // Ash / soot flecks
    for (let i = 0; i < 65; i++) {
      const ax = cx + (rand() - 0.5) * radius * 2.1;
      const ay = cy + (rand() - 0.5) * radius * 2.1;
      pctx.fillStyle = `rgba(20, 12, 8, ${0.25 + rand() * 0.45})`;
      pctx.fillRect(ax, ay, 1.2 + rand() * 2.2, 1.2 + rand() * 2.2);
    }
  } else if (damage === 'water') {
    // Water-damaged puddle + blurred wash + darker dried tide-mark rim
    const wx = sw * (0.25 + rand() * 0.5);
    const wy = sh * (0.28 + rand() * 0.44);
    const rx = Math.max(sw * 0.48, 42);
    const ry = Math.max(sh * 0.24, 58);

    const wash = pctx.createRadialGradient(wx, wy, 4, wx, wy, Math.max(rx, ry));
    wash.addColorStop(0, 'rgba(215, 232, 245, 0.62)');
    wash.addColorStop(0.68, 'rgba(165, 195, 215, 0.46)');
    wash.addColorStop(0.88, 'rgba(72, 102, 128, 0.42)');
    wash.addColorStop(1, 'rgba(72, 102, 128, 0)');
    pctx.fillStyle = wash;
    pctx.fillRect(0, 0, sw, sh);

    // Organic dried water tide-ring outline
    pctx.strokeStyle = 'rgba(74, 98, 118, 0.36)';
    pctx.lineWidth = 2.4;
    pctx.beginPath();
    pctx.ellipse(wx, wy, rx * 0.78, ry * 0.78, (rand() - 0.5) * 0.5, 0, Math.PI * 2);
    pctx.stroke();
  } else if (damage === 'dirty') {
    // Mud, oil & grime smudges + fingerprint-like streaks
    for (let s = 0; s < 4; s++) {
      const dx = sw * (0.15 + rand() * 0.7);
      const dy = sh * (0.15 + rand() * 0.7);
      const dr = Math.min(sw, sh) * (0.35 + rand() * 0.4);
      const grime = pctx.createRadialGradient(dx, dy, 2, dx, dy, dr);
      grime.addColorStop(0, 'rgba(66, 44, 24, 0.68)');
      grime.addColorStop(0.6, 'rgba(92, 66, 38, 0.42)');
      grime.addColorStop(1, 'rgba(92, 66, 38, 0)');
      pctx.fillStyle = grime;
      pctx.fillRect(0, 0, sw, sh);
    }
    for (let i = 0; i < 95; i++) {
      pctx.fillStyle = `rgba(54, 36, 18, ${0.18 + rand() * 0.4})`;
      pctx.fillRect(rand() * sw, rand() * sh, 1 + rand() * 2.8, 1 + rand() * 2.8);
    }
  } else if (damage === 'faded') {
    // Sun-bleached / unreadable faded ink veil across center band
    const fy = sh * (0.18 + rand() * 0.25);
    const fh = sh * 0.52;
    const fadeGrad = pctx.createLinearGradient(0, fy, 0, fy + fh);
    fadeGrad.addColorStop(0, 'rgba(244, 238, 224, 0.08)');
    fadeGrad.addColorStop(0.28, 'rgba(244, 238, 224, 0.80)');
    fadeGrad.addColorStop(0.72, 'rgba(244, 238, 224, 0.82)');
    fadeGrad.addColorStop(1, 'rgba(244, 238, 224, 0.10)');
    pctx.fillStyle = fadeGrad;
    pctx.fillRect(0, fy, sw, fh);
  }

  pctx.restore();
}

/** Generates normalized pixel track sizes (uniform OR varied irregular proportions) */
function computeTrackSizes(
  totalPx: number,
  count: number,
  irregular: boolean,
  rand: () => number
): number[] {
  if (!irregular || count <= 1) {
    const base = Math.floor(totalPx / count);
    return Array.from({ length: count }, (_, i) =>
      i === count - 1 ? totalPx - base * (count - 1) : base
    );
  }
  const weights = Array.from({ length: count }, (_, i) => {
    // Alternate bias so adjacent pieces visibly contrast (narrow vs wide / square vs tall)
    const bias = i % 2 === 0 ? 0.62 : 1.32;
    return Math.max(0.55, Math.min(1.55, bias + (rand() - 0.5) * 0.48));
  });
  const sum = weights.reduce((a, b) => a + b, 0);
  const sizes: number[] = [];
  let acc = 0;
  for (let i = 0; i < count; i++) {
    if (i === count - 1) {
      sizes.push(totalPx - acc);
    } else {
      const px = Math.max(48, Math.round((weights[i] / sum) * totalPx));
      sizes.push(px);
      acc += px;
    }
  }
  return sizes;
}

/**
 * Step 2: Realistic Mechanical Paper Shredder Engine.
 * Slices the intact document into jagged, organic micro-serrated strips or cross-cut pieces
 * with optional irregular strip/square/rectangle proportions, forensic damage, and missing pieces.
 */
export function shredLetterCanvas(
  sourceCanvas: HTMLCanvasElement,
  config: ShredConfig,
  seedKey: string
): ShredPiece[] {
  const {
    cols,
    rows,
    allowRotation,
    irregularCuts = false,
    damages = [],
    missingCount = 0,
  } = config;
  const rand = mulberry32(hashString(seedKey + '-shred'));

  const colWidths = computeTrackSizes(sourceCanvas.width, cols, irregularCuts, rand);
  const rowHeights = computeTrackSizes(sourceCanvas.height, rows, irregularCuts, rand);

  const colOffsets: number[] = [];
  let cxAcc = 0;
  for (const w of colWidths) {
    colOffsets.push(cxAcc);
    cxAcc += w;
  }

  const rowOffsets: number[] = [];
  let ryAcc = 0;
  for (const h of rowHeights) {
    rowOffsets.push(ryAcc);
    ryAcc += h;
  }

  const total = cols * rows;

  // Choose which slot indices are permanently missing (lost in shredder bin)
  const missingSet = new Set<number>();
  const safeMissingCount = Math.min(missingCount, Math.max(0, total - 3));
  while (missingSet.size < safeMissingCount) {
    const pick = Math.floor(rand() * total);
    missingSet.add(pick);
  }

  // Choose damaged pieces (~35–45% of surviving pieces when damages are enabled)
  const damageMap = new Map<number, DamageEffect>();
  if (damages.length > 0) {
    const survivingSlots = Array.from({ length: total }, (_, i) => i).filter(
      (i) => !missingSet.has(i)
    );
    const targetDamaged = Math.max(
      2,
      Math.min(survivingSlots.length - 1, Math.round(survivingSlots.length * 0.42))
    );
    for (let i = survivingSlots.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [survivingSlots[i], survivingSlots[j]] = [survivingSlots[j], survivingSlots[i]];
    }
    for (let k = 0; k < targetDamaged; k++) {
      damageMap.set(survivingSlots[k], damages[k % damages.length]);
    }
  }

  const pieces: ShredPiece[] = [];

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const slotIndex = row * cols + col;
      const sx = colOffsets[col];
      const sy = rowOffsets[row];
      const sw = colWidths[col];
      const sh = rowHeights[row];

      const pieceCanvas = document.createElement('canvas');
      pieceCanvas.width = sw;
      pieceCanvas.height = sh;
      const pctx = pieceCanvas.getContext('2d')!;

      // Build realistic organic jagged blade serrations on interior cut edges
      pctx.save();
      pctx.beginPath();

      const step = 9;
      pctx.moveTo(0, 0);

      if (row > 0) {
        for (let x = step; x < sw; x += step) {
          const j = 1.2 + Math.abs(Math.sin(x * 0.27 + col * 2.1)) * 2.4 + rand() * 1.1;
          pctx.lineTo(x, Math.floor(x / step) % 2 === 0 ? j : 0.3);
        }
      }
      pctx.lineTo(sw, 0);

      if (col < cols - 1) {
        for (let y = step; y < sh; y += step) {
          const j = 1.2 + Math.abs(Math.cos(y * 0.21 + row * 1.7)) * 2.4 + rand() * 1.1;
          pctx.lineTo(Math.floor(y / step) % 2 === 0 ? sw - j : sw - 0.3, y);
        }
      }
      pctx.lineTo(sw, sh);

      if (row < rows - 1) {
        for (let x = sw - step; x > 0; x -= step) {
          const j = 1.2 + Math.abs(Math.sin(x * 0.25 + row)) * 2.4 + rand() * 1.1;
          pctx.lineTo(x, Math.floor(x / step) % 2 === 0 ? sh - j : sh - 0.3);
        }
      }
      pctx.lineTo(0, sh);

      if (col > 0) {
        for (let y = sh - step; y > 0; y -= step) {
          const j = 1.2 + Math.abs(Math.cos(y * 0.23 + col)) * 2.4 + rand() * 1.1;
          pctx.lineTo(Math.floor(y / step) % 2 === 0 ? j : 0.3, y);
        }
      }
      pctx.closePath();
      pctx.clip();

      pctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, sw, sh);

      const pieceDamage = damageMap.get(slotIndex);
      if (pieceDamage) {
        applyForensicDamage(pctx, sw, sh, pieceDamage, rand);
      }

      pctx.strokeStyle = 'rgba(255, 253, 246, 0.72)';
      pctx.lineWidth = 2.2;
      pctx.stroke();

      pctx.strokeStyle = 'rgba(42, 30, 18, 0.22)';
      pctx.lineWidth = 0.8;
      pctx.stroke();
      pctx.restore();

      const isMissing = missingSet.has(slotIndex);
      const shouldFlip = !isMissing && allowRotation && rand() > 0.45;
      pieces.push({
        id: `piece-${row}-${col}`,
        col,
        row,
        slotIndex,
        // WebP keeps the torn edges transparent and is about 8x smaller than PNG here
        dataUrl: pieceCanvas.toDataURL('image/webp', 0.92),
        width: sw,
        height: sh,
        xFrac: sx / sourceCanvas.width,
        yFrac: sy / sourceCanvas.height,
        wFrac: sw / sourceCanvas.width,
        hFrac: sh / sourceCanvas.height,
        rotation: shouldFlip ? 180 : 0,
        placed: false,
        currentSlot: null,
        deskX: 15 + rand() * 70,
        deskY: 16 + rand() * 68,
        zIndex: slotIndex + 2,
        trayTilt: (rand() - 0.5) * 6.5,
        damage: pieceDamage,
        isMissing,
      });
    }
  }

  const playable = pieces.filter((p) => !p.isMissing);
  if (
    allowRotation &&
    playable.filter((p) => p.rotation === 180).length < 2 &&
    playable.length >= 4
  ) {
    playable[1].rotation = 180;
    playable[Math.min(3, playable.length - 1)].rotation = 180;
  }

  for (let i = pieces.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pieces[i], pieces[j]] = [pieces[j], pieces[i]];
  }

  // Spread pieces neatly across the open Freeform Desk so all are visible & grabbable
  const visible = pieces.filter((p) => !p.isMissing);
  const spreadCols = Math.ceil(Math.sqrt(visible.length * 1.15));
  const spreadRows = Math.ceil(visible.length / spreadCols);
  visible.forEach((p, idx) => {
    const sc = idx % spreadCols;
    const sr = Math.floor(idx / spreadCols);
    const baseX = 14 + ((sc + 0.5) / spreadCols) * 72;
    const baseY = 14 + ((sr + 0.5) / spreadRows) * 72;
    p.deskX = Math.max(10, Math.min(90, baseX + (rand() - 0.5) * 9));
    p.deskY = Math.max(12, Math.min(88, baseY + (rand() - 0.5) * 9));
    p.zIndex = 10 + idx;
  });

  if (pieces.every((p, idx) => p.slotIndex === idx) && pieces.length > 1) {
    [pieces[0], pieces[1]] = [pieces[1], pieces[0]];
  }

  return pieces;
}
