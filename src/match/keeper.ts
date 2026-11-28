import { clamp, hypot, dist } from '../core/vec';
import { ECLAIR, GOAL_HALF, HALF_L, PHYS } from './constants';
import { addEclair, choosePassTarget, clear, passTo, rand, takePossession } from './actions';
import { predictCrossInto, type CrossPoint } from './ball';
import { attackDir, inBox, other } from './geometry';
import type { MatchPlayer, MatchState } from './types';

/** Point de passage prévu du ballon, réutilisé à chaque image. */
const cross: CrossPoint = { y: 0, z: 0, t: 0 };

/** Position et déplacement du gardien : il suit le ballon sur sa ligne et plonge sur les tirs. */
export function keeperThink(s: MatchState, k: MatchPlayer): void {
  const d = attackDir(k.side);
  const lineX = -d * (HALF_L - 1.4);
  const b = s.ball;
  const shotIncoming = b.ownerId < 0 && b.lastTouchSide !== k.side && b.vel.x * d < -6;

  if (shotIncoming) {
    const c = cross;
    if (predictCrossInto(c, s, lineX) && Math.abs(c.y) < GOAL_HALF + 2.5) {
      k.target.x = lineX;
      k.target.y = clamp(c.y, -GOAL_HALF, GOAL_HALF);
      const need = Math.abs(c.y - k.pos.y);
      if (need > 1.6 && c.t < 0.55 && k.action === 'none') {
        k.action = 'dive';
        k.actionTime = 0.6;
        k.actionDir.x = 0;
        k.actionDir.y = Math.sign(c.y - k.pos.y);
      }
      return;
    }
  }
  // Attaquant seul dans la surface : le gardien sort dans ses pieds.
  const carrier = b.ownerId >= 0 ? s.players[b.ownerId] : undefined;
  if (carrier && carrier.side !== k.side && inBox(carrier.pos, k.side) && Math.abs(carrier.pos.x - lineX) < 11) {
    k.target.x = b.pos.x;
    k.target.y = b.pos.y;
    return;
  }
  // Ballon libre dans la surface : il sort le chercher.
  if (b.ownerId < 0 && inBox(b.pos, k.side) && hypot(b.vel.x, b.vel.y) < 14 && b.z < 1.6) {
    k.target.x = b.pos.x;
    k.target.y = b.pos.y;
    return;
  }
  // Placement : sur la bissectrice entre le ballon et le centre du but.
  const toBallX = b.pos.x - lineX;
  const advance = clamp(Math.abs(toBallX) < 30 ? 1.2 : 0.4, 0, 2);
  k.target.x = lineX + d * advance;
  k.target.y = clamp(b.pos.y * 0.28, -GOAL_HALF + 1, GOAL_HALF - 1);
}

/** Tentative d'arrêt quand le ballon passe à portée. */
export function keeperSave(s: MatchState, k: MatchPlayer): void {
  const b = s.ball;
  if (k.kickCooldown > 0) return;
  if (b.ownerId >= 0) {
    const c = s.players[b.ownerId]!;
    // Sortie dans les pieds : il peut subtiliser le ballon au contact.
    if (c.side !== k.side && dist(k.pos, b.pos) < 1.7 && rand(s) < (0.6 + k.setup.stats.keeper / 100) * PHYS.dt * 2.2) {
      c.kickCooldown = 0.5;
      takePossession(s, k);
      s.stats[k.side].saves++;
      s.events.push({ type: 'save', side: k.side, keeper: k.idx });
    }
    return;
  }
  const reach = k.action === 'dive' ? PHYS.keeperReach + 1.1 : PHYS.keeperReach;
  const dd = dist(k.pos, b.pos);
  if (dd > reach || b.z > PHYS.keeperReachHigh) return;
  if (b.lastTouchSide === k.side) {
    // Passe en retrait ou ballon de son camp : il le prend tranquillement s'il est lent.
    if (hypot(b.vel.x, b.vel.y) < 12 && inBox(b.pos, k.side)) takePossession(s, k);
    return;
  }
  const slow = hypot(b.vel.x, b.vel.y) < 9;
  if (s.keeperTried[k.side] && !slow) return;
  s.keeperTried[k.side] = true;
  const speed = hypot(b.vel.x, b.vel.y);
  const skill = k.setup.stats.keeper / 100;
  let chance = 0.6 + skill * 0.42 - Math.max(0, speed - 24) * 0.014 - (dd / reach) * 0.15;
  if (speed < 20) chance += 0.3;
  if (b.eclair) chance -= 0.3;
  if (!b.shotOnTarget) chance += 0.25;
  chance = clamp(chance, 0.06, 0.97);
  if (rand(s) > chance) return;
  s.stats[k.side].saves++;
  addEclair(s, k.side, ECLAIR.perSave);
  s.events.push({ type: 'save', side: k.side, keeper: k.idx });
  if (speed < 24 && !b.eclair && rand(s) < 0.4 + skill * 0.5) {
    takePossession(s, k);
    k.action = 'none';
    k.actionTime = 0;
    k.kickCooldown = 0;
    s.aiTimer[k.idx] = 0.9;
  } else {
    // Parade : le ballon repart sur le côté.
    const d = attackDir(k.side);
    b.vel.x = d * (6 + rand(s) * 6);
    b.vel.y = (b.pos.y >= k.pos.y ? 1 : -1) * (8 + rand(s) * 8);
    b.vz = 3 + rand(s) * 3;
    b.spin = 0;
    b.eclair = false;
    b.shotOnTarget = false;
    b.lastTouch = k.idx;
    b.lastTouchSide = k.side;
    k.kickCooldown = 0.5;
  }
}

/** Relance du gardien qui a le ballon. */
export function keeperDistribute(s: MatchState, k: MatchPlayer): void {
  const t = choosePassTarget(s, k, null, false);
  let threat = false;
  for (const p of s.players) {
    if (p.side === other(k.side) && dist(p.pos, k.pos) < 6) {
      threat = true;
      break;
    }
  }
  if (t && !threat && rand(s) < 0.8) passTo(s, k, t, dist(t.pos, k.pos) > 30);
  else clear(s, k);
}
