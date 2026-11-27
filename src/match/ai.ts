import { clamp, dist, norm, type V2 } from '../core/vec';
import { HALF_L, HALF_W } from './constants';
import {
  choosePassTarget,
  clear,
  distToGoal,
  inShootingZone,
  laneOpenness,
  opponents,
  owner,
  passTo,
  rand,
  shoot,
  shotLaneOpen,
  startTackle,
  teammates,
} from './actions';
import { ballAt } from './ball';
import { FORMATIONS, attackDir, inBox, oppGoal, ownGoal } from './geometry';
import { keeperDistribute } from './keeper';
import type { MatchPlayer, MatchState, Side } from './types';

/** Position de base d'un joueur selon la formation, le ballon et la mentalité. */
export function formationTarget(s: MatchState, p: MatchPlayer): V2 {
  const team = s.teams[p.side];
  const spot = FORMATIONS[team.formation].spots[p.idx % 5] ?? { x: 0, y: 0 };
  const d = attackDir(p.side);
  const ballAtk = (s.ball.pos.x * d) / HALF_L; // -1 notre but, +1 le leur
  const carrier = owner(s);
  const inPossession = carrier ? carrier.side === p.side : s.ball.lastTouchSide === p.side;
  const ment = team.mentality === 'offensive' ? 0.1 : team.mentality === 'defensive' ? -0.12 : 0;
  let x = spot.x + ballAtk * 0.42 + ment + (inPossession ? 0.16 : -0.08);
  x = clamp(x, -0.88, p.setup.role === 'DEF' ? 0.35 : 0.86);
  const yPull = (s.ball.pos.y / HALF_W) * 0.3;
  const y = clamp(spot.y * d + yPull, -0.9, 0.9);
  return { x: x * HALF_L * d, y: y * HALF_W };
}

/** Décide de la cible et des actions de tous les joueurs contrôlés par l'IA. */
export function aiThink(s: MatchState, p: MatchPlayer, dt: number): { sprint: boolean } {
  const carrier = owner(s);
  if (carrier && carrier.idx === p.idx) return carrierThink(s, p, dt);

  const mates = teammates(s, p.side).filter((m) => m.setup.role !== 'GK');
  const team = s.teams[p.side];
  let target = formationTarget(s, p);
  let sprint = false;

  const ownBall = carrier?.side === p.side;
  if (!ownBall) {
    // Qui presse ? Les deux joueurs les plus proches du point d'interception.
    const t = carrier ? 0.15 : 0.35;
    const aim = carrier ? { x: carrier.pos.x, y: carrier.pos.y } : ballAt(s, t);
    const ranked = mates
      .map((m) => ({ m, d: dist(m.pos, aim) }))
      .sort((a, b) => a.d - b.d);
    const rank = ranked.findIndex((r) => r.m.idx === p.idx);
    if (rank === 0 || (rank === 1 && !carrier && ranked.length > 1 && ranked[1]!.d < 10)) {
      const g = ownGoal(p.side);
      const goalSide = norm(g.x - aim.x, g.y - aim.y);
      target = carrier ? { x: aim.x + goalSide.x * 0.9, y: aim.y + goalSide.y * 0.9 } : aim;
      sprint = dist(p.pos, aim) > 4;
      // Tacle quand on est au contact du porteur.
      if (carrier && dist(p.pos, carrier.pos) < 2.6 && s.aiTimer[p.idx]! <= 0) {
        s.aiTimer[p.idx] = 0.35 + (1 - team.aiSkill) * 0.5;
        if (rand(s) < 0.22 + team.aiSkill * 0.25) startTackle(p, { x: carrier.pos.x - p.pos.x, y: carrier.pos.y - p.pos.y });
      }
    } else if (rank === 1 && carrier) {
      // Couverture : entre le porteur et notre but.
      const g = ownGoal(p.side);
      target = { x: (carrier.pos.x * 2 + g.x) / 3, y: (carrier.pos.y * 2 + g.y) / 3 };
    } else if (carrier) {
      // Marquage de l'adversaire le plus dangereux de sa zone.
      const opp = opponents(s, p.side).filter((o) => o.setup.role !== 'GK' && o.idx !== carrier.idx);
      let mark: MatchPlayer | null = null;
      let md = 14;
      for (const o of opp) {
        const dd = dist(o.pos, target);
        if (dd < md) {
          md = dd;
          mark = o;
        }
      }
      if (mark) {
        const g = ownGoal(p.side);
        const n = norm(g.x - mark.pos.x, g.y - mark.pos.y);
        target = { x: mark.pos.x + n.x * 2.2, y: mark.pos.y + n.y * 2.2 };
      }
    }
  } else if (carrier && p.setup.role !== 'DEF') {
    // Appel de balle : on cherche un espace devant le porteur, loin des défenseurs.
    const d = attackDir(p.side);
    const ahead = { x: target.x + d * 6, y: target.y };
    let best = ahead;
    let bestScore = -Infinity;
    for (const off of [-8, 0, 8]) {
      const c = { x: clamp(ahead.x, -HALF_L + 6, HALF_L - 6), y: clamp(ahead.y + off, -HALF_W + 3, HALF_W - 3) };
      const open = laneOpenness(s, carrier.pos, c, p.side);
      let near = 99;
      for (const o of opponents(s, p.side)) near = Math.min(near, dist(o.pos, c));
      const score = open * 2 + Math.min(near, 10) - Math.abs(off) * 0.1;
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    target = best;
    sprint = dist(p.pos, target) > 8;
  }
  p.target = target;
  return { sprint };
}

function carrierThink(s: MatchState, p: MatchPlayer, dt: number): { sprint: boolean } {
  const team = s.teams[p.side];
  const d = attackDir(p.side);
  if (p.setup.role === 'GK') {
    p.target = { x: p.pos.x, y: p.pos.y };
    s.aiTimer[p.idx] = (s.aiTimer[p.idx] ?? 0) - dt;
    if (s.aiTimer[p.idx]! <= 0) keeperDistribute(s, p);
    return { sprint: false };
  }
  let near = 99;
  for (const o of opponents(s, p.side)) if (o.setup.role !== 'GK') near = Math.min(near, dist(o.pos, p.pos));

  if (s.aiTimer[p.idx]! <= 0) {
    s.aiTimer[p.idx] = 0.12 + (1 - team.aiSkill) * 0.25;
    const goalD = distToGoal(p);
    const lane = shotLaneOpen(s, p);
    if (inShootingZone(p)) {
      let want = goalD < 12 ? 0.6 : goalD < 19 ? 0.25 : 0.04;
      if (lane > 2) want += 0.2;
      if (near < 2.5) want += 0.15;
      if (s.eclair[p.side] >= 1) want += 0.2;
      if (rand(s) < want) {
        // Vise le côté opposé au gardien.
        const k = opponents(s, p.side).find((o) => o.setup.role === 'GK');
        const side = k ? (k.pos.y > 0 ? -1 : 1) : rand(s) < 0.5 ? -1 : 1;
        shoot(s, p, side * (0.55 + rand(s) * 0.4), clamp(0.35 + goalD / 40 + (s.eclair[p.side] >= 1 ? 0.3 : 0), 0.3, 0.9));
        return { sprint: false };
      }
    }
    if (near < 4.5 || rand(s) < 0.06 + team.aiSkill * 0.05) {
      const forward = rand(s) < 0.6;
      const t = choosePassTarget(s, p, null, forward);
      if (t && laneOpenness(s, p.pos, t.pos, p.side) > 1.6) {
        const lob = laneOpenness(s, p.pos, t.pos, p.side) < 2.5 && dist(p.pos, t.pos) > 18;
        passTo(s, p, t, lob);
        return { sprint: false };
      }
      if (inBox(p.pos, p.side) && near < 3) {
        clear(s, p);
        return { sprint: false };
      }
    }
  }
  // Dribble : vers le but en contournant les adversaires.
  const g = oppGoal(p.side);
  let dir = norm(g.x - p.pos.x, (g.y - p.pos.y) * 0.6);
  for (const o of opponents(s, p.side)) {
    const dx = p.pos.x - o.pos.x;
    const dy = p.pos.y - o.pos.y;
    const dd = Math.hypot(dx, dy);
    if (dd < 7 && dd > 0.01 && (o.pos.x - p.pos.x) * d > -1) {
      const w = (7 - dd) / 7;
      dir = norm(dir.x + (dy === 0 ? 0 : 0) + (dx / dd) * w * 0.4, dir.y + (dy / dd) * w * 1.6);
    }
  }
  if (Math.abs(p.pos.y) > HALF_W - 4) dir = norm(dir.x, dir.y - Math.sign(p.pos.y) * 0.8);
  p.target = { x: p.pos.x + dir.x * 6, y: p.pos.y + dir.y * 6 };
  return { sprint: near > 3 && p.energy > 0.3 };
}

export const aiSide = (s: MatchState, side: Side): boolean => s.config.humanSide !== side;
