import type { Ball } from '../match/types';
import { sx, sy, type Camera } from './camera';

/** Ballon : ombre au sol, sphère ombrée, motif qui tourne selon la vitesse, traînée Éclair. */
export function drawBallShadow(ctx: CanvasRenderingContext2D, cam: Camera, b: Ball): void {
  const r = cam.s * 0.34;
  const k = 1 / (1 + b.z * 0.15);
  ctx.fillStyle = `rgba(0,0,0,${0.35 * k})`;
  ctx.beginPath();
  ctx.ellipse(sx(cam, b.pos.x) + b.z * cam.s * 0.15, sy(cam, b.pos.y), r * 1.1 * (2 - k), r * 0.5 * (2 - k), 0, 0, Math.PI * 2);
  ctx.fill();
}

export function drawBall(ctx: CanvasRenderingContext2D, cam: Camera, b: Ball, roll: number, trail: { x: number; y: number; z: number; eclair: boolean }[]): void {
  const r = cam.s * 0.36;
  // Traînée.
  if (trail.length > 1) {
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1]!;
      const c = trail[i]!;
      const t = i / trail.length;
      ctx.strokeStyle = c.eclair ? `rgba(255,212,0,${t * 0.9})` : `rgba(255,255,255,${t * 0.35})`;
      ctx.lineWidth = r * (c.eclair ? 1.6 : 1.1) * t;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx(cam, a.x), sy(cam, a.y, a.z + 0.34));
      ctx.lineTo(sx(cam, c.x), sy(cam, c.y, c.z + 0.34));
      ctx.stroke();
    }
  }
  const x = sx(cam, b.pos.x);
  const y = sy(cam, b.pos.y, b.z + 0.34);
  if (b.eclair) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 4);
    g.addColorStop(0, 'rgba(255,240,140,0.9)');
    g.addColorStop(1, 'rgba(255,212,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r * 4, y - r * 4, r * 8, r * 8);
  }
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.7, '#e8ecf4');
  g.addColorStop(1, '#9aa3b5');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  // Motif de panneaux qui roule.
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#0b1230';
  for (let i = 0; i < 3; i++) {
    const a = roll + (i * Math.PI * 2) / 3;
    const px = x + Math.cos(a) * r * 0.55;
    const py = y + Math.sin(a * 0.7) * r * 0.45;
    pent(ctx, px, py, r * 0.32, a);
  }
  ctx.restore();
}

function pent(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, a: number): void {
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const t = a + (i * Math.PI * 2) / 5;
    const px = x + Math.cos(t) * r;
    const py = y + Math.sin(t) * r;
    if (i) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}
