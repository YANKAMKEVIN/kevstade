import { clamp, hypot, normInto, type V2 } from '../core/vec';
import { resolveTackle } from './actions';
import { HALF_L, HALF_W, PHYS } from './constants';
import type { MatchState } from './types';

/** Direction de déplacement, réutilisée à chaque image. */
const moveDir: V2 = { x: 0, y: 0 };

/**
 * Déplacement des joueurs vers leur cible (accélération bornée, sprint, endurance),
 * tacles et plongeons en cours, puis séparation douce entre joueurs.
 */
export function movePlayers(s: MatchState, dt: number, celebrate: boolean): void {
  const half2 = s.half >= 2 ? 0.94 : 1;
  for (const p of s.players) {
    const st = p.setup.stats;
    if (p.action === 'tackle') {
      const f = Math.pow(0.18, dt);
      p.vel.x *= f;
      p.vel.y *= f;
      if (resolveTackle(s, p)) p.actionTime = Math.min(p.actionTime, 0.15);
    } else if (p.action === 'stunned' || p.action === 'kick') {
      const f = Math.pow(0.02, dt);
      p.vel.x *= f;
      p.vel.y *= f;
    } else {
      const sprinting = p.sprinting && p.energy > 0.05;
      let max = PHYS.baseRun * (0.72 + st.speed / 180) * half2 * (0.75 + p.energy * 0.25);
      if (p.setup.role === 'GK') max *= p.action === 'dive' ? 2.2 : 0.95;
      if (sprinting) max *= PHYS.sprintBonus;
      if (s.ball.ownerId === p.idx) max *= 0.88;
      if (p.charging) max *= 0.55;
      if (celebrate) max *= 0.5;
      const dx = p.target.x - p.pos.x;
      const dy = p.target.y - p.pos.y;
      const dd = hypot(dx, dy);
      const want = dd < 0.3 ? 0 : Math.min(max, dd * 3);
      const dir = normInto(moveDir, dx, dy);
      const ax = dir.x * want - p.vel.x;
      const ay = dir.y * want - p.vel.y;
      const am = hypot(ax, ay);
      const step = PHYS.accel * dt * (p.action === 'dive' ? 2.5 : 1);
      if (am > step) {
        p.vel.x += (ax / am) * step;
        p.vel.y += (ay / am) * step;
      } else {
        p.vel.x += ax;
        p.vel.y += ay;
      }
      const drain = sprinting ? PHYS.staminaDrainSprint * (1.4 - st.stamina / 120) : -PHYS.staminaRegen;
      p.energy = clamp(p.energy - drain * dt, 0, 1);
    }
    p.pos.x += p.vel.x * dt;
    p.pos.y += p.vel.y * dt;
    const sp = hypot(p.vel.x, p.vel.y);
    if (sp > 0.6 && p.action !== 'tackle' && !(p.setup.role === 'GK' && p.action === 'dive')) {
      p.facing = Math.atan2(p.vel.y, p.vel.x);
    }
    p.runPhase += sp * dt * 1.6;
    p.pos.x = clamp(p.pos.x, -HALF_L - 1, HALF_L + 1);
    p.pos.y = clamp(p.pos.y, -HALF_W + 0.6, HALF_W - 0.6);
  }
  // Séparation douce entre joueurs.
  const r2 = PHYS.playerRadius * 2;
  for (let i = 0; i < s.players.length; i++) {
    for (let j = i + 1; j < s.players.length; j++) {
      const a = s.players[i]!;
      const b = s.players[j]!;
      const dx = b.pos.x - a.pos.x;
      const dy = b.pos.y - a.pos.y;
      // Préfiltre exact : hypot(dx, dy) >= max(|dx|, |dy|), donc ces paires sont trop loin.
      if (dx >= r2 || -dx >= r2 || dy >= r2 || -dy >= r2) continue;
      const d = hypot(dx, dy);
      if (d > 0.001 && d < r2) {
        const push = (r2 - d) / 2;
        a.pos.x -= (dx / d) * push;
        a.pos.y -= (dy / d) * push;
        b.pos.x += (dx / d) * push;
        b.pos.y += (dy / d) * push;
      }
    }
  }
}
