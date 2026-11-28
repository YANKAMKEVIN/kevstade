import { hypot, type V2 } from '../core/vec';
import { GOAL_HALF, HALF_L, HALF_W, PHYS, PITCH } from './constants';
import type { MatchState, Side } from './types';

export type BallOutcome = Readonly<{ kind: 'goal'; side: Side } | { kind: 'none' }>;

// Résultats partagés (lecture seule par le typage) : stepBall est appelé à chaque image et ne doit rien allouer.
const NONE: BallOutcome = { kind: 'none' };
const GOAL_FOR: readonly [BallOutcome, BallOutcome] = [{ kind: 'goal', side: 0 }, { kind: 'goal', side: 1 }];
const GOAL_LINES = [1, -1] as const;

/** Fait avancer le ballon libre d'un pas : gravité, frottements, rebonds, poteaux et filets. */
export function stepBall(s: MatchState, dt: number): BallOutcome {
  const b = s.ball;
  if (b.ownerId >= 0) return NONE;

  // Effet (courbe) : la vitesse tourne légèrement tant que le ballon est en l'air ou rapide.
  if (Math.abs(b.spin) > 1e-3) {
    const a = b.spin * dt;
    const c = Math.cos(a);
    const si = Math.sin(a);
    const vx = b.vel.x * c - b.vel.y * si;
    b.vel.y = b.vel.x * si + b.vel.y * c;
    b.vel.x = vx;
    b.spin *= Math.pow(0.35, dt);
  }

  b.pos.x += b.vel.x * dt;
  b.pos.y += b.vel.y * dt;
  b.z += b.vz * dt;

  if (b.z > 0 || b.vz > 0) {
    b.vz -= PHYS.gravity * dt;
    const drag = Math.pow(1 - PHYS.airDrag, dt);
    b.vel.x *= drag;
    b.vel.y *= drag;
  }
  if (b.z <= 0) {
    b.z = 0;
    if (b.vz < -2.5) {
      b.vz = -b.vz * PHYS.groundBounce;
    } else {
      b.vz = 0;
      const f = Math.pow(1 - PHYS.groundFriction, dt);
      b.vel.x *= f;
      b.vel.y *= f;
      if (hypot(b.vel.x, b.vel.y) < 0.15) {
        b.vel.x = 0;
        b.vel.y = 0;
      }
    }
  }

  // Bandes latérales.
  const r = PHYS.ballRadius;
  if (b.pos.y > HALF_W - r) {
    b.pos.y = HALF_W - r;
    bounceWall(s, 'y');
  } else if (b.pos.y < -HALF_W + r) {
    b.pos.y = -HALF_W + r;
    bounceWall(s, 'y');
  }

  // Lignes de but : but, poteau, transversale ou bande de fond.
  for (const dir of GOAL_LINES) {
    const lineX = dir * HALF_L;
    const beyond = dir > 0 ? b.pos.x > lineX - r : b.pos.x < lineX + r;
    if (!beyond) continue;
    const inMouth = Math.abs(b.pos.y) < GOAL_HALF - r && b.z < PITCH.goalHeight - r;
    const nearPost = Math.abs(Math.abs(b.pos.y) - GOAL_HALF) < 0.45 && b.z < PITCH.goalHeight;
    const nearBar = Math.abs(b.pos.y) < GOAL_HALF && Math.abs(b.z - PITCH.goalHeight) < 0.4;
    const wasOutside = dir > 0 ? b.pos.x - b.vel.x * dt <= lineX - r : b.pos.x - b.vel.x * dt >= lineX + r;
    if ((nearPost || nearBar) && wasOutside) {
      b.pos.x = lineX - dir * r;
      b.vel.x = -b.vel.x * 0.7;
      if (nearBar) b.vz = -Math.abs(b.vz) * 0.5 - 1;
      else b.vel.y += Math.sign(b.pos.y) * 2;
      b.shotOnTarget = false;
      s.events.push({ type: 'post' });
      continue;
    }
    if (inMouth || (!wasOutside && Math.abs(b.pos.y) < GOAL_HALF && b.z < PITCH.goalHeight)) {
      // Dans le but : le filet amortit le ballon.
      const back = lineX + dir * PITCH.goalDepth;
      if (dir > 0 ? b.pos.x > back : b.pos.x < back) {
        b.pos.x = back;
        b.vel.x = -b.vel.x * 0.15;
      }
      if (Math.abs(b.pos.y) > GOAL_HALF - r) {
        b.pos.y = Math.sign(b.pos.y) * (GOAL_HALF - r);
        b.vel.y *= -0.2;
      }
      if (b.z > PITCH.goalHeight - r) {
        b.z = PITCH.goalHeight - r;
        b.vz = -Math.abs(b.vz) * 0.2;
      }
      if (dir > 0 ? b.pos.x > lineX + r : b.pos.x < lineX - r) {
        // Le camp qui attaque vers ce but marque.
        return GOAL_FOR[dir > 0 ? 0 : 1];
      }
      continue;
    }
    b.pos.x = lineX - dir * r;
    bounceWall(s, 'x');
  }
  return NONE;
}

function bounceWall(s: MatchState, axis: 'x' | 'y'): void {
  const b = s.ball;
  const v = axis === 'x' ? b.vel.x : b.vel.y;
  if (axis === 'x') b.vel.x = -v * PHYS.wallBounce;
  else b.vel.y = -v * PHYS.wallBounce;
  b.spin *= -0.5;
  b.shotOnTarget = false;
  if (Math.abs(v) > 6) s.events.push({ type: 'wall', power: Math.min(1, Math.abs(v) / 30) });
}

/** Où et quand le ballon franchira-t-il la ligne x donnée (approximation sans frottement) ? */
export function predictCross(s: MatchState, x: number): CrossPoint | null {
  const out = { y: 0, z: 0, t: 0 };
  return predictCrossInto(out, s, x) ? out : null;
}

export interface CrossPoint {
  y: number;
  z: number;
  t: number;
}

/** Variante sans allocation de predictCross : remplit `out` et renvoie faux si le ballon ne franchira pas la ligne. */
export function predictCrossInto(out: CrossPoint, s: MatchState, x: number): boolean {
  const b = s.ball;
  if (Math.abs(b.vel.x) < 0.5) return false;
  const t = (x - b.pos.x) / b.vel.x;
  if (t < 0 || t > 3) return false;
  out.y = b.pos.y + b.vel.y * t;
  out.z = Math.max(0, b.z + b.vz * t - 0.5 * PHYS.gravity * t * t);
  out.t = t;
  return true;
}

/** Position future approximative du ballon libre après t secondes (au sol). */
export function ballAt(s: MatchState, t: number): V2 {
  return ballAtInto({ x: 0, y: 0 }, s, t);
}

/** Variante sans allocation de ballAt. */
export function ballAtInto(out: V2, s: MatchState, t: number): V2 {
  const b = s.ball;
  const k = (1 - Math.pow(1 - PHYS.groundFriction, t)) / -Math.log(1 - PHYS.groundFriction);
  out.x = Math.max(-HALF_L, Math.min(HALF_L, b.pos.x + b.vel.x * k));
  out.y = Math.max(-HALF_W, Math.min(HALF_W, b.pos.y + b.vel.y * k));
  return out;
}
