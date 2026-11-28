import { createRng } from '../core/rng';
import { clamp } from '../core/vec';
import { rand } from './actions';
import { other } from './geometry';
import type { MatchPlayer, MatchState, Side } from './types';

/** Règles du match indépendantes de la boucle : tirage du coup d'envoi, minute affichée, tirs au but, vainqueur. */

/** Camp qui donne le coup d'envoi du match (tirage au sort déterministe). */
export function firstKickoff(seed: number): Side {
  return createRng(seed).chance(0.5) ? 0 : 1;
}

/** Minute affichée (0–90, puis prolongation jusqu'à 120). */
export function matchMinute(s: MatchState): number {
  const frac = clamp(s.clock / s.config.halfSeconds, 0, 1);
  if (s.half === 1) return Math.floor(frac * 45);
  if (s.half === 2) return 45 + Math.floor(frac * 45);
  return 90 + Math.floor(clamp(s.clock / (s.config.halfSeconds * 0.5), 0, 1) * 30);
}

/** Séance de tirs au but (5 tirs puis mort subite), simulée selon tireurs et gardiens. */
export function runShootout(s: MatchState): [number, number] {
  const res: [number, number] = [0, 0];
  const kicker = (side: Side, n: number): MatchPlayer => {
    const outfield = s.players.filter((p) => p.side === side && p.setup.role !== 'GK').sort((a, b) => b.setup.stats.shot - a.setup.stats.shot);
    return outfield[n % outfield.length]!;
  };
  const keeper = (side: Side): MatchPlayer => s.players.find((p) => p.side === side && p.setup.role === 'GK')!;
  for (let n = 0; n < 30; n++) {
    for (const side of [0, 1] as Side[]) {
      const k = kicker(side, n);
      const gk = keeper(other(side));
      const p = clamp(0.74 + (k.setup.stats.shot - gk.setup.stats.keeper) / 300, 0.5, 0.92);
      if (rand(s) < p) res[side]++;
    }
    if (n >= 4 && res[0] !== res[1]) break;
    if (n < 4) {
      const left = 4 - n;
      if (res[0] > res[1] + left || res[1] > res[0] + left) break;
    }
  }
  if (res[0] === res[1]) res[rand(s) < 0.5 ? 0 : 1]++;
  return res;
}

/** Vainqueur : 0, 1 ou null pour un nul. */
export function matchWinner(s: MatchState): Side | null {
  if (s.score[0] !== s.score[1]) return s.score[0] > s.score[1] ? 0 : 1;
  if (s.shootout) return s.shootout[0] > s.shootout[1] ? 0 : 1;
  return null;
}
