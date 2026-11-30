import { GOAL_HALF, HALF_L, HALF_W, PITCH } from '../match/constants';
import { TILT, sx, sy, type Camera } from './camera';
import type { StadiumTheme } from './theme';

/** Résolution du terrain pré-rendu (pixels par mètre). */
const PX = 14;
export const MARGIN_X = 8;
export const MARGIN_Y = 5;

/** Pré-rendu du terrain vu de dessus (herbe tondue, lignes, logo central). */
export function buildPitch(theme: StadiumTheme): HTMLCanvasElement {
  const W = (PITCH.length + MARGIN_X * 2) * PX;
  const H = (PITCH.width + MARGIN_Y * 2) * PX;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const X = (x: number): number => (x + HALF_L + MARGIN_X) * PX;
  const Y = (y: number): number => (y + HALF_W + MARGIN_Y) * PX;

  // Piste extérieure.
  g.fillStyle = shade(theme.grassA, -0.35);
  g.fillRect(0, 0, W, H);
  // Bandes de tonte.
  const band = 6;
  for (let i = 0, x = -HALF_L; x < HALF_L; x += band, i++) {
    g.fillStyle = i % 2 ? theme.grassA : theme.grassB;
    g.fillRect(X(x), Y(-HALF_W), band * PX + 1, PITCH.width * PX);
  }
  // Grain de l'herbe.
  const rnd = mulberry(7);
  for (let i = 0; i < 26000; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.045)' : 'rgba(255,255,255,0.03)';
    g.fillRect(x, y, 1, 1 + rnd() * 2);
  }
  // Vignettage doux vers les bords du terrain.
  const vg = g.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, W * 0.62);
  vg.addColorStop(0, 'rgba(255,255,255,0.05)');
  vg.addColorStop(1, 'rgba(0,0,0,0.22)');
  g.fillStyle = vg;
  g.fillRect(0, 0, W, H);

  // Lignes.
  g.strokeStyle = theme.line;
  g.lineWidth = 0.22 * PX;
  g.lineJoin = 'round';
  g.strokeRect(X(-HALF_L), Y(-HALF_W), PITCH.length * PX, PITCH.width * PX);
  g.beginPath();
  g.moveTo(X(0), Y(-HALF_W));
  g.lineTo(X(0), Y(HALF_W));
  g.stroke();
  g.beginPath();
  g.arc(X(0), Y(0), PITCH.centerRadius * PX, 0, Math.PI * 2);
  g.stroke();
  dot(g, X(0), Y(0), 0.35 * PX, theme.line);
  for (const d of [-1, 1]) {
    const gx = d * HALF_L;
    const bx = gx - d * PITCH.boxDepth;
    g.strokeRect(Math.min(X(gx), X(bx)), Y(-PITCH.boxWidth / 2), PITCH.boxDepth * PX, PITCH.boxWidth * PX);
    const sx6 = gx - d * 5;
    g.strokeRect(Math.min(X(gx), X(sx6)), Y(-GOAL_HALF - 3), 5 * PX, (PITCH.goalWidth + 6) * PX);
    dot(g, X(gx - d * 10), Y(0), 0.3 * PX, theme.line);
    g.beginPath();
    g.arc(X(gx - d * 10), Y(0), 7 * PX, d > 0 ? Math.PI * 0.62 : -Math.PI * 0.38, d > 0 ? Math.PI * 1.38 : Math.PI * 0.38);
    g.stroke();
    // Arcs de coin.
    for (const e of [-1, 1]) {
      g.beginPath();
      g.arc(X(gx), Y(e * HALF_W), 1.2 * PX, 0, Math.PI * 2);
      g.stroke();
    }
  }
  // Emblème Éclair peint dans le rond central.
  g.save();
  g.translate(X(0), Y(0));
  g.globalAlpha = 0.16;
  g.fillStyle = '#ffffff';
  bolt(g, 5.5 * PX);
  g.restore();
  return c;
}

export function drawPitch(ctx: CanvasRenderingContext2D, cam: Camera, img: HTMLCanvasElement): void {
  const k = cam.s / PX;
  ctx.save();
  ctx.transform(k, 0, 0, k * TILT, sx(cam, -HALF_L - MARGIN_X), sy(cam, -HALF_W - MARGIN_Y));
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}

/** Éclair stylisé centré sur l'origine. */
export function bolt(g: CanvasRenderingContext2D, size: number): void {
  const s = size / 10;
  g.beginPath();
  g.moveTo(2 * s, -10 * s);
  g.lineTo(-5 * s, 1 * s);
  g.lineTo(0, 1 * s);
  g.lineTo(-2.5 * s, 10 * s);
  g.lineTo(5.5 * s, -2 * s);
  g.lineTo(0.5 * s, -2 * s);
  g.closePath();
  g.fill();
}

function dot(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

/**
 * Cadre et filets d'un but (dessinés en 3D simple). part : 'back' avant les joueurs, 'front' après.
 * Dessiné à chaque image : les points sont projetés à la volée (moveTo/lineTo), sans tableau
 * intermédiaire, pour ne rien allouer.
 */
export function drawGoal(ctx: CanvasRenderingContext2D, cam: Camera, dir: 1 | -1, part: 'back' | 'front'): void {
  const gx = dir * HALF_L;
  const bx = gx + dir * PITCH.goalDepth;
  const h = PITCH.goalHeight;
  const G = GOAL_HALF;
  ctx.save();
  ctx.lineCap = 'round';
  if (part === 'back') {
    // Ombre du but.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    quad(ctx, cam, gx, -G, 0, bx + dir * 1.2, -G, 0, bx + dir * 1.2, G, 0, gx, G, 0);
    ctx.fill();
    // Filets : fond, côtés, toit.
    ctx.fillStyle = 'rgba(240,244,255,0.10)';
    quad(ctx, cam, bx, -G, 0, bx, -G, h * 0.85, bx, G, h * 0.85, bx, G, 0);
    ctx.fill();
    quad(ctx, cam, gx, -G, h, bx, -G, h * 0.85, bx, G, h * 0.85, gx, G, h);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = Math.max(0.6, cam.s * 0.035);
    ctx.beginPath();
    for (let y = -G; y <= G + 0.01; y += 0.9) {
      seg(ctx, cam, bx, y, 0, bx, y, h * 0.85);
      seg(ctx, cam, gx, y, h, bx, y, h * 0.85);
    }
    for (let z = 0; z <= h * 0.85; z += 0.6) seg(ctx, cam, bx, -G, z, bx, G, z);
    for (let x = 0; x <= PITCH.goalDepth; x += 0.75) {
      const xx = gx + dir * x;
      const zz = h - (x / PITCH.goalDepth) * h * 0.15;
      seg(ctx, cam, xx, -G, 0, xx, -G, zz);
      seg(ctx, cam, xx, -G, zz, xx, G, zz);
    }
    ctx.stroke();
    // Poteau du fond et transversale.
    post(ctx, cam, gx, -G, 0, gx, -G, h);
    post(ctx, cam, gx, -G, h, gx, G, h);
  } else {
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = Math.max(0.6, cam.s * 0.035);
    ctx.beginPath();
    for (let x = 0; x <= PITCH.goalDepth; x += 0.75) {
      const xx = gx + dir * x;
      const zz = h - (x / PITCH.goalDepth) * h * 0.15;
      seg(ctx, cam, xx, G, 0, xx, G, zz);
    }
    seg(ctx, cam, gx, G, h, bx, G, h * 0.85);
    ctx.stroke();
    post(ctx, cam, gx, G, 0, gx, G, h);
  }
  ctx.restore();
}

/** Poteau (ombre décalée d'un pixel, puis montant blanc) entre deux points du monde. */
function post(ctx: CanvasRenderingContext2D, cam: Camera, x1: number, y1: number, z1: number, x2: number, y2: number, z2: number): void {
  const ax = sx(cam, x1);
  const ay = sy(cam, y1, z1);
  const bx = sx(cam, x2);
  const by = sy(cam, y2, z2);
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = cam.s * 0.24;
  ctx.beginPath();
  ctx.moveTo(ax + 1, ay + 1);
  ctx.lineTo(bx + 1, by + 1);
  ctx.stroke();
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = cam.s * 0.2;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.stroke();
}

/** Segment entre deux points du monde, ajouté au chemin courant. */
function seg(ctx: CanvasRenderingContext2D, cam: Camera, x1: number, y1: number, z1: number, x2: number, y2: number, z2: number): void {
  ctx.moveTo(sx(cam, x1), sy(cam, y1, z1));
  ctx.lineTo(sx(cam, x2), sy(cam, y2, z2));
}

/** Quadrilatère fermé (nouveau chemin) entre quatre points du monde. */
function quad(
  ctx: CanvasRenderingContext2D, cam: Camera,
  x1: number, y1: number, z1: number, x2: number, y2: number, z2: number,
  x3: number, y3: number, z3: number, x4: number, y4: number, z4: number,
): void {
  ctx.beginPath();
  ctx.moveTo(sx(cam, x1), sy(cam, y1, z1));
  ctx.lineTo(sx(cam, x2), sy(cam, y2, z2));
  ctx.lineTo(sx(cam, x3), sy(cam, y3, z3));
  ctx.lineTo(sx(cam, x4), sy(cam, y4, z4));
  ctx.closePath();
}

export function mulberry(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const shadeCache = new Map<number, Map<string, string>>();

/** Lit une couleur « #rrggbb », « #rgb » ou « rgb(r,g,b) » ; null si illisible. */
export function parseColor(c: string): [number, number, number] | null {
  const m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(c);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  let h = c.startsWith('#') ? c.slice(1) : c;
  if (h.length === 3) h = h.replace(/./g, (x) => x + x);
  if (!/^[0-9a-f]{6}$/i.test(h)) return null;
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Éclaircit (k > 0) ou assombrit (k < 0) une couleur. Accepte aussi une couleur déjà
 * passée par shade() (format rgb()), et met le résultat en cache : appelée à chaque image
 * pour chaque joueur, elle n'alloue plus de chaîne une fois le cache chaud.
 */
export function shade(color: string, k: number): string {
  let byK = shadeCache.get(k);
  if (!byK) shadeCache.set(k, (byK = new Map()));
  const hit = byK.get(color);
  if (hit) return hit;
  const rgb = parseColor(color) ?? [128, 128, 128];
  const f = (v: number): number => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))));
  const out = `rgb(${f(rgb[0])},${f(rgb[1])},${f(rgb[2])})`;
  if (byK.size > 256) byK.clear();
  byK.set(color, out);
  return out;
}
