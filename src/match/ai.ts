import { clamp, hypot, dist, normInto, type V2 } from '../core/vec';
import { HALF_L, HALF_W } from './constants';
import {
  choosePassTarget,
  clear,
  distToGoal,
  inShootingZone,
  laneOpenness,
  owner,
  passTo,
  rand,
  shoot,
  shotLaneOpen,
  startTackle,
} from './actions';
import { ballAtInto } from './ball';
import { FORMATIONS, attackDir, inBox, oppGoal, ownGoal } from './geometry';
import { keeperDistribute } from './keeper';
import type { MatchPlayer, MatchState, Side } from './types';

// Résultats partagés et vecteurs de travail : l'IA tourne pour chaque joueur à chaque image
// et ne doit rien allouer. Les valeurs sont recopiées dans p.target avant de rendre la main.
// Pas d'Object.freeze sur des objets { x, y } : V8 généraliserait alors la représentation des
// champs de toutes les positions, et chaque écriture de nombre allouerait une boîte.
const ZERO: Readonly<V2> = { x: 0, y: 0 };
const SPRINT: { readonly sprint: boolean } = { sprint: true };
const WALK: { readonly sprint: boolean } = { sprint: false };
const RUN_OFFSETS = [-8, 0, 8] as const;
const tgt: V2 = { x: 0, y: 0 };
const aimV: V2 = { x: 0, y: 0 };
const cand: V2 = { x: 0, y: 0 };
const nv: V2 = { x: 0, y: 0 };

/** Position de base d'un joueur selon la formation, le ballon et la mentalité. */
export function formationTarget(s: MatchState, p: MatchPlayer): V2 {
  return formationTargetInto({ x: 0, y: 0 }, s, p);
}

/** Variante sans allocation de formationTarget : écrit dans `out` et le renvoie. */
export function formationTargetInto(out: V2, s: MatchState, p: MatchPlayer): V2 {
  const team = s.teams[p.side];
  const spot = FORMATIONS[team.formation].spots[p.idx % 5] ?? ZERO;
  const d = attackDir(p.side);
  const ballAtk = (s.ball.pos.x * d) / HALF_L; // -1 notre but, +1 le leur
  const carrier = owner(s);
  const inPossession = carrier ? carrier.side === p.side : s.ball.lastTouchSide === p.side;
  const ment = team.mentality === 'offensive' ? 0.1 : team.mentality === 'defensive' ? -0.12 : 0;
  let x = spot.x + ballAtk * 0.42 + ment + (inPossession ? 0.16 : -0.08);
  x = clamp(x, -0.88, p.setup.role === 'DEF' ? 0.35 : 0.86);
  const yPull = (s.ball.pos.y / HALF_W) * 0.3;
  const y = clamp(spot.y * d + yPull, -0.9, 0.9);
  out.x = x * HALF_L * d;
  out.y = y * HALF_W;
  return out;
}

/**
 * Décide de la cible et des actions de tous les joueurs contrôlés par l'IA.
 * Le résultat est un objet partagé (lecture seule) : ne pas le conserver ni le modifier.
 */
export function aiThink(s: MatchState, p: MatchPlayer, dt: number): { readonly sprint: boolean } {
  const carrier = owner(s);
  if (carrier && carrier.idx === p.idx) return carrierThink(s, p, dt);

  const team = s.teams[p.side];
  const target = formationTargetInto(tgt, s, p);
  let sprint = false;

  const ownBall = carrier?.side === p.side;
  if (!ownBall) {
    // Qui presse ? Les deux joueurs les plus proches du point d'interception.
    const t = carrier ? 0.15 : 0.35;
    let aim: V2;
    if (carrier) {
      aimV.x = carrier.pos.x;
      aimV.y = carrier.pos.y;
      aim = aimV;
    } else aim = ballAtInto(aimV, s, t);
    // Rang de p parmi ses partenaires de champ triés par distance (tri stable : à égalité,
    // l'ordre des joueurs départage), et deuxième plus petite distance.
    const isMate = p.setup.role !== 'GK';
    const dp = isMate ? dist(p.pos, aim) : 0;
    let mates = 0;
    let before = 0;
    let first = Infinity;
    let second = Infinity;
    for (const m of s.players) {
      if (m.side !== p.side || m.setup.role === 'GK') continue;
      const dm = dist(m.pos, aim);
      mates++;
      if (dm < first) {
        second = first;
        first = dm;
      } else if (dm < second) second = dm;
      if (isMate && m.idx !== p.idx && (dm < dp || (dm === dp && m.idx < p.idx))) before++;
    }
    const rank = isMate ? before : -1;
    if (rank === 0 || (rank === 1 && !carrier && mates > 1 && second < 10)) {
      if (carrier) {
        const g = ownGoal(p.side);
        const goalSide = normInto(nv, g.x - aim.x, g.y - aim.y);
        target.x = aim.x + goalSide.x * 0.9;
        target.y = aim.y + goalSide.y * 0.9;
      } else {
        target.x = aim.x;
        target.y = aim.y;
      }
      sprint = dist(p.pos, aim) > 4;
      // Tacle quand on est au contact du porteur.
      if (carrier && dist(p.pos, carrier.pos) < 2.6 && s.aiTimer[p.idx]! <= 0) {
        s.aiTimer[p.idx] = 0.35 + (1 - team.aiSkill) * 0.5;
        if (rand(s) < 0.22 + team.aiSkill * 0.25) startTackle(p, { x: carrier.pos.x - p.pos.x, y: carrier.pos.y - p.pos.y });
      }
    } else if (rank === 1 && carrier) {
      // Couverture : entre le porteur et notre but.
      const g = ownGoal(p.side);
      target.x = (carrier.pos.x * 2 + g.x) / 3;
      target.y = (carrier.pos.y * 2 + g.y) / 3;
    } else if (carrier) {
      // Marquage de l'adversaire le plus dangereux de sa zone.
      let mark: MatchPlayer | null = null;
      let md = 14;
      for (const o of s.players) {
        if (o.side === p.side || o.setup.role === 'GK' || o.idx === carrier.idx) continue;
        const dd = dist(o.pos, target);
        if (dd < md) {
          md = dd;
          mark = o;
        }
      }
      if (mark) {
        const g = ownGoal(p.side);
        const n = normInto(nv, g.x - mark.pos.x, g.y - mark.pos.y);
        target.x = mark.pos.x + n.x * 2.2;
        target.y = mark.pos.y + n.y * 2.2;
      }
    }
  } else if (carrier && p.setup.role !== 'DEF') {
    // Appel de balle : on cherche un espace devant le porteur, loin des défenseurs.
    const d = attackDir(p.side);
    const aheadX = target.x + d * 6;
    const aheadY = target.y;
    let bestX = aheadX;
    let bestY = aheadY;
    let bestScore = -Infinity;
    for (const off of RUN_OFFSETS) {
      cand.x = clamp(aheadX, -HALF_L + 6, HALF_L - 6);
      cand.y = clamp(aheadY + off, -HALF_W + 3, HALF_W - 3);
      const open = laneOpenness(s, carrier.pos, cand, p.side);
      let near = 99;
      for (const o of s.players) if (o.side !== p.side) near = Math.min(near, dist(o.pos, cand));
      const score = open * 2 + Math.min(near, 10) - Math.abs(off) * 0.1;
      if (score > bestScore) {
        bestScore = score;
        bestX = cand.x;
        bestY = cand.y;
      }
    }
    target.x = bestX;
    target.y = bestY;
    sprint = dist(p.pos, target) > 8;
  }
  p.target.x = target.x;
  p.target.y = target.y;
  return sprint ? SPRINT : WALK;
}

function carrierThink(s: MatchState, p: MatchPlayer, dt: number): { readonly sprint: boolean } {
  const team = s.teams[p.side];
  const d = attackDir(p.side);
  if (p.setup.role === 'GK') {
    p.target.x = p.pos.x;
    p.target.y = p.pos.y;
    s.aiTimer[p.idx] = (s.aiTimer[p.idx] ?? 0) - dt;
    if (s.aiTimer[p.idx]! <= 0) keeperDistribute(s, p);
    return WALK;
  }
  let near = 99;
  for (const o of s.players) if (o.side !== p.side && o.setup.role !== 'GK') near = Math.min(near, dist(o.pos, p.pos));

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
        let k: MatchPlayer | undefined;
        for (const o of s.players) {
          if (o.side !== p.side && o.setup.role === 'GK') {
            k = o;
            break;
          }
        }
        const side = k ? (k.pos.y > 0 ? -1 : 1) : rand(s) < 0.5 ? -1 : 1;
        shoot(s, p, side * (0.55 + rand(s) * 0.4), clamp(0.35 + goalD / 40 + (s.eclair[p.side] >= 1 ? 0.3 : 0), 0.3, 0.9));
        return WALK;
      }
    }
    if (near < 4.5 || rand(s) < 0.06 + team.aiSkill * 0.05) {
      const forward = rand(s) < 0.6;
      const t = choosePassTarget(s, p, null, forward);
      if (t && laneOpenness(s, p.pos, t.pos, p.side) > 1.6) {
        const lob = laneOpenness(s, p.pos, t.pos, p.side) < 2.5 && dist(p.pos, t.pos) > 18;
        passTo(s, p, t, lob);
        return WALK;
      }
      if (inBox(p.pos, p.side) && near < 3) {
        clear(s, p);
        return WALK;
      }
    }
  }
  // Dribble : vers le but en contournant les adversaires.
  const g = oppGoal(p.side);
  const dir = normInto(nv, g.x - p.pos.x, (g.y - p.pos.y) * 0.6);
  for (const o of s.players) {
    if (o.side === p.side) continue;
    const dx = p.pos.x - o.pos.x;
    const dy = p.pos.y - o.pos.y;
    const dd = hypot(dx, dy);
    if (dd < 7 && dd > 0.01 && (o.pos.x - p.pos.x) * d > -1) {
      const w = (7 - dd) / 7;
      normInto(dir, dir.x + (dy === 0 ? 0 : 0) + (dx / dd) * w * 0.4, dir.y + (dy / dd) * w * 1.6);
    }
  }
  if (Math.abs(p.pos.y) > HALF_W - 4) normInto(dir, dir.x, dir.y - Math.sign(p.pos.y) * 0.8);
  p.target.x = p.pos.x + dir.x * 6;
  p.target.y = p.pos.y + dir.y * 6;
  return near > 3 && p.energy > 0.3 ? SPRINT : WALK;
}

export const aiSide = (s: MatchState, side: Side): boolean => s.config.humanSide !== side;
