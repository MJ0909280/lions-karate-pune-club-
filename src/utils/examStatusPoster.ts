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

/**
 * Generates an Official LKCP Exam Admit Card (1200x740 landscape PNG)
 * for instant 1-tap parent download after registration.
 */
export async function renderExamAdmitCardBlob(candidate: ExamCandidate): Promise<Blob> {
  const width = 1200;
  const height = 740;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  // Background matte charcoal + subtle crimson-gold radial glow
  ctx.fillStyle = '#09090C';
  ctx.fillRect(0, 0, width, height);

  const glow = ctx.createRadialGradient(width - 200, 120, 40, width - 200, 160, 620);
  glow.addColorStop(0, 'rgba(155, 27, 32, 0.22)');
  glow.addColorStop(0.55, 'rgba(212, 175, 55, 0.08)');
  glow.addColorStop(1, 'rgba(9, 9, 12, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Outer crimson & inner gold border frame
  drawRoundedRect(ctx, 24, 24, width - 48, height - 48, 24);
  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 3;
  ctx.stroke();

  drawRoundedRect(ctx, 36, 36, width - 72, height - 72, 18);
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Top crimson ribbon band
  drawRoundedRect(ctx, 48, 48, width - 96, 122, 14);
  ctx.fillStyle = '#150B0D';
  ctx.fill();
  ctx.strokeStyle = 'rgba(155, 27, 32, 0.65)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Club logo crest on left
  const logoImg = await loadImageWithTimeout(CANONICAL_LOGO_URL);
  const logoX = 114;
  const logoY = 109;
  const logoR = 40;
  ctx.save();
  ctx.beginPath();
  ctx.arc(logoX, logoY, logoR + 3, 0, Math.PI * 2);
  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(logoX, logoY, logoR, 0, Math.PI * 2);
  ctx.clip();
  if (logoImg) {
    ctx.drawImage(logoImg, logoX - logoR, logoY - logoR, logoR * 2, logoR * 2);
  } else {
    ctx.fillStyle = '#14110B';
    ctx.fillRect(logoX - logoR, logoY - logoR, logoR * 2, logoR * 2);
    ctx.fillStyle = '#D4AF37';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 24px Georgia, serif';
    ctx.fillText('LKCP', logoX, logoY);
  }
  ctx.restore();

  // Header Titles
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#F2D06B';
  ctx.font = 'bold 30px Georgia, serif';
  ctx.fillText('LIONS KARATE CLUB PUNE', 176, 102);

  ctx.fillStyle = '#D4D4D8';
  ctx.font = '600 17px system-ui, -apple-system, sans-serif';
  ctx.fillText('OFFICIAL BELT EXAM ADMIT CARD  ·  अधिकृत बेल्ट परीक्षा प्रवेशपत्र', 176, 134);

  // Exam ID badge block on top right
  drawRoundedRect(ctx, width - 356, 66, 286, 86, 12);
  ctx.fillStyle = '#09090C';
  ctx.fill();
  ctx.strokeStyle = '#F2D06B';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#A1A1AA';
  ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('EXAM ID / परीक्षा आयडी', width - 213, 90);

  ctx.fillStyle = '#F2D06B';
  ctx.font = 'bold 32px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(candidate.examId, width - 213, 126);

  ctx.fillStyle = '#D4D4D8';
  ctx.font = '600 13px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`BADGE #${String(candidate.badgeNumber).padStart(3, '0')}`, width - 213, 145);

  // Student main bio block
  ctx.textAlign = 'left';
  ctx.fillStyle = '#A1A1AA';
  ctx.font = '700 15px system-ui, -apple-system, sans-serif';
  ctx.fillText('CANDIDATE NAME / विद्यार्थ्याचे नाव', 64, 224);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 46px Georgia, serif';
  const studentLines = wrapTextLines(ctx, candidate.studentName.toUpperCase(), 660, 1);
  ctx.fillText(studentLines[0] || candidate.studentName.toUpperCase(), 64, 278);

  if (candidate.studentId) {
    ctx.fillStyle = '#F2D06B';
    ctx.font = '700 18px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(`CLUB ROLL ID: ${candidate.studentId}`, 64, 314);
  }

  // Target Belt Color Box on right
  const beltHex = getBeltColorHex(candidate.targetBelt);
  drawRoundedRect(ctx, 760, 204, 376, 150, 16);
  ctx.fillStyle = '#111319';
  ctx.fill();
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();

  drawRoundedRect(ctx, 790, 228, 316, 18, 9);
  ctx.fillStyle = beltHex;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#A1A1AA';
  ctx.font = '700 14px system-ui, -apple-system, sans-serif';
  ctx.fillText('TARGET BELT / लक्ष्य बेल्ट', 948, 276);

  ctx.fillStyle = '#F2D06B';
  ctx.font = 'bold 30px Georgia, serif';
  const targetLines = wrapTextLines(ctx, candidate.targetBelt.toUpperCase(), 330, 1);
  ctx.fillText(targetLines[0] || candidate.targetBelt.toUpperCase(), 948, 314);

  ctx.fillStyle = '#D4D4D8';
  ctx.font = '500 16px system-ui, -apple-system, sans-serif';
  ctx.fillText(`From: ${candidate.currentBelt}`, 948, 340);

  // Details Grid (4 Boxes)
  const fields = [
    {
      label: 'EXAM EVENT & DATE',
      val: `${candidate.examTitle || 'Belt Grading Exam'} · ${candidate.examDate || 'Scheduled'}`
    },
    {
      label: 'BRANCH & VENUE',
      val: candidate.venueDetails ? `${candidate.branch} · ${candidate.venueDetails}` : candidate.branch
    },
    {
      label: 'PARENT / GUARDIAN',
      val: candidate.parentName || 'Registered Parent'
    },
    {
      label: 'FEE & CHECK-IN STATUS',
      val: `${candidate.feesStatus || 'Pay at Dojo'} · Show ID ${candidate.examId} at Gate`
    }
  ];

  fields.forEach((f, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const bx = 64 + col * 548;
    const by = 390 + row * 116;
    const bw = 524;
    const bh = 98;

    drawRoundedRect(ctx, bx, by, bw, bh, 12);
    ctx.fillStyle = '#111216';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#A1A1AA';
    ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(f.label, bx + 20, by + 32);

    ctx.fillStyle = '#F4F4F5';
    ctx.font = '600 19px system-ui, -apple-system, sans-serif';
    const vLines = wrapTextLines(ctx, f.val, bw - 40, 2);
    vLines.forEach((line, lIdx) => {
      ctx.fillText(line, bx + 20, by + 62 + lIdx * 24);
    });
  });

  // Footer
  ctx.textAlign = 'center';
  ctx.fillStyle = '#A1A1AA';
  ctx.font = '600 15px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(
    `LIONS KARATE CLUB PUNE  ·  ${CANONICAL_PRIMARY_PHONE}  ·  lionskarateclubpune.in/#belt-exam`,
    width / 2,
    678
  );

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Could not generate admit card PNG blob'));
        }
      },
      'image/png',
      1.0
    );
  });
}

/**
 * Generates a privacy-safe 9:16 WhatsApp Status motivational poster upon exam registration
 * ("READY FOR [TARGET BELT] EXAM!") with ZERO parent mobile numbers exposed.
 */
export async function renderRegistrationStatusPosterBlob(candidate: ExamCandidate): Promise<Blob> {
  const width = 1080;
  const height = 1920;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  // Deep obsidian + Shotokan crimson glow background
  ctx.fillStyle = '#07070A';
  ctx.fillRect(0, 0, width, height);

  const glow = ctx.createRadialGradient(width / 2, 520, 80, width / 2, 680, 960);
  glow.addColorStop(0, 'rgba(155, 27, 32, 0.25)');
  glow.addColorStop(0.5, 'rgba(212, 175, 55, 0.10)');
  glow.addColorStop(1, 'rgba(7, 7, 10, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Double gold frame
  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 4;
  ctx.strokeRect(48, 48, width - 96, height - 96);

  ctx.strokeStyle = 'rgba(212, 175, 55, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(68, 68, width - 136, height - 136);

  // Crest Medallion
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

  // Academy Header
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#F2D06B';
  ctx.font = 'bold 40px Georgia, serif';
  ctx.fillText('LIONS KARATE CLUB PUNE', width / 2, 392);

  ctx.fillStyle = '#A1A1AA';
  ctx.font = '600 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('OFFICIAL BELT GRADING EXAMINATION', width / 2, 434);

  // Motivational Tagline
  ctx.fillStyle = '#EF4444';
  ctx.font = '800 30px system-ui, -apple-system, sans-serif';
  const beltTitle = candidate.targetBelt.toUpperCase();
  ctx.fillText(`READY FOR ${beltTitle} EXAM!`, width / 2, 548);

  // Student Name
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

  // Central Exam Target Card (No Phone Number for Privacy!)
  const cardX = 110;
  const cardY = Math.max(820, yCursor + 36);
  const cardW = width - 220;
  const cardH = 440;

  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 28);
  ctx.fillStyle = '#0E1015';
  ctx.fill();
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.55)';
  ctx.lineWidth = 3;
  ctx.stroke();

  const beltHex = getBeltColorHex(candidate.targetBelt);
  const sashW = 280;
  const sashH = 26;
  drawRoundedRect(ctx, width / 2 - sashW / 2, cardY + 52, sashW, sashH, 13);
  ctx.fillStyle = beltHex;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#A1A1AA';
  ctx.font = '700 24px system-ui, -apple-system, sans-serif';
  ctx.fillText('APPEARING FOR', width / 2, cardY + 134);

  ctx.fillStyle = '#F2D06B';
  ctx.font = 'bold 62px Georgia, serif';
  const beltLines = wrapTextLines(ctx, beltTitle, cardW - 80, 1);
  ctx.fillText(beltLines[0] || beltTitle, width / 2, cardY + 214);

  ctx.fillStyle = '#D4D4D8';
  ctx.font = '500 28px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${candidate.currentBelt}  →  ${candidate.targetBelt}`, width / 2, cardY + 276);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cardX + 60, cardY + 324);
  ctx.lineTo(cardX + cardW - 60, cardY + 324);
  ctx.stroke();

  ctx.fillStyle = '#F4F4F5';
  ctx.font = '700 26px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(
    `${candidate.examId}  ·  ${candidate.examDate || 'UPCOMING BELT TEST'}`,
    width / 2,
    cardY + 382
  );

  // Motivational CTA Box for Other Parents
  const ctaY = cardY + cardH + 74;
  drawRoundedRect(ctx, 130, ctaY, width - 260, 195, 22);
  ctx.fillStyle = 'rgba(155, 27, 32, 0.18)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(239, 68, 68, 0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText('CONFIDENCE · DISCIPLINE · SELF-DEFENSE', width / 2, ctaY + 66);

  ctx.fillStyle = '#E4E4E7';
  ctx.font = '500 26px system-ui, -apple-system, sans-serif';
  ctx.fillText('Belt Exam & Karate Admissions Open at LKCP Pune!', width / 2, ctaY + 116);

  ctx.fillStyle = '#F2D06B';
  ctx.font = '700 24px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('Register Online: lionskarateclubpune.in/#belt-exam', width / 2, ctaY + 162);

  // Footer
  ctx.fillStyle = '#E4E4E7';
  ctx.font = '600 24px system-ui, -apple-system, sans-serif';
  ctx.fillText(candidate.branch || 'Narhe · Manaji Nagar · Bhumkar Bridge · Jambulwadi', width / 2, 1748);

  ctx.fillStyle = '#D4AF37';
  ctx.font = '600 24px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`Sensei Maruti Jadhav  ·  ${CANONICAL_PRIMARY_PHONE}`, width / 2, 1796);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Could not generate registration status poster PNG blob'));
        }
      },
      'image/png',
      1.0
    );
  });
}
