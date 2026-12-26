import { BELT_LEVELS, ExamCandidate, findBeltIndex } from '../types';
import { CANONICAL_LOGO_URL, CANONICAL_PRIMARY_PHONE } from '../seoData';

export function getBeltColorHex(beltName?: string | null): string {
  const idx = findBeltIndex(beltName);
  return BELT_LEVELS[idx]?.bgClass || '#D4AF37';
}

function loadImageWithTimeout(src: string, timeoutMs = 1800): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    let settled = false;

    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, timeoutMs);

    img.onload = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(img);
      }
    };

    img.onerror = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(null);
      }
    };

    img.src = src;
  });
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const next = `${current} ${words[i]}`;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length >= maxLines - 1) {
        const remaining = [current, ...words.slice(i + 1)].join(' ');
        let clipped = remaining;
        while (ctx.measureText(clipped).width > maxWidth && clipped.length > 3) {
          clipped = `${clipped.slice(0, -4)}...`;
        }
        lines.push(clipped);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function renderBeltStatusPosterBlob(candidate: ExamCandidate): Promise<Blob> {
  const width = 1080;
  const height = 1920;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  // 1. Deep Obsidian Base + Subtle Warm Gold Vignette
  ctx.fillStyle = '#050508';
  ctx.fillRect(0, 0, width, height);

  const glow = ctx.createRadialGradient(width / 2, 540, 80, width / 2, 700, 950);
  glow.addColorStop(0, 'rgba(212, 175, 55, 0.14)');
  glow.addColorStop(0.55, 'rgba(155, 27, 32, 0.06)');
  glow.addColorStop(1, 'rgba(5, 5, 8, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // 2. Luxury Double Filigree Frame
  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 4;
  ctx.strokeRect(48, 48, width - 96, height - 96);

  ctx.strokeStyle = 'rgba(212, 175, 55, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(68, 68, width - 136, height - 136);

  // Gold Corner L-Ornaments
  const cornerLen = 46;
  ctx.strokeStyle = '#F2D06B';
  ctx.lineWidth = 6;
  const corners = [
    [48, 48, 1, 1],
    [width - 48, 48, -1, 1],
    [48, height - 48, 1, -1],
    [width - 48, height - 48, -1, -1]
  ];
  corners.forEach(([cx, cy, dx, dy]) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy + dy * cornerLen);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + dx * cornerLen, cy);
    ctx.stroke();
  });

  // 3. Dojo Crest Medallion (Logo with clean vector fallback)
  const logoImg = await loadImageWithTimeout(CANONICAL_LOGO_URL);
  const crestX = width / 2;
  const crestY = 230;
  const crestR = 92;

  ctx.save();
  ctx.beginPath();
  ctx.arc(crestX, crestY, crestR + 8, 0, Math.PI * 2);
  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(crestX, crestY, crestR, 0, Math.PI * 2);
  ctx.clip();

  if (logoImg) {
    ctx.drawImage(logoImg, crestX - crestR, crestY - crestR, crestR * 2, crestR * 2);
  } else {
    ctx.fillStyle = '#14110B';
    ctx.fillRect(crestX - crestR, crestY - crestR, crestR * 2, crestR * 2);
    ctx.fillStyle = '#D4AF37';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 48px Georgia, serif';
    ctx.fillText('LKCP', crestX, crestY);
  }
  ctx.restore();

  // 4. Academy Header
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = '#F2D06B';
  ctx.font = 'bold 40px Georgia, serif';
  ctx.fillText('LIONS KARATE CLUB PUNE', width / 2, 392);

  ctx.fillStyle = '#A1A1AA';
  ctx.font = '600 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('SHOTOKAN KARATE-DO & SELF-DEFENSE ACADEMY', width / 2, 434);

  // Subtle Hairline Gold Divider
  const divGrad = ctx.createLinearGradient(220, 480, width - 220, 480);
  divGrad.addColorStop(0, 'rgba(212, 175, 55, 0)');
  divGrad.addColorStop(0.5, 'rgba(212, 175, 55, 0.85)');
  divGrad.addColorStop(1, 'rgba(212, 175, 55, 0)');
  ctx.strokeStyle = divGrad;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(220, 480);
  ctx.lineTo(width - 220, 480);
  ctx.stroke();

  // 5. Milestone Banner & Student Name
  ctx.fillStyle = '#D4AF37';
  ctx.font = '700 26px system-ui, -apple-system, sans-serif';
  ctx.fillText('OFFICIAL BELT PROMOTION', width / 2, 560);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 74px Georgia, serif';
  const nameLines = wrapTextLines(ctx, candidate.studentName.toUpperCase(), width - 200, 2);
  let yCursor = 665;
  nameLines.forEach((line) => {
    ctx.fillText(line, width / 2, yCursor);
    yCursor += 86;
  });

  if (candidate.schoolName) {
    ctx.fillStyle = '#D4D4D8';
    ctx.font = '500 28px system-ui, -apple-system, sans-serif';
    const schoolLines = wrapTextLines(ctx, candidate.schoolName, width - 220, 1);
    ctx.fillText(schoolLines[0] || candidate.schoolName, width / 2, yCursor + 6);
    yCursor += 50;
  }

  // 6. Central Luxury Belt Promotion Card
  const cardX = 120;
  const cardY = Math.max(820, yCursor + 36);
  const cardW = width - 240;
  const cardH = 440;

  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 28);
  ctx.fillStyle = '#0E1015';
  ctx.fill();
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.55)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Target Belt Color Sash Ribbon
  const beltHex = getBeltColorHex(candidate.targetBelt);
  const sashW = 280;
  const sashH = 26;
  drawRoundedRect(ctx, width / 2 - sashW / 2, cardY + 54, sashW, sashH, 13);
  ctx.fillStyle = beltHex;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#A1A1AA';
  ctx.font = '700 24px system-ui, -apple-system, sans-serif';
  ctx.fillText('PROMOTED TO', width / 2, cardY + 136);

  ctx.fillStyle = '#F2D06B';
  ctx.font = 'bold 64px Georgia, serif';
  const beltLines = wrapTextLines(ctx, candidate.targetBelt.toUpperCase(), cardW - 80, 1);
  ctx.fillText(beltLines[0] || candidate.targetBelt.toUpperCase(), width / 2, cardY + 218);

  ctx.fillStyle = '#D4D4D8';
  ctx.font = '500 28px system-ui, -apple-system, sans-serif';
  ctx.fillText(`Graduated from ${candidate.currentBelt}`, width / 2, cardY + 278);

  // Subtle Inner Divider inside Card
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cardX + 60, cardY + 324);
  ctx.lineTo(cardX + cardW - 60, cardY + 324);
  ctx.stroke();

  // Grade & Verification Row
  ctx.fillStyle = '#F4F4F5';
  ctx.font = '700 28px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(
    `GRADE ${candidate.grade || 'PASS'}  ·  ID ${candidate.examId}  ·  ${candidate.examDate || 'VERIFIED'}`,
    width / 2,
    cardY + 382
  );

  // 7. Sensei Quote & Examiner Sign-Off
  let quoteY = cardY + cardH + 86;
  if (candidate.remarks) {
    ctx.fillStyle = '#E4E4E7';
    ctx.font = 'italic 30px Georgia, serif';
    const remarkLines = wrapTextLines(ctx, `"${candidate.remarks}"`, width - 220, 2);
    remarkLines.forEach((line) => {
      ctx.fillText(line, width / 2, quoteY);
      quoteY += 42;
    });
    quoteY += 28;
  }

  ctx.fillStyle = '#F2D06B';
  ctx.font = 'bold 30px system-ui, -apple-system, sans-serif';
  ctx.fillText(candidate.examinerName || 'Sensei Maruti Jadhav', width / 2, Math.max(quoteY, 1525));

  ctx.fillStyle = '#A1A1AA';
  ctx.font = '500 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('Chief Examiner · 2nd Dan Black Belt · LKCP Pune', width / 2, Math.max(quoteY, 1525) + 38);

  // 8. Clean Referral Footer
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(140, 1690);
  ctx.lineTo(width - 140, 1690);
  ctx.stroke();

  ctx.fillStyle = '#E4E4E7';
  ctx.font = '600 24px system-ui, -apple-system, sans-serif';
  ctx.fillText(candidate.branch || 'Narhe · Manaji Nagar · Bhumkar Bridge · Jambulwadi', width / 2, 1748);

  ctx.fillStyle = '#D4AF37';
  ctx.font = '600 24px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`lionskarateclubpune.in  ·  ${CANONICAL_PRIMARY_PHONE}`, width / 2, 1796);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Could not generate poster PNG blob'));
        }
      },
      'image/png',
      1.0
    );
  });
}
