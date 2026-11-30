import { PHYS } from '../match/constants';
import type { MatchPlayer, TeamKit } from '../match/types';
import { sx, sy, type Camera } from './camera';
import { shade } from './pitch';

export const SKINS = ['#f6d3b3', '#e8b48a', '#c98e63', '#a86b45', '#7a4a2c', '#553220'];
export const HAIRS = ['#1b1410', '#3d2616', '#7a4b23', '#c9a15a', '#e8e0d0', '#b2382a'];

export interface Look {
  kit: TeamKit;
  keeperKit: string;
  controlled: boolean;
  /** Couleur de l'anneau du joueur contrôlé. */
  ring: string;
  time: number;
}

/** Dessine un joueur stylisé en vue de trois quarts. */
export function drawPlayer(ctx: CanvasRenderingContext2D, cam: Camera, p: MatchPlayer, look: Look): void {
  // Les joueurs sont volontairement agrandis (lisibilité arcade, surtout sur téléphone).
  const u = cam.s * 1.3;
  const fx = sx(cam, p.pos.x);
  const fy = sy(cam, p.pos.y);
  const isGK = p.setup.role === 'GK';
  const jersey = isGK ? look.keeperKit : look.kit.primary;
  const second = isGK ? shade(look.keeperKit, -0.45) : look.kit.secondary;
  const skin = SKINS[p.setup.look.skin % SKINS.length]!;
  const hair = HAIRS[p.setup.look.hair % HAIRS.length]!;
  const cosF = Math.cos(p.facing);
  const sinF = Math.sin(p.facing);
  const flip = cosF < -0.05 ? -1 : 1;
  const back = sinF < -0.35;
  const speed = Math.hypot(p.vel.x, p.vel.y);
  const run = Math.min(1, speed / 6);
  const ph = p.runPhase * 2.2;
  let lift = 0;
  let tilt = 0;
  if (p.action === 'tackle') tilt = 1.25;
  if (p.action === 'dive') {
    tilt = 1.35 * (p.actionDir.y > 0 ? 1 : -1) * flip;
    lift = 0.5;
  }
  if (p.action === 'celebrate') lift = Math.abs(Math.sin(look.time * 9)) * 0.55;

  // Ombre portée.
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(fx + u * 0.25, fy + u * 0.05, u * (tilt ? 1.2 : 0.62), u * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();

  if (look.controlled) {
    const pulse = 0.75 + Math.sin(look.time * 6) * 0.25;
    ctx.strokeStyle = look.ring;
    ctx.globalAlpha = pulse;
    ctx.lineWidth = Math.max(2, u * 0.13);
    ctx.beginPath();
    ctx.ellipse(fx, fy, u * 1.05, u * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  ctx.save();
  ctx.translate(fx, fy - lift * u);
  ctx.scale(flip, 1);
  if (tilt) ctx.rotate(tilt);
  const H = u * 2.35; // hauteur du joueur à l'écran
  const hipY = -H * 0.47;
  const shoulderY = -H * 0.8;
  const legLen = H * 0.47;
  const swing = Math.sin(ph) * 0.75 * run;
  const kick = p.action === 'kick' ? 1 : 0;

  // Jambes.
  const boot = isGK ? '#e5e7eb' : look.kit.primary;
  leg(ctx, u, hipY, legLen, -swing, false, second, skin, boot);
  leg(ctx, u, hipY, legLen, kick ? 1.1 : swing, true, second, skin, boot);

  // Short.
  ctx.fillStyle = second;
  roundRect(ctx, -u * 0.42, hipY - u * 0.22, u * 0.84, u * 0.46, u * 0.1);
  ctx.fill();

  // Bras arrière.
  const armSwing = p.action === 'celebrate' ? -2.6 : -swing * 0.9;
  arm(ctx, u, shoulderY, armSwing, shade(jersey, -0.25), shade(skin, -0.2), isGK);

  // Torse (maillot avec motif).
  ctx.save();
  roundRect(ctx, -u * 0.48, shoulderY - u * 0.05, u * 0.96, hipY - shoulderY + u * 0.05, u * 0.16);
  ctx.fillStyle = jersey;
  ctx.fill();
  ctx.clip();
  if (!isGK) pattern(ctx, u, look.kit, shoulderY, hipY);
  // Ombrage latéral pour le volume.
  ctx.fillStyle = torsoShade(ctx, u);
  ctx.fillRect(-u, shoulderY - u, u * 2, u * 3);
  ctx.restore();
  if (back && u > 11) {
    ctx.save();
    ctx.scale(flip, 1);
    ctx.fillStyle = isGK ? '#0b1230' : contrast(jersey);
    ctx.font = numberFont(u);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.setup.number), 0, (shoulderY + hipY) / 2);
    ctx.restore();
  }

  // Bras avant.
  arm(ctx, u, shoulderY, p.action === 'celebrate' ? -2.9 : swing * 0.9, jersey, skin, isGK);

  // Tête.
  const headY = shoulderY - u * 0.36;
  ctx.fillStyle = skin;
  ctx.fillRect(-u * 0.1, shoulderY - u * 0.15, u * 0.2, u * 0.15);
  ctx.beginPath();
  ctx.arc(0, headY, u * 0.33, 0, Math.PI * 2);
  ctx.fill();
  drawHair(ctx, u, headY, hair, p.setup.look.hairStyle, back);
  if (!back) {
    ctx.fillStyle = '#1b1410';
    ctx.fillRect(u * 0.1, headY - u * 0.04, u * 0.06, u * 0.08);
    if (sinF > 0.3) ctx.fillRect(-u * 0.12, headY - u * 0.04, u * 0.06, u * 0.08);
  }
  ctx.restore();

  if (p.action === 'stunned') {
    ctx.fillStyle = '#ffd400';
    for (let i = 0; i < 3; i++) {
      const a = look.time * 6 + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(fx + Math.cos(a) * u * 0.5, fy - H - u * 0.1 + Math.sin(a) * u * 0.15, u * 0.09, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (look.controlled) {
    // Flèche au-dessus de la tête + jauge de frappe.
    const top = fy - H - u * 0.55 - lift * u;
    ctx.fillStyle = look.ring;
    ctx.beginPath();
    ctx.moveTo(fx - u * 0.28, top - u * 0.3);
    ctx.lineTo(fx + u * 0.28, top - u * 0.3);
    ctx.lineTo(fx, top);
    ctx.closePath();
    ctx.fill();
    if (p.charging) {
      const c = Math.min(1, p.charge / PHYS.maxCharge);
      const w = u * 1.8;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      roundRect(ctx, fx - w / 2, top - u * 0.85, w, u * 0.28, u * 0.1);
      ctx.fill();
      ctx.fillStyle = c > 0.8 ? '#ff4b3e' : c > 0.55 ? '#ffd400' : '#19d3c5';
      roundRect(ctx, fx - w / 2 + 2, top - u * 0.85 + 2, (w - 4) * c, u * 0.28 - 4, u * 0.08);
      ctx.fill();
    }
  }
}

/**
 * Jambe (cuisse au short, mollet, chaussette, chaussure). Fonction de module et non fermeture
 * créée dans drawPlayer : rien n'est alloué par joueur et par image.
 */
function leg(ctx: CanvasRenderingContext2D, u: number, hipY: number, legLen: number, a: number, front: boolean, second: string, skin: string, boot: string): void {
  const footX = Math.sin(a) * legLen;
  const footY = hipY + Math.cos(a) * legLen;
  ctx.strokeStyle = front ? second : shade(second, -0.25);
  ctx.lineWidth = u * 0.36;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, hipY);
  ctx.lineTo(footX * 0.5, (hipY + footY) / 2);
  ctx.stroke();
  ctx.strokeStyle = front ? skin : shade(skin, -0.2);
  ctx.lineWidth = u * 0.22;
  ctx.beginPath();
  ctx.moveTo(footX * 0.5, (hipY + footY) / 2);
  ctx.lineTo(footX * 0.8, footY - legLen * 0.25);
  ctx.stroke();
  ctx.strokeStyle = boot;
  ctx.lineWidth = u * 0.24;
  ctx.beginPath();
  ctx.moveTo(footX * 0.8, footY - legLen * 0.25);
  ctx.lineTo(footX, footY);
  ctx.stroke();
  ctx.fillStyle = '#111';
  ctx.beginPath();
  ctx.ellipse(footX + u * 0.12, footY, u * 0.2, u * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Ombrage latéral du torse : le dégradé est tracé dans le repère du joueur, il ne dépend donc
 * que de la taille u (fixe tant que le zoom ne change pas) et se garde d'une image à l'autre.
 */
const torso = { ctx: null as CanvasRenderingContext2D | null, u: -1, grad: null as CanvasGradient | null };
function torsoShade(ctx: CanvasRenderingContext2D, u: number): CanvasGradient {
  if (torso.grad && torso.ctx === ctx && torso.u === u) return torso.grad;
  const g = ctx.createLinearGradient(-u * 0.42, 0, u * 0.42, 0);
  g.addColorStop(0, 'rgba(255,255,255,0.18)');
  g.addColorStop(1, 'rgba(0,0,0,0.25)');
  torso.ctx = ctx;
  torso.u = u;
  torso.grad = g;
  return g;
}

let numberFontU = -1;
let numberFontStr = '';
/** Police du numéro dans le dos (chaîne gardée tant que la taille ne change pas). */
function numberFont(u: number): string {
  if (u !== numberFontU) {
    numberFontU = u;
    numberFontStr = `800 ${u * 0.48}px "Barlow Condensed", sans-serif`;
  }
  return numberFontStr;
}

function arm(ctx: CanvasRenderingContext2D, u: number, shoulderY: number, a: number, sleeve: string, skin: string, gk: boolean): void {
  const len = u * 0.62;
  const ex = Math.sin(a) * len * 0.5;
  const ey = shoulderY + Math.cos(a) * len * 0.5;
  const hx = Math.sin(a) * len;
  const hy = shoulderY + Math.cos(a) * len;
  ctx.lineCap = 'round';
  ctx.strokeStyle = sleeve;
  ctx.lineWidth = u * 0.24;
  ctx.beginPath();
  ctx.moveTo(0, shoulderY + u * 0.06);
  ctx.lineTo(ex, ey);
  ctx.stroke();
  ctx.strokeStyle = skin;
  ctx.lineWidth = u * 0.18;
  ctx.beginPath();
  ctx.moveTo(ex, ey);
  ctx.lineTo(hx, hy);
  ctx.stroke();
  if (gk) {
    ctx.fillStyle = '#f5efe0';
    ctx.beginPath();
    ctx.arc(hx, hy, u * 0.15, 0, Math.PI * 2);
    ctx.fill();
  }
}

function pattern(ctx: CanvasRenderingContext2D, u: number, kit: TeamKit, top: number, bottom: number): void {
  ctx.fillStyle = kit.secondary;
  const h = bottom - top;
  switch (kit.pattern) {
    case 'rayures':
      for (let x = -u * 0.36; x < u * 0.45; x += u * 0.24) ctx.fillRect(x, top - u, u * 0.1, h + u * 2);
      break;
    case 'moitie':
      ctx.fillRect(0, top - u, u, h + u * 2);
      break;
    case 'bande':
      ctx.beginPath();
      ctx.moveTo(-u * 0.5, top + h * 0.1);
      ctx.lineTo(-u * 0.5, top + h * 0.45);
      ctx.lineTo(u * 0.5, top + h * 0.95);
      ctx.lineTo(u * 0.5, top + h * 0.6);
      ctx.closePath();
      ctx.fill();
      break;
    case 'epaules':
      ctx.fillRect(-u, top - u, u * 2, u * 1.22);
      break;
    case 'uni':
      ctx.fillRect(-u, top - u, u * 2, u * 1.06);
      break;
  }
}

function drawHair(ctx: CanvasRenderingContext2D, u: number, headY: number, color: string, style: number, back: boolean): void {
  ctx.fillStyle = color;
  switch (style % 5) {
    case 0: // court
      ctx.beginPath();
      ctx.arc(0, headY - u * 0.04, u * 0.31, Math.PI * 1.05, Math.PI * 1.95);
      ctx.fill();
      break;
    case 1: // afro
      ctx.beginPath();
      ctx.arc(0, headY - u * 0.12, u * 0.36, Math.PI * 0.9, Math.PI * 2.1);
      ctx.fill();
      break;
    case 2: // queue de cheval
      ctx.beginPath();
      ctx.arc(0, headY - u * 0.04, u * 0.31, Math.PI * 1.0, Math.PI * 2.0);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(-u * 0.32, headY + u * 0.05, u * 0.1, u * 0.24, 0.4, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 3: // crête
      ctx.fillRect(-u * 0.08, headY - u * 0.45, u * 0.2, u * 0.25);
      break;
    default: // tresses / long
      ctx.beginPath();
      ctx.arc(0, headY - u * 0.02, u * 0.33, Math.PI * 0.95, Math.PI * 2.05);
      ctx.fill();
      if (back) ctx.fillRect(-u * 0.3, headY, u * 0.6, u * 0.3);
  }
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** Couleur de texte lisible sur un fond donné. */
export function contrast(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const l = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return l > 150 ? '#0b1230' : '#f5efe0';
}
