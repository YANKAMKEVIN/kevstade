import { rngAdvance, rngValue } from '../core/rng';
import { clamp, hypot, dist, distToSegment, norm, type V2 } from '../core/vec';
import { ECLAIR, GOAL_HALF, HALF_L, PHYS, PITCH } from './constants';
import { attackDir, oppGoal, other } from './geometry';
import type { MatchPlayer, MatchState, Side } from './types';

/** Aléa déterministe du match : on avance la graine stockée dans l'état. */
export function rand(s: MatchState): number {
  // Même suite que createRng(s.rngState).next(), sans créer de générateur à chaque tirage.
  s.rngState = rngAdvance(s.rngState);
  return rngValue(s.rngState);
}

/** Listes neuves (pratiques hors de la boucle) ; le moteur parcourt s.players directement. */
export const teammates = (s: MatchState, side: Side): MatchPlayer[] => s.players.filter((p) => p.side === side);
export const opponents = (s: MatchState, side: Side): MatchPlayer[] => s.players.filter((p) => p.side !== side);
export const owner = (s: MatchState): MatchPlayer | null => (s.ball.ownerId >= 0 ? (s.players[s.ball.ownerId] ?? null) : null);

/** Libère le ballon avec une vitesse donnée. */
export function release(s: MatchState, p: MatchPlayer, vx: number, vy: number, vz: number, spin = 0): void {
  const b = s.ball;
  b.ownerId = -1;
  b.lastTouch = p.idx;
  b.lastTouchSide = p.side;
  b.pos.x = p.pos.x + Math.cos(p.facing) * 0.9;
  b.pos.y = p.pos.y + Math.sin(p.facing) * 0.9;
  b.vel.x = vx;
  b.vel.y = vy;
  b.vz = vz;
  b.z = Math.max(b.z, 0.05);
  b.spin = spin;
  b.eclair = false;
  b.shotOnTarget = false;
  p.kickCooldown = PHYS.kickCooldown;
  p.action = 'kick';
  p.actionTime = 0.18;
  s.keeperTried[0] = false;
  s.keeperTried[1] = false;
}

/** Ouverture d'une ligne de passe : distance minimale d'un adversaire au segment. */
export function laneOpenness(s: MatchState, from: V2, to: V2, side: Side): number {
  let best = 99;
  for (const o of s.players) if (o.side !== side) best = Math.min(best, distToSegment(o.pos, from, to));
  return best;
}

/** Choisit le meilleur partenaire dans une direction (ou partout si dir nulle). */
export function choosePassTarget(s: MatchState, p: MatchPlayer, dir: V2 | null, forward = false): MatchPlayer | null {
  const d = attackDir(p.side);
  let best: MatchPlayer | null = null;
  let bestScore = -Infinity;
  for (const m of s.players) {
    if (m.side !== p.side || m.idx === p.idx) continue;
    const dx = m.pos.x - p.pos.x;
    const dy = m.pos.y - p.pos.y;
    const dd = hypot(dx, dy);
    if (dd < 3 || dd > 60) continue;
    let score = 0;
    if (dir && (dir.x !== 0 || dir.y !== 0)) {
      const align = (dx * dir.x + dy * dir.y) / dd;
      if (align < 0.2) continue;
      score += align * 40;
    }
    score += laneOpenness(s, p.pos, m.pos, p.side) * 3;
    score += (dx * d) * (forward ? 0.9 : 0.35);
    score -= dd * 0.25;
    if (m.setup.role === 'GK') score -= forward ? 60 : 18;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

/** Passe au sol ou lobée vers un partenaire, en anticipant sa course. */
export function passTo(s: MatchState, p: MatchPlayer, target: MatchPlayer, lob: boolean): void {
  const skill = p.setup.stats.pass / 100;
  const lead = lob ? 0.85 : 0.45;
  const aimX = target.pos.x + target.vel.x * lead + attackDir(p.side) * (lob ? 4 : 1.2);
  const aimY = target.pos.y + target.vel.y * lead;
  const err = (1 - skill) * (lob ? 0.16 : 0.1);
  const ang = Math.atan2(aimY - p.pos.y, aimX - p.pos.x) + (rand(s) - 0.5) * err * 2;
  const dd = hypot(p.pos.x - aimX, p.pos.y - aimY);
  p.facing = ang;
  if (lob) {
    const flight = clamp(dd / 22, 0.6, 1.5);
    const v = dd / flight;
    release(s, p, Math.cos(ang) * v, Math.sin(ang) * v, (PHYS.gravity * flight) / 2);
  } else {
    const v = clamp(dd * 1.25 + 9, 13, 31) * (0.95 + skill * 0.1);
    release(s, p, Math.cos(ang) * v, Math.sin(ang) * v, 0.3);
  }
  s.stats[p.side].passes++;
  s.events.push({ type: 'pass' });
}

/** Tir au but. aimY : point visé sur la ligne (-1..1 de la largeur du but), charge 0..1. */
export function shoot(s: MatchState, p: MatchPlayer, aimY: number, charge: number): void {
  const st = p.setup.stats;
  const g = oppGoal(p.side);
  const useEclair = s.eclair[p.side] >= 1 && charge >= 0.55;
  const targetY = clamp(aimY, -1, 1) * (GOAL_HALF - 0.9);
  const dd = hypot(g.x - p.pos.x, targetY - p.pos.y);
  const skill = st.shot / 100;
  // L'imprécision augmente avec la distance et diminue avec la stat de tir.
  const spread = (0.07 + dd * 0.0055) * (1.3 - skill) * (useEclair ? 0.4 : 1);
  const ang = Math.atan2(targetY - p.pos.y, g.x - p.pos.x) + (rand(s) - 0.5) * spread * 2;
  let speed = 21 + charge * 15 + skill * 9;
  let vz = 1.2 + charge * charge * 7.5 + (rand(s) - 0.5) * 1.5 * (1.2 - skill);
  let spin = (rand(s) - 0.5) * 0.6;
  if (useEclair) {
    speed = ECLAIR.shotSpeed;
    vz = 1.6;
    spin = -Math.sign(targetY - p.pos.y || 1) * 0.9;
    s.eclair[p.side] = 0;
  }
  p.facing = ang;
  release(s, p, Math.cos(ang) * speed, Math.sin(ang) * speed, vz, spin);
  s.ball.eclair = useEclair;
  const vx = Math.cos(ang) * speed;
  const tCross = Math.abs(vx) > 0.1 ? (g.x - p.pos.x) / vx : 9;
  const crossY = p.pos.y + Math.sin(ang) * speed * tCross;
  const crossZ = 0.05 + vz * tCross - 0.5 * PHYS.gravity * tCross * tCross;
  s.ball.shotOnTarget = Math.abs(crossY) < GOAL_HALF + 0.3 && crossZ < PITCH.goalHeight + 0.3;
  s.stats[p.side].shots++;
  if (s.ball.shotOnTarget) {
    s.stats[p.side].onTarget++;
    addEclair(s, p.side, ECLAIR.perShotOnTarget);
  }
  s.events.push({ type: 'kick', power: Math.min(1, speed / 46), eclair: useEclair });
}

/** Dégagement lointain (défenseurs sous pression, gardien). */
export function clear(s: MatchState, p: MatchPlayer): void {
  const d = attackDir(p.side);
  const ang = Math.atan2((rand(s) - 0.5) * 30 - p.pos.y * 0.5, d * 40);
  p.facing = ang;
  release(s, p, Math.cos(ang) * 27, Math.sin(ang) * 27, 9);
  s.events.push({ type: 'kick', power: 0.6, eclair: false });
}

export function addEclair(s: MatchState, side: Side, amount: number): void {
  const before = s.eclair[side];
  s.eclair[side] = Math.min(1, before + amount);
  if (before < 1 && s.eclair[side] >= 1) s.events.push({ type: 'eclair-ready', side });
}

/** Lance un tacle glissé dans une direction. */
export function startTackle(p: MatchPlayer, dir: V2): void {
  if (p.action !== 'none' || p.setup.role === 'GK') return;
  const n = norm(dir.x, dir.y);
  if (n.x === 0 && n.y === 0) {
    n.x = Math.cos(p.facing);
    n.y = Math.sin(p.facing);
  }
  p.action = 'tackle';
  p.actionTime = PHYS.tackleDuration;
  p.actionDir = n;
  p.facing = Math.atan2(n.y, n.x);
  p.vel.x = n.x * PHYS.tackleSpeed;
  p.vel.y = n.y * PHYS.tackleSpeed;
}

/** Résout le contact d'un tacle en cours avec le ballon. Renvoie vrai si le tacle a touché. */
export function resolveTackle(s: MatchState, p: MatchPlayer): boolean {
  const b = s.ball;
  if (dist(p.pos, b.pos) > 1.7 || b.z > 1.2) return false;
  const carrier = owner(s);
  if (carrier && carrier.side === p.side) return false;
  if (carrier) {
    const atk = (carrier.setup.stats.speed + carrier.setup.stats.pass) / 2;
    const chance = clamp(0.6 + (p.setup.stats.tackle - atk) / 120, 0.3, 0.9);
    if (rand(s) > chance) {
      s.events.push({ type: 'tackle', success: false, side: p.side });
      p.actionTime = 0;
      p.action = 'stunned';
      p.actionTime = PHYS.stunAfterMissedTackle;
      return true;
    }
    carrier.action = 'stunned';
    carrier.actionTime = PHYS.stunAfterTackled;
    carrier.kickCooldown = 0.6;
  }
  b.ownerId = -1;
  b.lastTouch = p.idx;
  b.lastTouchSide = p.side;
  b.vel.x = p.actionDir.x * 9 + (rand(s) - 0.5) * 4;
  b.vel.y = p.actionDir.y * 9 + (rand(s) - 0.5) * 4;
  b.vz = 1.5;
  b.shotOnTarget = false;
  b.eclair = false;
  s.stats[p.side].tackles++;
  addEclair(s, p.side, 0.14);
  s.events.push({ type: 'tackle', success: true, side: p.side });
  p.kickCooldown = 0.12;
  return true;
}

/** Contrôle d'un ballon libre par le joueur le plus proche en mesure de le prendre. */
export function tryPickup(s: MatchState): void {
  const b = s.ball;
  if (b.ownerId >= 0 || b.z > 1.5) return;
  const speed = hypot(b.vel.x, b.vel.y);
  let best: MatchPlayer | null = null;
  let bestD: number = PHYS.controlRadius;
  for (const p of s.players) {
    if (p.kickCooldown > 0 || p.action === 'stunned' || p.action === 'celebrate') continue;
    if (p.setup.role === 'GK') continue; // les gardiens ont leur propre logique d'arrêt
    const d = dist(p.pos, b.pos);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (!best) return;
  // Un ballon très rapide peut ricocher sur le joueur au lieu d'être contrôlé.
  if (speed > 25) {
    const ctrl = clamp((best.setup.stats.pass + 40) / 160 - (speed - 25) / 40, 0.1, 0.9);
    if (rand(s) > ctrl) {
      b.vel.x *= -0.35;
      b.vel.y = b.vel.y * 0.4 + (rand(s) - 0.5) * 8;
      b.lastTouch = best.idx;
      b.lastTouchSide = best.side;
      b.shotOnTarget = false;
      best.kickCooldown = 0.25;
      return;
    }
  }
  takePossession(s, best);
}

export function takePossession(s: MatchState, p: MatchPlayer): void {
  const b = s.ball;
  const prevSide = b.lastTouchSide;
  const prevTouch = b.lastTouch;
  b.ownerId = p.idx;
  b.z = 0;
  b.vz = 0;
  b.spin = 0;
  b.eclair = false;
  b.shotOnTarget = false;
  // Passe réussie : jauge Éclair.
  if (prevSide === p.side && prevTouch !== p.idx && prevTouch >= 0) addEclair(s, p.side, ECLAIR.perPass);
  b.lastTouch = p.idx;
  b.lastTouchSide = p.side;
  s.keeperTried[0] = false;
  s.keeperTried[1] = false;
  if (s.config.humanSide === p.side && p.setup.role !== 'GK') s.controlled = p.idx;
  if (p.setup.role === 'GK') s.aiTimer[p.idx] = 0.8;
}

/** Garde le ballon collé au pied du porteur. */
export function carryBall(s: MatchState): void {
  const p = owner(s);
  if (!p) return;
  const b = s.ball;
  const off = PHYS.dribbleOffset + Math.min(0.6, hypot(p.vel.x, p.vel.y) * 0.04);
  b.pos.x = p.pos.x + Math.cos(p.facing) * off;
  b.pos.y = p.pos.y + Math.sin(p.facing) * off;
  b.vel.x = p.vel.x;
  b.vel.y = p.vel.y;
  b.z = 0;
}

/** Ligne de tir libre : aucun adversaire (hors gardien) devant la frappe. */
export function shotLaneOpen(s: MatchState, p: MatchPlayer): number {
  const g = oppGoal(p.side);
  let block = 99;
  for (const o of s.players) {
    if (o.side === p.side || o.setup.role === 'GK') continue;
    block = Math.min(block, distToSegment(o.pos, p.pos, g));
  }
  return block;
}

/** Distance au but adverse. */
export const distToGoal = (p: MatchPlayer): number => dist(p.pos, oppGoal(p.side));

/** Le porteur peut-il tenter sa chance ? (angle raisonnable dans la moitié adverse) */
export function inShootingZone(p: MatchPlayer): boolean {
  const d = attackDir(p.side);
  const dx = (HALF_L - p.pos.x * d);
  return dx < 30 && Math.abs(p.pos.y) < dx * 1.2 + PITCH.goalWidth / 2;
}

export const sideOf = (s: MatchState, idx: number): Side => (s.players[idx]?.side ?? 0);
export const opposite = other;
