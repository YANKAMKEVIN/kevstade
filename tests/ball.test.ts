import { describe, expect, it } from 'vitest';
import { GOAL_HALF, HALF_L, HALF_W, PHYS, PITCH } from '../src/match/constants';
import { ballAt, predictCross, stepBall } from '../src/match/ball';
import { createMatch } from '../src/match/engine';
import type { MatchState } from '../src/match/types';
import { testTeam } from './helpers';

const DT = PHYS.dt;

/** Match neuf avec un ballon libre placé à la main. */
function freeBall(o: { x?: number; y?: number; z?: number; vx?: number; vy?: number; vz?: number; spin?: number } = {}): MatchState {
  const s = createMatch(testTeam('A'), testTeam('B'), { halfSeconds: 60, seed: 1, humanSide: null, knockout: false });
  const b = s.ball;
  b.ownerId = -1;
  b.pos = { x: o.x ?? 0, y: o.y ?? 0 };
  b.vel = { x: o.vx ?? 0, y: o.vy ?? 0 };
  b.z = o.z ?? 0;
  b.vz = o.vz ?? 0;
  b.spin = o.spin ?? 0;
  s.events = [];
  return s;
}

/** Avance le ballon jusqu'à un but ou n pas ; renvoie le camp qui marque. */
function run(s: MatchState, steps: number): 0 | 1 | null {
  for (let i = 0; i < steps; i++) {
    const r = stepBall(s, DT);
    if (r.kind === 'goal') return r.side;
  }
  return null;
}

describe('physique du ballon', () => {
  it('un ballon tenu par un joueur ne bouge pas tout seul', () => {
    const s = freeBall({ vx: 20 });
    s.ball.ownerId = 3;
    const before = { ...s.ball.pos };
    expect(stepBall(s, DT)).toEqual({ kind: 'none' });
    expect(s.ball.pos).toEqual(before);
  });

  it('un ballon immobile au sol reste immobile', () => {
    const s = freeBall({ x: 5, y: -3 });
    run(s, 120);
    expect(s.ball.pos).toEqual({ x: 5, y: -3 });
    expect(s.ball.z).toBe(0);
  });

  it('les frottements au sol ralentissent le ballon jusqu’à l’arrêt complet', () => {
    const s = freeBall({ vx: 10 });
    let prev = 10;
    for (let i = 0; i < 600; i++) {
      stepBall(s, DT);
      const v = Math.hypot(s.ball.vel.x, s.ball.vel.y);
      expect(v).toBeLessThanOrEqual(prev + 1e-9);
      prev = v;
    }
    expect(prev).toBe(0);
    expect(s.ball.pos.x).toBeGreaterThan(0);
    expect(s.ball.pos.x).toBeLessThan(HALF_L);
  });

  it('la gravité ramène un ballon lancé en l’air, sans jamais passer sous le sol', () => {
    const s = freeBall({ vz: 10 });
    let peak = 0;
    for (let i = 0; i < 240; i++) {
      stepBall(s, DT);
      peak = Math.max(peak, s.ball.z);
      expect(s.ball.z).toBeGreaterThanOrEqual(0);
    }
    // Hauteur théorique v²/2g ≈ 1,92 m.
    expect(peak).toBeGreaterThan(1.6);
    expect(peak).toBeLessThan(2.1);
    expect(s.ball.z).toBe(0);
    expect(s.ball.vz).toBe(0);
  });

  it('un ballon qui retombe vite rebondit avec perte d’énergie', () => {
    const s = freeBall({ z: 0.01, vz: -10 });
    stepBall(s, DT);
    expect(s.ball.vz).toBeGreaterThan(0);
    expect(s.ball.vz).toBeLessThanOrEqual(10 * PHYS.groundBounce + 1e-9);
  });

  it('le frottement de l’air réduit la vitesse horizontale en vol', () => {
    const s = freeBall({ z: 3, vx: 20, vz: 2 });
    stepBall(s, DT);
    expect(s.ball.vel.x).toBeLessThan(20);
    expect(s.ball.vel.x).toBeGreaterThan(19.9);
  });

  it('l’effet courbe la trajectoire puis s’estompe', () => {
    const s = freeBall({ x: -20, vx: 20, spin: 0.6 });
    for (let i = 0; i < 30; i++) stepBall(s, DT);
    expect(s.ball.vel.y).toBeGreaterThan(0.5);
    expect(Math.abs(s.ball.spin)).toBeLessThan(0.6);
    // Sans effet, aucune déviation.
    const t = freeBall({ x: -20, vx: 20 });
    for (let i = 0; i < 30; i++) stepBall(t, DT);
    expect(t.ball.vel.y).toBe(0);
  });

  it('les bandes latérales renvoient le ballon en amortissant', () => {
    for (const dir of [1, -1]) {
      const s = freeBall({ y: dir * (HALF_W - 1), vy: dir * 20 });
      run(s, 10);
      expect(Math.sign(s.ball.vel.y)).toBe(-dir);
      expect(Math.abs(s.ball.vel.y)).toBeLessThanOrEqual(20 * PHYS.wallBounce + 0.01);
      expect(Math.abs(s.ball.pos.y)).toBeLessThanOrEqual(HALF_W - PHYS.ballRadius + 1e-9);
      expect(s.events.some((e) => e.type === 'wall')).toBe(true);
      expect(s.ball.shotOnTarget).toBe(false);
    }
  });

  it('un contact lent contre la bande ne déclenche pas d’événement sonore', () => {
    const s = freeBall({ y: HALF_W - 0.4, vy: 3 });
    run(s, 5);
    expect(s.events.some((e) => e.type === 'wall')).toBe(false);
  });

  it('la bande de fond hors du but renvoie le ballon (pas de but)', () => {
    const s = freeBall({ x: HALF_L - 3, y: GOAL_HALF + 5, vx: 25 });
    expect(run(s, 30)).toBeNull();
    expect(s.ball.vel.x).toBeLessThan(0);
    expect(s.ball.pos.x).toBeLessThanOrEqual(HALF_L);
  });

  it('un ballon au ras du sol dans le cadre droit : but du camp 0', () => {
    const s = freeBall({ x: HALF_L - 5, y: 1, vx: 25 });
    expect(run(s, 60)).toBe(0);
  });

  it('un ballon dans le cadre gauche : but du camp 1', () => {
    const s = freeBall({ x: -HALF_L + 5, y: -2, vx: -25 });
    expect(run(s, 60)).toBe(1);
  });

  it('le filet retient le ballon dans la profondeur du but', () => {
    const s = freeBall({ x: HALF_L - 2, vx: 40 });
    for (let i = 0; i < 60; i++) stepBall(s, DT);
    expect(s.ball.pos.x).toBeLessThanOrEqual(HALF_L + PITCH.goalDepth + 1e-9);
    expect(Math.abs(s.ball.pos.y)).toBeLessThan(GOAL_HALF);
  });

  it('au-dessus de la transversale : pas de but', () => {
    const s = freeBall({ x: HALF_L - 4, z: PITCH.goalHeight + 2, vx: 30, vz: 4 });
    expect(run(s, 30)).toBeNull();
  });

  it('frappe sur le poteau : rebond et événement « post », pas de but', () => {
    const s = freeBall({ x: HALF_L - 3, y: GOAL_HALF, z: 0.5, vx: 30 });
    const r = run(s, 12);
    expect(r).toBeNull();
    expect(s.events.some((e) => e.type === 'post')).toBe(true);
    expect(s.ball.vel.x).toBeLessThan(0);
  });

  it('frappe sur la transversale : le ballon redescend', () => {
    const s = freeBall({ x: HALF_L - 3, y: 0, z: PITCH.goalHeight, vx: 30 });
    run(s, 12);
    expect(s.events.some((e) => e.type === 'post')).toBe(true);
    expect(s.ball.vz).toBeLessThan(0);
  });

  it('le ballon reste toujours dans l’arène, quelle que soit la frappe', () => {
    for (let k = 0; k < 40; k++) {
      const a = (k / 40) * Math.PI * 2;
      const s = freeBall({ vx: Math.cos(a) * 45, vy: Math.sin(a) * 45, vz: (k % 5) * 3 });
      for (let i = 0; i < 300; i++) {
        stepBall(s, DT);
        expect(Math.abs(s.ball.pos.y)).toBeLessThanOrEqual(HALF_W);
        expect(Math.abs(s.ball.pos.x)).toBeLessThanOrEqual(HALF_L + PITCH.goalDepth + 1e-9);
        expect(Number.isFinite(s.ball.vel.x) && Number.isFinite(s.ball.vel.y)).toBe(true);
      }
    }
  });
});

describe('prédictions de trajectoire (IA, gardiens)', () => {
  it('predictCross donne le point de passage de la ligne', () => {
    const s = freeBall({ x: 0, y: 0, vx: 10, vy: 5 });
    const c = predictCross(s, 20)!;
    expect(c.t).toBeCloseTo(2);
    expect(c.y).toBeCloseTo(10);
    expect(c.z).toBe(0);
  });

  it('predictCross renvoie null si le ballon s’éloigne, est trop lent ou trop loin', () => {
    expect(predictCross(freeBall({ vx: -10 }), 20)).toBeNull();
    expect(predictCross(freeBall({ vx: 0.2 }), 20)).toBeNull();
    expect(predictCross(freeBall({ vx: 1 }), 40)).toBeNull();
  });

  it('predictCross tient compte de la gravité', () => {
    const c = predictCross(freeBall({ vx: 10, vz: 10 }), 5)!;
    expect(c.z).toBeCloseTo(10 * 0.5 - 0.5 * PHYS.gravity * 0.25);
  });

  it('ballAt suit le sens du ballon, reste borné par l’arène et converge', () => {
    const s = freeBall({ x: 0, y: 0, vx: 10, vy: -4 });
    const p1 = ballAt(s, 0.5);
    const p2 = ballAt(s, 1);
    const far = ballAt(s, 30);
    expect(p1.x).toBeGreaterThan(0);
    expect(p2.x).toBeGreaterThan(p1.x);
    expect(p2.y).toBeLessThan(0);
    expect(far.x - ballAt(s, 29).x).toBeLessThan(1e-3);
    const edge = ballAt(freeBall({ x: HALF_L - 1, vx: 400 }), 5);
    expect(edge.x).toBeLessThanOrEqual(HALF_L);
  });

  it('ballAt est cohérent avec la simulation au sol', () => {
    const s = freeBall({ vx: 12 });
    const predicted = ballAt(s, 1).x;
    for (let i = 0; i < 60; i++) stepBall(s, DT);
    expect(Math.abs(s.ball.pos.x - predicted)).toBeLessThan(1);
  });
});
