import { sx, sy, type Camera } from './camera';

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  color: string;
  size: number;
  kind: 'dot' | 'confetti' | 'spark';
  rot: number;
}

export interface TrailPoint {
  x: number;
  y: number;
  z: number;
  eclair: boolean;
}

/** Système de particules (gazon, étincelles Éclair, confettis de but). Taille plafonnée pour le mobile. */
export class Fx {
  parts: Particle[] = [];
  flash = 0;
  flashColor = '#ffffff';
  trail: TrailPoint[] = [];
  bolts: { x: number; y: number; life: number; seed: number }[] = [];
  max = 420;

  add(p: Partial<Particle> & Pick<Particle, 'x' | 'y'>): void {
    if (this.parts.length >= this.max) this.parts.shift();
    this.parts.push({ z: 0, vx: 0, vy: 0, vz: 0, life: 1, max: 1, color: '#fff', size: 0.15, kind: 'dot', rot: 0, ...p });
  }

  burst(x: number, y: number, n: number, color: string, speed = 6, kind: Particle['kind'] = 'dot'): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random() * 0.7);
      const life = 0.4 + Math.random() * 0.6;
      this.add({ x, y, z: 0.3, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 2 + Math.random() * speed, life, max: life, color, kind, size: kind === 'confetti' ? 0.35 : 0.12, rot: Math.random() * 6 });
    }
  }

  confetti(cx: number, colors: string[]): void {
    for (let i = 0; i < 120; i++) {
      const life = 1.6 + Math.random() * 1.4;
      this.add({
        x: cx + (Math.random() - 0.5) * 30,
        y: (Math.random() - 0.5) * 50,
        z: 8 + Math.random() * 10,
        vx: (Math.random() - 0.5) * 3,
        vy: (Math.random() - 0.5) * 3,
        vz: Math.random() * 2,
        life,
        max: life,
        color: colors[i % colors.length]!,
        kind: 'confetti',
        size: 0.32,
        rot: Math.random() * 6,
      });
    }
  }

  update(dt: number): void {
    for (const p of this.parts) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vz -= (p.kind === 'confetti' ? 3 : 20) * dt;
      if (p.kind === 'confetti') {
        p.vx *= 0.98;
        p.rot += dt * 8;
      }
      if (p.z < 0) {
        p.z = 0;
        p.vz = 0;
        p.vx *= 0.6;
        p.vy *= 0.6;
      }
    }
    compact(this.parts, (p) => p.life > 0);
    this.flash = Math.max(0, this.flash - dt * 2.5);
    for (const b of this.bolts) b.life -= dt;
    compact(this.bolts, (b) => b.life > 0);
  }

  draw(ctx: CanvasRenderingContext2D, cam: Camera): void {
    for (const p of this.parts) {
      const a = Math.max(0, Math.min(1, p.life / p.max));
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      const x = sx(cam, p.x);
      const y = sy(cam, p.y, p.z);
      const s = p.size * cam.s;
      if (p.kind === 'confetti') {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(p.rot);
        ctx.fillRect(-s / 2, -s / 4, s, s / 2 * Math.abs(Math.cos(p.rot * 2)) + 1);
        ctx.restore();
      } else {
        ctx.fillRect(x - s / 2, y - s / 2, s, s);
      }
    }
    ctx.globalAlpha = 1;
    for (const b of this.bolts) drawBolt(ctx, cam, b.x, b.y, b.life, b.seed);
  }

  drawFlash(ctx: CanvasRenderingContext2D, cam: Camera): void {
    if (this.flash <= 0) return;
    ctx.globalAlpha = Math.min(0.7, this.flash);
    ctx.fillStyle = this.flashColor;
    ctx.fillRect(0, 0, cam.w, cam.h);
    ctx.globalAlpha = 1;
  }
}

/** Retire en place les éléments qui ne passent pas le filtre (aucune allocation par image). */
export function compact<T>(arr: T[], keep: (x: T) => boolean): void {
  let n = 0;
  for (let i = 0; i < arr.length; i++) {
    const x = arr[i]!;
    if (keep(x)) arr[n++] = x;
  }
  arr.length = n;
}

/** Éclair zébré qui tombe du ciel sur un point du terrain. */
function drawBolt(ctx: CanvasRenderingContext2D, cam: Camera, x: number, y: number, life: number, seed: number): void {
  let s = seed;
  const rnd = (): number => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  const px = sx(cam, x);
  const py = sy(cam, y);
  ctx.save();
  ctx.globalAlpha = Math.min(1, life * 3);
  ctx.strokeStyle = '#fff7b0';
  ctx.shadowColor = '#ffd400';
  ctx.shadowBlur = 18;
  ctx.lineWidth = cam.s * 0.25;
  ctx.beginPath();
  let cx = px + (rnd() - 0.5) * cam.s * 6;
  let cy = 0;
  ctx.moveTo(cx, cy);
  const steps = 9;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    cx = px + (cx - px) * (1 - t) + (rnd() - 0.5) * cam.s * 2.5 * (1 - t);
    cy = py * t;
    ctx.lineTo(cx, cy);
  }
  ctx.stroke();
  ctx.restore();
}
