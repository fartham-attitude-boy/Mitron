import { NoteChapter } from '../types';

export type MindMapTheme = 'whiteboard' | 'neon';

const BRANCH_PALETTE_LIGHT = [
  { main: '#7C3AED', soft: '#F3E8FF', border: '#C4B5FD', text: '#4C1D95' },
  { main: '#0284C7', soft: '#E0F2FE', border: '#7DD3FC', text: '#0C4A6E' },
  { main: '#059669', soft: '#D1FAE5', border: '#6EE7B7', text: '#064E3B' },
  { main: '#DB2777', soft: '#FCE7F3', border: '#F9A8D4', text: '#831843' },
  { main: '#D97706', soft: '#FEF3C7', border: '#FCD34D', text: '#78350F' },
  { main: '#4F46E5', soft: '#E0E7FF', border: '#A5B4FC', text: '#312E81' },
  { main: '#0D9488', soft: '#CCFBF1', border: '#5EEAD4', text: '#134E4A' },
  { main: '#E11D48', soft: '#FFE4E6', border: '#FDA4AF', text: '#881337' },
];

const BRANCH_PALETTE_DARK = [
  { main: '#A78BFA', soft: '#261C3D', border: '#7C3AED', text: '#EDE9FE' },
  { main: '#38BDF8', soft: '#102A3A', border: '#0284C7', text: '#E0F2FE' },
  { main: '#34D399', soft: '#0F2E26', border: '#059669', text: '#D1FAE5' },
  { main: '#F472B6', soft: '#38162B', border: '#DB2777', text: '#FCE7F3' },
  { main: '#FBBF24', soft: '#35250E', border: '#D97706', text: '#FEF3C7' },
  { main: '#818CF8', soft: '#1D2042', border: '#4F46E5', text: '#E0E7FF' },
  { main: '#2DD4BF', soft: '#0E2E2E', border: '#0D9488', text: '#CCFBF1' },
  { main: '#FB7185', soft: '#3B1620', border: '#E11D48', text: '#FFE4E6' },
];

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines) {
    let last = lines[maxLines - 1];
    while (ctx.measureText(`${last}…`).width > maxWidth && last.length > 4) {
      last = last.slice(0, -1);
    }
    if (words.join(' ').length > lines.join(' ').length + 2) {
      lines[maxLines - 1] = `${last.replace(/[.,;:\s-]+$/, '')}…`;
    }
  }
  return lines;
}

function parseBranch(raw: string, index: number): { heading: string; detail: string } {
  const cleaned = raw.replace(/^\d+[.)]\s*/, '').trim();
  const splitMatch = cleaned.match(/^(.{3,48}?)\s*(?:—|–|:|\s-\s)\s*(.+)$/);
  if (splitMatch) {
    return { heading: splitMatch[1].trim(), detail: splitMatch[2].trim() };
  }
  const words = cleaned.split(/\s+/);
  if (words.length <= 5) {
    return { heading: cleaned || `Concept ${index + 1}`, detail: '' };
  }
  return {
    heading: words.slice(0, 4).join(' '),
    detail: words.slice(4).join(' '),
  };
}

export function renderChapterMindMapPng(
  note: NoteChapter,
  theme: MindMapTheme = 'whiteboard'
): string {
  const W = 1600;
  const H = 900;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const isDark = theme === 'neon';
  const palette = isDark ? BRANCH_PALETTE_DARK : BRANCH_PALETTE_LIGHT;

  // 1. Background + Subtle Dot Grid
  ctx.fillStyle = isDark ? '#0F0D1A' : '#FAF8FF';
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = isDark ? 'rgba(167, 139, 250, 0.12)' : 'rgba(124, 58, 237, 0.10)';
  for (let gx = 32; gx < W; gx += 32) {
    for (let gy = 32; gy < H; gy += 32) {
      ctx.beginPath();
      ctx.arc(gx, gy, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 2. Top Header Strip
  ctx.fillStyle = isDark ? '#A78BFA' : '#6D28D9';
  ctx.font = '700 18px "Inter", system-ui, -apple-system, sans-serif';
  ctx.fillText(`MITRON CBSE MIND MAP  •  ${note.grade.toUpperCase()} ${note.subject.toUpperCase()}`, 44, 44);

  ctx.fillStyle = isDark ? '#94A3B8' : '#64748B';
  ctx.font = '500 15px "Inter", system-ui, -apple-system, sans-serif';
  const chapterMeta = note.chapterLabel.slice(0, 68);
  const metaW = ctx.measureText(chapterMeta).width;
  ctx.fillText(chapterMeta, W - 44 - metaW, 44);

  // 3. Prepare Branches (4–8 nodes split evenly left & right)
  const rawBranches =
    note.mindMapBranches && note.mindMapBranches.length > 0
      ? note.mindMapBranches.slice(0, 8)
      : [
          'Core Definitions — Key concepts and NCERT fundamentals',
          'Laws & Principles — Rules governing this chapter',
          'Mechanisms & Processes — Step-by-step explanations',
          'Key Formulas — Equations and SI units',
          'Worked Applications — Common CBSE numericals',
          'Exam Pointers — High-weightage board tips',
        ];

  const half = Math.ceil(rawBranches.length / 2);
  const leftBranches = rawBranches.slice(0, half);
  const rightBranches = rawBranches.slice(half);

  const hasFormulas = note.formulas && note.formulas.length > 0;
  const centerX = W / 2;
  const centerY = hasFormulas ? 405 : 455;
  const centerW = 310;
  const centerH = 152;

  const usableTop = 86;
  const usableBottom = hasFormulas ? 725 : 835;
  const cardW = 470;

  const drawSide = (branches: string[], side: 'left' | 'right', colorOffset: number) => {
    const count = branches.length;
    if (count === 0) return;
    const span = usableBottom - usableTop;
    const slotH = span / count;
    const cardH = Math.min(136, Math.max(92, slotH - 20));
    const cardX = side === 'left' ? 44 : W - 44 - cardW;

    branches.forEach((rawText, idx) => {
      const col = palette[(idx + colorOffset) % palette.length];
      const cardCenterY = usableTop + slotH * idx + slotH / 2;
      const cardY = cardCenterY - cardH / 2;
      const { heading, detail } = parseBranch(rawText, idx + colorOffset);

      // Curved connector from center node edge to branch card edge
      const startX = side === 'left' ? centerX - centerW / 2 : centerX + centerW / 2;
      const startY = centerY + ((idx - (count - 1) / 2) * 22);
      const endX = side === 'left' ? cardX + cardW : cardX;
      const endY = cardCenterY;
      const ctrlOffset = side === 'left' ? -105 : 105;

      ctx.save();
      ctx.strokeStyle = col.main;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.bezierCurveTo(startX + ctrlOffset, startY, endX - ctrlOffset, endY, endX, endY);
      ctx.stroke();

      // Connection endpoint dot
      ctx.fillStyle = col.main;
      ctx.beginPath();
      ctx.arc(endX, endY, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Branch Card Box
      ctx.save();
      ctx.shadowColor = isDark ? 'rgba(0,0,0,0.45)' : 'rgba(15,23,42,0.08)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 5;
      drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 16);
      ctx.fillStyle = col.soft;
      ctx.fill();
      ctx.restore();

      drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 16);
      ctx.strokeStyle = col.border;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Accent pill bar on inner edge
      const accentX = side === 'left' ? cardX + cardW - 8 : cardX;
      drawRoundedRect(ctx, accentX, cardY + 12, 8, cardH - 24, 4);
      ctx.fillStyle = col.main;
      ctx.fill();

      // Number badge
      const badgeX = side === 'left' ? cardX + 16 : cardX + 22;
      const badgeY = cardY + 16;
      drawRoundedRect(ctx, badgeX, badgeY, 28, 28, 9);
      ctx.fillStyle = col.main;
      ctx.fill();
      ctx.fillStyle = isDark ? '#0F0D1A' : '#FFFFFF';
      ctx.font = '800 14px "Inter", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(idx + colorOffset + 1), badgeX + 14, badgeY + 14.5);

      // Heading text
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = col.text;
      ctx.font = '700 18px "Inter", system-ui, sans-serif';
      const headMaxW = cardW - 72;
      const headLines = wrapLines(ctx, heading, headMaxW, detail ? 1 : 2);
      headLines.forEach((line, li) => {
        ctx.fillText(line, badgeX + 38, cardY + 18 + li * 22);
      });

      // Detail lines
      if (detail) {
        ctx.fillStyle = isDark ? '#CBD5E1' : '#334155';
        ctx.font = '500 14.5px "Inter", system-ui, sans-serif';
        const detLines = wrapLines(ctx, detail, cardW - 44, cardH >= 115 ? 3 : 2);
        detLines.forEach((line, li) => {
          ctx.fillText(line, badgeX, cardY + 54 + li * 20);
        });
      }
    });
  };

  drawSide(leftBranches, 'left', 0);
  drawSide(rightBranches, 'right', leftBranches.length);

  // 4. Central Chapter Hub Node (drawn last so it sits crisply above lines)
  const hubX = centerX - centerW / 2;
  const hubY = centerY - centerH / 2;
  ctx.save();
  ctx.shadowColor = isDark ? 'rgba(124, 58, 237, 0.55)' : 'rgba(109, 40, 217, 0.28)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 8;
  const grad = ctx.createLinearGradient(hubX, hubY, hubX + centerW, hubY + centerH);
  grad.addColorStop(0, '#7C3AED');
  grad.addColorStop(0.55, '#9333EA');
  grad.addColorStop(1, '#DB2777');
  drawRoundedRect(ctx, hubX, hubY, centerW, centerH, 26);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  drawRoundedRect(ctx, hubX, hubY, centerW, centerH, 26);
  ctx.strokeStyle = isDark ? '#DDD6FE' : '#FFFFFF';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Center Hub Label
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '700 13px "Inter", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(`${note.grade.toUpperCase()} • ${note.subject.toUpperCase()}`, centerX, hubY + 22);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 24px "Inter", system-ui, sans-serif';
  const centerTitleLines = wrapLines(ctx, note.title, centerW - 36, 3);
  const startTitleY = hubY + (centerTitleLines.length === 1 ? 64 : centerTitleLines.length === 2 ? 52 : 44);
  centerTitleLines.forEach((line, li) => {
    ctx.fillText(line, centerX, startTitleY + li * 29);
  });

  // 5. Key Formulas Footer Box (if chapter has formulas)
  if (hasFormulas) {
    const boxX = 44;
    const boxY = 748;
    const boxW = W - 88;
    const boxH = 114;

    drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 16);
    ctx.fillStyle = isDark ? '#1A162B' : '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = isDark ? '#4C1D95' : '#DDD6FE';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = isDark ? '#C4B5FD' : '#6D28D9';
    ctx.font = '800 14px "Inter", system-ui, sans-serif';
    ctx.fillText(`KEY CHAPTER FORMULAS & LAWS (${note.formulas.length} TOTAL IN SHEET)`, boxX + 20, boxY + 14);

    const shown = note.formulas.slice(0, 4);
    const pillGap = 14;
    const pillW = (boxW - 40 - pillGap * (shown.length - 1)) / shown.length;

    shown.forEach((f, idx) => {
      const px = boxX + 20 + idx * (pillW + pillGap);
      const py = boxY + 40;
      const ph = 58;
      drawRoundedRect(ctx, px, py, pillW, ph, 10);
      ctx.fillStyle = isDark ? '#251F3D' : '#F5F3FF';
      ctx.fill();

      ctx.fillStyle = isDark ? '#A78BFA' : '#7C3AED';
      ctx.font = '700 12.5px "Inter", system-ui, sans-serif';
      const nameLine = wrapLines(ctx, f.name, pillW - 20, 1)[0] || f.name;
      ctx.fillText(nameLine, px + 10, py + 9);

      ctx.fillStyle = isDark ? '#F8FAFC' : '#0F172A';
      ctx.font = '700 14px "JetBrains Mono", ui-monospace, monospace';
      const eqLine = wrapLines(ctx, f.equation, pillW - 20, 1)[0] || f.equation;
      ctx.fillText(eqLine, px + 10, py + 31);
    });
  }

  return canvas.toDataURL('image/png');
}
