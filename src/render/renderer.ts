import { HALF_L, HALF_W } from '../match/constants';
import type { MatchEvent, MatchState } from '../match/types';
import { createCamera, fitCamera, followCamera, sx, sy, type Camera } from './camera';
import { drawBall, drawBallShadow } from './ball';
import { Fx } from './fx';
import { buildPitch, drawGoal, drawPitch } from './pitch';
import { drawPlayer } from './sprites';
import { buildCrowd, drawAtmosphere, drawBoards, drawSky, drawStand } from './stadium';
import type { StadiumTheme } from './theme';

export interface RenderOpts {
  /** Plafond du ratio de pixels (qualité). */
  maxDpr: number;
  showRadar: boolean;
}

/** Rendu Canvas 2D du match : terrain pré-rendu, tribune, joueurs triés en profondeur, effets. */
export class MatchRenderer {
  readonly cam: Camera = createCamera();
  readonly fx = new Fx();
  private ctx: CanvasRenderingContext2D;
  private pitch: HTMLCanvasElement | null = null;
  private crowd: HTMLCanvasElement | null = null;
  private theme: StadiumTheme | null = null;
  private roll = 0;
  private time = 0;
  private excite = 0;
  private dpr = 1;

  constructor(
    private canvas: HTMLCanvasElement,
    private opts: RenderOpts,
  ) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
  }

  setup(state: MatchState, theme: StadiumTheme): void {
    this.theme = theme;
    this.pitch = buildPitch(theme);
    this.crowd = buildCrowd(theme, state.teams[0].kit.primary, state.teams[1].kit.primary);
    this.cam.x = 0;
    this.cam.y = 0;
    this.fx.parts = [];
    this.fx.trail = [];
  }

  setQuality(maxDpr: number): void {
    this.opts.maxDpr = maxDpr;
    this.resize();
  }

  resize(): void {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, this.opts.maxDpr);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    fitCamera(this.cam, w, h);
  }

  /** Réagit aux événements du moteur (effets visuels). */
  onEvents(s: MatchState, events: MatchEvent[]): void {
    const b = s.ball;
    for (const e of events) {
      if (e.type === 'goal') {
        this.cam.shake = 1;
        this.fx.flash = 0.8;
        this.fx.flashColor = e.eclair ? '#ffd400' : '#ffffff';
        const team = s.teams[e.side];
        this.fx.confetti(b.pos.x > 0 ? HALF_L - 10 : -HALF_L + 10, [team.kit.primary, team.kit.secondary, '#ffd400', '#f5efe0']);
        this.excite = 1;
        if (e.eclair) this.fx.bolts.push({ x: b.pos.x, y: b.pos.y, life: 0.6, seed: Math.floor(Math.random() * 1e6) + 1 });
      } else if (e.type === 'kick') {
        if (e.eclair) {
          this.fx.flash = 0.45;
          this.fx.flashColor = '#ffd400';
          this.cam.shake = 0.6;
          this.fx.bolts.push({ x: b.pos.x, y: b.pos.y, life: 0.45, seed: Math.floor(Math.random() * 1e6) + 1 });
          this.fx.burst(b.pos.x, b.pos.y, 24, '#ffe14d', 10, 'spark');
        } else if (e.power > 0.7) {
          this.fx.burst(b.pos.x, b.pos.y, 8, '#d9f99d', 4);
        }
      } else if (e.type === 'save') {
        this.fx.burst(b.pos.x, b.pos.y, 14, '#f5efe0', 6, 'spark');
        this.excite = Math.max(this.excite, 0.5);
      } else if (e.type === 'tackle' && e.success) {
        this.fx.burst(b.pos.x, b.pos.y, 12, '#4ade80', 5);
      } else if (e.type === 'post') {
        this.cam.shake = 0.5;
        this.fx.burst(b.pos.x, b.pos.y, 10, '#ffffff', 6, 'spark');
      }
    }
  }

  render(s: MatchState, dt: number, controlled: number | null): void {
    const theme = this.theme;
    if (!theme || !this.pitch || !this.crowd) return;
    this.time += dt;
    this.excite = Math.max(0, this.excite - dt * 0.25);
    const ctx = this.ctx;
    const cam = this.cam;
    const b = s.ball;
    // Caméra : suit le ballon avec un peu d'avance.
    followCamera(cam, b.pos.x + b.vel.x * 0.25, b.pos.y * 0.85 + b.vel.y * 0.1, dt);
    this.roll += (Math.hypot(b.vel.x, b.vel.y) * dt) / 0.7;
    this.fx.trail.push({ x: b.pos.x, y: b.pos.y, z: b.z, eclair: b.eclair });
    const fast = Math.hypot(b.vel.x, b.vel.y) > 20 && b.ownerId < 0;
    const maxTrail = b.eclair ? 14 : fast ? 7 : 0;
    while (this.fx.trail.length > maxTrail) this.fx.trail.shift();
    this.fx.update(dt);

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (cam.shake > 0) {
      const k = cam.shake * cam.s * 0.25;
      ctx.translate((Math.random() - 0.5) * k, (Math.random() - 0.5) * k);
    }
    drawSky(ctx, cam, theme, this.time);
    drawStand(ctx, cam, theme, this.crowd, this.excite, this.time);
    drawBoards(ctx, cam, theme, 'far', this.time);
    drawPitch(ctx, cam, this.pitch);
    drawGoal(ctx, cam, -1, 'back');
    drawGoal(ctx, cam, 1, 'back');

    drawBallShadow(ctx, cam, b);
    const order = s.players.slice().sort((p, q) => p.pos.y - q.pos.y);
    let ballDrawn = false;
    for (const p of order) {
      if (!ballDrawn && b.pos.y < p.pos.y) {
        drawBall(ctx, cam, b, this.roll, this.fx.trail);
        ballDrawn = true;
      }
      const team = s.teams[p.side];
      drawPlayer(ctx, cam, p, { kit: team.kit, keeperKit: team.keeperKit, controlled: controlled === p.idx, ring: '#ffd400', time: this.time });
    }
    if (!ballDrawn) drawBall(ctx, cam, b, this.roll, this.fx.trail);
    drawGoal(ctx, cam, -1, 'front');
    drawGoal(ctx, cam, 1, 'front');
    this.fx.draw(ctx, cam);
    drawBoards(ctx, cam, theme, 'near', this.time);
    drawAtmosphere(ctx, cam, theme);
    if (this.opts.showRadar) this.drawRadar(s, controlled);
    this.fx.drawFlash(ctx, cam);
  }

  private drawRadar(s: MatchState, controlled: number | null): void {
    const ctx = this.ctx;
    const w = Math.min(150, this.cam.w * 0.22);
    const h = w * (HALF_W / HALF_L);
    const x0 = (this.cam.w - w) / 2;
    const y0 = this.cam.h - h - 10;
    ctx.fillStyle = 'rgba(11,18,48,0.55)';
    ctx.fillRect(x0, y0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x0 + 0.5, y0 + 0.5, w - 1, h - 1);
    ctx.beginPath();
    ctx.moveTo(x0 + w / 2, y0);
    ctx.lineTo(x0 + w / 2, y0 + h);
    ctx.stroke();
    const X = (x: number): number => x0 + ((x + HALF_L) / (HALF_L * 2)) * w;
    const Y = (y: number): number => y0 + ((y + HALF_W) / (HALF_W * 2)) * h;
    for (const p of s.players) {
      ctx.fillStyle = p.idx === controlled ? '#ffd400' : s.teams[p.side].kit.primary;
      ctx.beginPath();
      ctx.arc(X(p.pos.x), Y(p.pos.y), p.idx === controlled ? 3.2 : 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(X(s.ball.pos.x) - 1.5, Y(s.ball.pos.y) - 1.5, 3, 3);
  }

  /** Coordonnées écran d'un point du terrain (utile pour le DOM et les tests). */
  project(x: number, y: number, z = 0): { x: number; y: number } {
    return { x: sx(this.cam, x), y: sy(this.cam, y, z) };
  }
}
