import { poisson, type Rng } from '../core/rng';
import { clamp } from '../core/vec';
import { overall } from './players';
import type { CareerState, Club, Fixture } from './types';
import { FORMATIONS } from '../match/geometry';

/** Force d'une équipe : moyenne des titulaires au poste où ils jouent, pondérée par la forme. */
export function teamStrength(st: CareerState, club: Club): number {
  const roles = FORMATIONS[club.formation].roles;
  const ids = club.lineup.length === 5 ? club.lineup : club.squad.slice(0, 5);
  let t = 0;
  ids.forEach((id, i) => {
    const p = st.players[id];
    if (!p) return;
    const role = roles[i] ?? p.pos;
    const o = overall({ pos: role, attrs: p.attrs }) - (p.pos !== role ? 3 : 0);
    t += o * (role === 'GK' ? 1.2 : 1) + (p.form - 0.5) * 4;
  });
  return t / 5.2;
}

export interface SimResult {
  hg: number;
  ag: number;
  pens?: [number, number];
  scorers: Fixture['scorers'];
}

/** Choisit un buteur en favorisant les attaquants et les bons tireurs. */
export function pickScorer(st: CareerState, club: Club, rng: Rng): string | null {
  const ids = club.lineup.filter((id) => st.players[id]?.pos !== 'GK');
  if (ids.length === 0) return null;
  const w = ids.map((id) => {
    const p = st.players[id]!;
    const posW = p.pos === 'ATT' ? 3 : p.pos === 'MID' ? 1.8 : 0.6;
    return posW * (p.attrs.shot / 50);
  });
  const total = w.reduce((a, b) => a + b, 0);
  let r = rng.next() * total;
  for (let i = 0; i < ids.length; i++) {
    r -= w[i]!;
    if (r <= 0) return ids[i]!;
  }
  return ids[ids.length - 1]!;
}

/** Simulation instantanée d'un match (même ordre de grandeur de buts que le moteur réel). */
export function quickSim(st: CareerState, home: Club, away: Club, knockout: boolean, rng: Rng, neutral = false): SimResult {
  const diff = (teamStrength(st, home) - teamStrength(st, away)) / 10;
  const adv = neutral ? 0 : 0.18;
  const lh = clamp(2.3 * Math.pow(1.45, diff) + adv, 0.25, 7);
  const la = clamp(2.3 * Math.pow(1.45, -diff), 0.25, 7);
  const hg = poisson(lh, rng);
  const ag = poisson(la, rng);
  const scorers: Fixture['scorers'] = [];
  const add = (club: Club, n: number): void => {
    for (let i = 0; i < n; i++) {
      const id = pickScorer(st, club, rng);
      if (id) scorers.push({ playerId: id, clubId: club.id, minute: rng.int(1, 90) });
    }
  };
  add(home, hg);
  add(away, ag);
  scorers.sort((a, b) => a.minute - b.minute);
  const res: SimResult = { hg, ag, scorers };
  if (knockout && hg === ag) {
    const ph = clamp(0.5 + diff * 0.06, 0.2, 0.8);
    const a = 3 + rng.int(0, 2);
    res.pens = rng.chance(ph) ? [a, a - 1 - rng.int(0, 1)] : [a - 1 - rng.int(0, 1), a];
  }
  return res;
}
