import { HALF_L, HALF_W } from '../match/constants';
import { TILT, ZK, sx, sy, type Camera } from './camera';
import { rngValue } from '../core/rng';
import { mulberry, shade } from './pitch';
import type { StadiumTheme } from './theme';

const PX = 10;
const ROWS = 16;
const STAND_X = HALF_L + 26;

/** Tribune pré-rendue : rangées de supporters (têtes et écharpes colorées). */
export function buildCrowd(theme: StadiumTheme, home: string, away: string): HTMLCanvasElement {
  const W = STAND_X * 2 * PX;
  const H = ROWS * PX;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = theme.stand;
  g.fillRect(0, 0, W, H);
  const rnd = mulberry(11);
  for (let r = 0; r < ROWS; r++) {
    const y = H - (r + 0.5) * PX;
    // Gradins.
    g.fillStyle = shade(theme.stand, r % 2 ? 0.08 : -0.1);
    g.fillRect(0, y - PX * 0.5, W, PX * 0.35);
    for (let x = rnd() * 6; x < W; x += 5 + rnd() * 5) {
      if (rnd() > theme.crowdDensity) continue;
      const side = x < W / 2 ? home : away;
      const col = rnd() < 0.45 ? side : theme.crowdColors[Math.floor(rnd() * theme.crowdColors.length)]!;
      g.fillStyle = col;
      g.fillRect(x - 2.5, y - 4, 5, 6);
      g.fillStyle = rnd() < 0.5 ? '#3b2a20' : rnd() < 0.5 ? '#e8c4a0' : '#8d5a3b';
      g.beginPath();
      g.arc(x, y - 6, 2.2, 0, Math.PI * 2);
      g.fill();
    }
  }
  // Brume sur les rangées hautes.
  const fade = g.createLinearGradient(0, 0, 0, H);
  fade.addColorStop(0, 'rgba(0,0,0,0.45)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, W, H);
  return c;
}

/**
 * Rendu sans allocation par image : dégradé du ciel et halos des projecteurs gardés en cache,
 * positions des étoiles tirées une fois, flashs de la foule tirés avec un générateur réutilisé
 * (mêmes nombres que mulberry, donc la même image au pixel près).
 */
const sky = { ctx: null as CanvasRenderingContext2D | null, h: -1, top: '', bottom: '', grad: null as CanvasGradient | null };
let stars: Float64Array | null = null;
let rs = 0;
/** Tirage suivant du générateur partagé (mulberry32, comme `mulberry(graine)`). */
function flashRnd(): number {
  rs = (rs + 0x6d2b79f5) >>> 0;
  return rngValue(rs);
}

function skyGradient(ctx: CanvasRenderingContext2D, h: number, theme: StadiumTheme): CanvasGradient {
  if (sky.grad && sky.ctx === ctx && sky.h === h && sky.top === theme.sky[0] && sky.bottom === theme.sky[1]) return sky.grad;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, theme.sky[0]);
  g.addColorStop(1, theme.sky[1]);
  Object.assign(sky, { ctx, h, top: theme.sky[0], bottom: theme.sky[1], grad: g });
  return g;
}

export function drawSky(ctx: CanvasRenderingContext2D, cam: Camera, theme: StadiumTheme, t: number): void {
  ctx.fillStyle = skyGradient(ctx, cam.h, theme);
  ctx.fillRect(0, 0, cam.w, cam.h);
  if (theme.id === 'etoiles' || theme.lights > 0.8) {
    if (!stars) {
      const r = mulberry(3);
      stars = new Float64Array(180);
      for (let i = 0; i < stars.length; i++) stars[i] = r();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 90; i++) {
      const x = stars[i * 2]! * cam.w;
      const y = stars[i * 2 + 1]! * cam.h * 0.4;
      const tw = 0.5 + 0.5 * Math.sin(t * 2 + i);
      ctx.globalAlpha = 0.3 + tw * 0.6;
      ctx.fillRect(x, y, 1.5, 1.5);
    }
    ctx.globalAlpha = 1;
  }
}

/** Tribune du fond + panneaux publicitaires + pylônes d'éclairage. */
export function drawStand(ctx: CanvasRenderingContext2D, cam: Camera, theme: StadiumTheme, crowd: HTMLCanvasElement, excite: number, t: number): void {
  const baseY = -HALF_W - 2.2;
  const rowDepth = 1;
  const rowRise = 0.85;
  const perRow = (rowDepth * TILT + rowRise * ZK) * cam.s;
  const bob = excite > 0 ? Math.abs(Math.sin(t * 14)) * excite * cam.s * 0.25 : 0;
  ctx.save();
  ctx.transform(cam.s / PX, 0, 0, perRow / PX, sx(cam, -STAND_X), sy(cam, baseY) - ROWS * perRow - bob);
  ctx.drawImage(crowd, 0, 0);
  ctx.restore();
  // Toit de la tribune.
  const top = sy(cam, baseY) - ROWS * perRow;
  ctx.fillStyle = shade(theme.stand, -0.5);
  ctx.fillRect(0, top - cam.s * 2.2, cam.w, cam.s * 2.2);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(0, top - 2, cam.w, 2);
  if (theme.lights > 0) {
    // Rampe de projecteurs sous le toit.
    for (let x = -HALF_L - 10; x <= HALF_L + 10; x += 8) {
      const px = sx(cam, x);
      if (px < -50 || px > cam.w + 50) continue;
      const glow = ctx.createRadialGradient(px, top, 0, px, top, cam.s * 4);
      glow.addColorStop(0, glowColor(theme.lights));
      glow.addColorStop(1, 'rgba(255,250,225,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(px - cam.s * 4, top - cam.s * 4, cam.s * 8, cam.s * 8);
      ctx.fillStyle = '#fffbe8';
      ctx.fillRect(px - cam.s * 0.5, top - cam.s * 0.25, cam.s, cam.s * 0.3);
    }
  }
  // Flashs d'appareils photo dans la foule.
  if (theme.crowdDensity > 0.5) {
    rs = Math.floor(t * 8) >>> 0;
    for (let i = 0; i < 3 + excite * 20; i++) {
      const x = flashRnd() * cam.w;
      const y = top + flashRnd() * ROWS * perRow;
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(x, y, 2, 2);
    }
  }
}

let glowKey = -1;
let glowStr = '';
/** Couleur du cœur des halos (une chaîne par intensité, pas une par projecteur et par image). */
function glowColor(lights: number): string {
  if (lights !== glowKey) {
    glowKey = lights;
    glowStr = `rgba(255,250,225,${0.8 * lights})`;
  }
  return glowStr;
}

/** Texte défilant (panneaux LED) : uniquement des messages du jeu, aucune marque. */
const BOARD_MSGS = ['LIGUE ÉCLAIR', '⚡', 'ALLEZ !', '⚡', 'FAIR-PLAY', '⚡'] as const;
let boardFontSize = -1;
let boardFont = '';

/** Panneaux le long des lignes de touche (fond ou premier plan). */
export function drawBoards(ctx: CanvasRenderingContext2D, cam: Camera, theme: StadiumTheme, side: 'far' | 'near', t: number): void {
  const y = side === 'far' ? -HALF_W - 1.1 : HALF_W + 1.1;
  const h = 0.95;
  const x0 = sx(cam, -HALF_L - 4);
  const x1 = sx(cam, HALF_L + 4);
  const top = sy(cam, y, h);
  const bot = sy(cam, y, 0);
  ctx.fillStyle = theme.boards[0];
  ctx.fillRect(x0, top, x1 - x0, bot - top);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, top, x1 - x0, bot - top);
  ctx.clip();
  const size = Math.max(8, (bot - top) * 0.7);
  if (size !== boardFontSize) {
    boardFontSize = size;
    boardFont = `700 ${size}px "Bebas Neue", Impact, sans-serif`;
  }
  ctx.font = boardFont;
  ctx.textBaseline = 'middle';
  const span = 16 * cam.s;
  const off = side === 'far' ? (t * 40) % span : -(t * 40) % span;
  let i = 0;
  for (let x = x0 - span + off; x < x1 + span; x += span / 3, i++) {
    ctx.fillStyle = i % 2 ? theme.boards[1] : '#f5efe0';
    ctx.fillText(BOARD_MSGS[i % BOARD_MSGS.length]!, x, (top + bot) / 2);
  }
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.fillRect(x0, top, x1 - x0, 1.5);
  if (side === 'far') {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(x0, bot, x1 - x0, cam.s * 0.25);
  }
}

/** Halo des projecteurs et teinte d'ambiance par-dessus la scène. */
export function drawAtmosphere(ctx: CanvasRenderingContext2D, cam: Camera, theme: StadiumTheme): void {
  if (theme.tintAlpha > 0) {
    ctx.fillStyle = theme.tint;
    ctx.globalAlpha = theme.tintAlpha;
    ctx.fillRect(0, 0, cam.w, cam.h);
    ctx.globalAlpha = 1;
  }
  const vg = ctx.createRadialGradient(cam.w / 2, cam.h * 0.55, cam.h * 0.35, cam.w / 2, cam.h * 0.55, cam.w * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.45)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, cam.w, cam.h);
}
