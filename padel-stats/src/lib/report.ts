import type { SetResult, Team } from './engine';
import type { Tone } from './catalog';
import { TEAM_COLOR } from './slots';
import { theme } from '../theme';

/** A 1080×1350 (4:5) picture of a match, made to post in a WhatsApp group. */
export const REPORT_W = 1080;
export const REPORT_H = 1350;

export interface ReportPlayer {
  name: string;
  team: Team;
  side: 'left' | 'right';
  winners: number;
  errors: number;
  pm: number;
  mvp: boolean;
}

export interface ReportStat {
  label: string;
  A: string;
  B: string;
  /** The side to show in bold, if one is better. */
  better: Team | null;
}

export interface ReportData {
  names: Record<Team, string>;
  tags: { text: string; tone: Tone }[];
  dateLine: string;
  /** Finished sets, then the set in progress (if any) as a plain games score. */
  sets: SetResult[];
  current: Record<Team, number> | null;
  winner: Team | null;
  finished: boolean;
  players: ReportPlayer[];
  stats: ReportStat[];
  /** Running team plus-minus after each point, with the set it belongs to. */
  evo: { n: number; A: number; B: number; set: number }[];
  footer: string;
}

// Colours come from src/theme.ts.
const BRAND = theme.primary;
const LIGHT = theme.primaryTint;
const PANEL = theme.panel;
const GREY = theme.muted;
const LINE = theme.line;
const WIN = theme.winnerInk;
const ERR = theme.errorInk;
const POS = theme.winnerInk;
const NEG = theme.errorInk;
const INK = theme.ink;
const WHITE = theme.card;
const FONT = 'Arial, Helvetica, sans-serif';

const font = (size: number, bold = false, italic = false) => `${italic ? 'italic ' : ''}${bold ? 'bold ' : ''}${size}px ${FONT}`;
const fmtPm = (n: number) => (n > 0 ? `+${n}` : `${n}`);

/** Largest font size (down to min) at which the text fits the width. */
function fit(ctx: CanvasRenderingContext2D, text: string, maxW: number, size: number, bold: boolean, min = 18): number {
  let s = size;
  ctx.font = font(s, bold);
  while (s > min && ctx.measureText(text).width > maxW) {
    s -= 2;
    ctx.font = font(s, bold);
  }
  return s;
}

/** Cuts the text with an ellipsis so it fits the width at the current font. */
function clip(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxW) t = t.slice(0, -1);
  return `${t}…`;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function sectionBar(ctx: CanvasRenderingContext2D, y: number, text: string) {
  ctx.fillStyle = BRAND;
  roundRect(ctx, 40, y, REPORT_W - 80, 46, 8);
  ctx.fill();
  ctx.fillStyle = WHITE;
  ctx.font = font(24, true);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 60, y + 24);
}

/** Draws the report onto a 1080×1350 canvas context. */
export function drawReport(ctx: CanvasRenderingContext2D, d: ReportData): void {
  const W = REPORT_W;
  ctx.save();
  ctx.fillStyle = WHITE;
  ctx.fillRect(0, 0, W, REPORT_H);

  // ---- Header band ----
  ctx.fillStyle = BRAND;
  ctx.fillRect(0, 0, W, 190);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = LIGHT;
  ctx.font = font(24, true);
  ctx.fillText('MATCH REPORT', 40, 58);
  ctx.textAlign = 'right';
  ctx.font = font(24);
  ctx.fillText(clip(ctx, d.dateLine, 640), W - 40, 58);
  ctx.textAlign = 'left';
  const title = `${d.names.A}  vs  ${d.names.B}`;
  const ts = fit(ctx, title, W - 80, 54, true, 28);
  ctx.fillStyle = WHITE;
  ctx.font = font(ts, true);
  ctx.fillText(clip(ctx, title, W - 80), 40, 140);

  // ---- Tags ----
  let x = 40;
  const ty = 214;
  ctx.font = font(22, true);
  ctx.textBaseline = 'middle';
  for (const t of d.tags) {
    const w = ctx.measureText(t.text).width + 32;
    ctx.fillStyle = t.tone.bg;
    roundRect(ctx, x, ty, w, 40, 20);
    ctx.fill();
    ctx.fillStyle = t.tone.fg;
    ctx.fillText(t.text, x + 16, ty + 21);
    x += w + 10;
  }

  // ---- Score ----
  const sy = 278;
  const cols = d.sets.length + (d.current ? 1 : 0);
  const colW = 104;
  const scoreRight = W - 40;
  const firstCol = scoreRight - cols * colW;
  (['A', 'B'] as Team[]).forEach((t, i) => {
    const y = sy + i * 84;
    ctx.fillStyle = i === 0 ? PANEL : WHITE;
    roundRect(ctx, 40, y, W - 80, 76, 10);
    ctx.fill();
    ctx.fillStyle = TEAM_COLOR[t];
    roundRect(ctx, 40, y, 12, 76, 6);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const won = d.finished && d.winner === t;
    const badgeW = won ? 96 : 0;
    const nameW = firstCol - 76 - badgeW - 20;
    const ns = fit(ctx, d.names[t], nameW, 36, true, 22);
    ctx.font = font(ns, true);
    ctx.fillStyle = INK;
    const shown = clip(ctx, d.names[t], nameW);
    ctx.fillText(shown, 72, y + 39);
    if (won) {
      const bx = 72 + ctx.measureText(shown).width + 16;
      ctx.fillStyle = theme.winnerBg;
      roundRect(ctx, bx, y + 21, 84, 36, 18);
      ctx.fill();
      ctx.fillStyle = WIN;
      ctx.font = font(20, true);
      ctx.textAlign = 'center';
      ctx.fillText('WON', bx + 42, y + 40);
    }
    ctx.textAlign = 'center';
    d.sets.forEach((s, j) => {
      const cx = firstCol + j * colW + colW / 2;
      const mine = s.super ? (t === 'A' ? s.tbA : s.tbB) : s[t];
      ctx.fillStyle = s.winner === t ? BRAND : GREY;
      ctx.font = font(44, s.winner === t);
      ctx.fillText(String(mine ?? 0), cx, y + 40);
      if (!s.super && s.tbA != null && s.tbB != null && s.winner !== t) {
        ctx.font = font(20);
        ctx.fillText(String(t === 'A' ? s.tbA : s.tbB), cx + 30, y + 22);
      }
    });
    if (d.current) {
      const cx = firstCol + d.sets.length * colW + colW / 2;
      ctx.fillStyle = GREY;
      ctx.font = font(44, false, true);
      ctx.fillText(String(d.current[t]), cx, y + 40);
    }
  });
  ctx.textAlign = 'center';
  ctx.font = font(18, true);
  ctx.fillStyle = GREY;
  d.sets.forEach((s, j) => ctx.fillText(s.super ? (j ? 'SUPER TB' : 'TIEBREAK') : s.pts ? 'POINTS' : `SET ${j + 1}`, firstCol + j * colW + colW / 2, sy - 12));
  if (d.current) ctx.fillText('NOW', firstCol + d.sets.length * colW + colW / 2, sy - 12);

  // ---- Players ----
  const py = 462;
  sectionBar(ctx, py, 'Players: winners, unforced errors and plus-minus');
  const cardW = (W - 80 - 20) / 2;
  const cardH = 112;
  const order: [Team, 'left' | 'right'][] = [
    ['A', 'left'],
    ['A', 'right'],
    ['B', 'left'],
    ['B', 'right'],
  ];
  order.forEach(([t, side], i) => {
    const p = d.players.find((q) => q.team === t && q.side === side);
    if (!p) return;
    const cx = 40 + (i % 2) * (cardW + 20);
    const cy = py + 58 + Math.floor(i / 2) * (cardH + 12);
    ctx.fillStyle = PANEL;
    roundRect(ctx, cx, cy, cardW, cardH, 12);
    ctx.fill();
    ctx.fillStyle = TEAM_COLOR[t];
    roundRect(ctx, cx, cy, 10, cardH, 5);
    ctx.fill();
    if (p.mvp) {
      ctx.strokeStyle = TEAM_COLOR.B;
      ctx.lineWidth = 4;
      roundRect(ctx, cx + 2, cy + 2, cardW - 4, cardH - 4, 11);
      ctx.stroke();
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const pmW = 120;
    const nameW = cardW - 34 - pmW - (p.mvp ? 96 : 0);
    ctx.font = font(fit(ctx, p.name, nameW, 30, true, 20), true);
    ctx.fillStyle = INK;
    const nm = clip(ctx, p.name, nameW);
    ctx.fillText(nm, cx + 28, cy + 42);
    if (p.mvp) {
      const bx = cx + 28 + ctx.measureText(nm).width + 12;
      ctx.fillStyle = theme.warnBg;
      roundRect(ctx, bx, cy + 16, 84, 34, 17);
      ctx.fill();
      ctx.fillStyle = theme.warnInk;
      ctx.font = font(19, true);
      ctx.textAlign = 'center';
      ctx.fillText('★ MVP', bx + 42, cy + 40);
      ctx.textAlign = 'left';
    }
    ctx.font = font(20);
    ctx.fillStyle = GREY;
    ctx.fillText(`${d.names[t]} · ${side === 'left' ? 'Left' : 'Right'}`, cx + 28, cy + 71);
    ctx.font = font(22, true);
    ctx.fillStyle = WIN;
    const wText = `${p.winners} W`;
    ctx.fillText(wText, cx + 28, cy + 99);
    ctx.fillStyle = ERR;
    ctx.fillText(`${p.errors} UE`, cx + 28 + ctx.measureText(wText).width + 20, cy + 99);
    ctx.textAlign = 'right';
    ctx.font = font(52, true);
    ctx.fillStyle = p.pm > 0 ? POS : p.pm < 0 ? NEG : GREY;
    ctx.fillText(fmtPm(p.pm), cx + cardW - 22, cy + 76);
  });

  // ---- Key stats ----
  const ky = 782;
  sectionBar(ctx, ky, 'Key stats');
  ctx.textBaseline = 'middle';
  ctx.font = font(22, true);
  ctx.textAlign = 'left';
  ctx.fillStyle = TEAM_COLOR.A;
  ctx.fillText(clip(ctx, d.names.A, 380), 60, ky + 68);
  ctx.textAlign = 'right';
  ctx.fillStyle = TEAM_COLOR.B;
  ctx.fillText(clip(ctx, d.names.B, 380), W - 60, ky + 68);
  const rowH = 40;
  d.stats.slice(0, 6).forEach((s, i) => {
    const y = ky + 88 + i * rowH;
    if (i % 2 === 0) {
      ctx.fillStyle = PANEL;
      ctx.fillRect(40, y, W - 80, rowH);
    }
    const mid = y + rowH / 2 + 1;
    ctx.textAlign = 'center';
    ctx.font = font(21);
    ctx.fillStyle = GREY;
    ctx.fillText(s.label, W / 2, mid);
    ctx.textAlign = 'left';
    ctx.font = font(24, s.better === 'A');
    ctx.fillStyle = INK;
    ctx.fillText(s.A, 60, mid);
    ctx.textAlign = 'right';
    ctx.font = font(24, s.better === 'B');
    ctx.fillText(s.B, W - 60, mid);
  });

  // ---- Evolution line ----
  const ey = 1150;
  const eh = 118;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = font(22, true);
  ctx.fillStyle = BRAND;
  ctx.fillText('Team plus-minus, point by point', 40, ey - 6);
  const evo = d.evo;
  if (evo.length > 1) {
    const left = 90;
    const right = W - 150;
    const top = ey + 14;
    const bottom = top + eh;
    let lo = 0;
    let hi = 0;
    for (const e of evo) {
      lo = Math.min(lo, e.A, e.B);
      hi = Math.max(hi, e.A, e.B);
    }
    if (hi === lo) hi = lo + 1;
    const pad = Math.max(1, Math.round((hi - lo) * 0.08));
    lo -= pad;
    hi += pad;
    const n0 = evo[0].n;
    const n1 = evo[evo.length - 1].n;
    const X = (n: number) => left + ((n - n0) / Math.max(1, n1 - n0)) * (right - left);
    const Y = (v: number) => bottom - ((v - lo) / (hi - lo)) * (bottom - top);
    // Set boundaries
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 6]);
    for (let i = 1; i < evo.length; i++) {
      if (evo[i].set !== evo[i - 1].set) {
        const bx = X(evo[i - 1].n);
        ctx.beginPath();
        ctx.moveTo(bx, top);
        ctx.lineTo(bx, bottom);
        ctx.stroke();
        ctx.font = font(16);
        ctx.fillStyle = GREY;
        ctx.textAlign = 'left';
        ctx.fillText(`Set ${evo[i].set}`, bx + 6, top + 14);
      }
    }
    ctx.setLineDash([]);
    // Zero line and axis labels
    ctx.strokeStyle = GREY;
    ctx.beginPath();
    ctx.moveTo(left, Y(0));
    ctx.lineTo(right, Y(0));
    ctx.stroke();
    ctx.font = font(18);
    ctx.fillStyle = GREY;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('0', left - 10, Y(0));
    const hiTick = Math.floor(hi);
    const loTick = Math.ceil(lo);
    if (hiTick > 0 && Y(hiTick) < Y(0) - 22) ctx.fillText(fmtPm(hiTick), left - 10, Y(hiTick));
    if (loTick < 0 && Y(loTick) > Y(0) + 22) ctx.fillText(fmtPm(loTick), left - 10, Y(loTick));
    // Lines
    const ends: { t: Team; y: number; v: number }[] = [];
    for (const t of ['A', 'B'] as Team[]) {
      ctx.strokeStyle = TEAM_COLOR[t];
      ctx.lineWidth = 4;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      evo.forEach((e, i) => (i ? ctx.lineTo(X(e.n), Y(e[t])) : ctx.moveTo(X(e.n), Y(e[t]))));
      ctx.stroke();
      const last = evo[evo.length - 1];
      ends.push({ t, y: Y(last[t]), v: last[t] });
    }
    // Direct end labels, pushed apart so they never overlap.
    ends.sort((a, b) => a.y - b.y);
    if (ends[1].y - ends[0].y < 26) {
      const m = (ends[0].y + ends[1].y) / 2;
      ends[0].y = m - 13;
      ends[1].y = m + 13;
    }
    ctx.textAlign = 'left';
    ctx.font = font(20, true);
    for (const e of ends) {
      ctx.fillStyle = TEAM_COLOR[e.t];
      ctx.fillRect(right + 10, e.y - 6, 12, 12);
      ctx.fillStyle = INK;
      ctx.fillText(`${e.t} ${fmtPm(e.v)}`, right + 28, e.y + 1);
    }
  } else {
    ctx.font = font(20, false, true);
    ctx.fillStyle = GREY;
    ctx.fillText('Not enough points yet.', 40, ey + 60);
  }

  // ---- Footer ----
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.font = font(19, false, true);
  ctx.fillStyle = GREY;
  ctx.fillText(clip(ctx, d.footer, W - 80), 40, REPORT_H - 26);
  ctx.restore();
}

/** Renders the report to a PNG blob. */
export function reportBlob(d: ReportData): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = REPORT_W;
  canvas.height = REPORT_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.reject(new Error('This browser cannot draw images.'));
  drawReport(ctx, d);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not make the image.'))), 'image/png'));
}

/** True when the share sheet (WhatsApp and others) can take an image file on this device. */
export function canShareFile(file: File): boolean {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  return typeof nav.share === 'function' && typeof nav.canShare === 'function' && nav.canShare({ files: [file] });
}

/** Saves the image with a normal download (desktop browsers, or when sharing is not offered). */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
