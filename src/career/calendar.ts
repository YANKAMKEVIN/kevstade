import type { Rng } from '../core/rng';
import { shuffled } from '../core/rng';
import { CUP_NAME, STARS_NAME } from './names';
import type { CalendarEvent, Fixture } from './types';

export const LEAGUE_ROUNDS = 14;
export const CUP_ROUNDS = 5;
export const STARS_ROUNDS = 3;
export const CUP_ROUND_NAMES = ['32es de finale', '16es de finale', 'Quarts de finale', 'Demi-finales', 'Finale'];
export const STARS_ROUND_NAMES = ['Quarts de finale', 'Demi-finales', 'Finale'];

/** Ordre fixe de la saison : championnat entrecoupé des tours de coupe. */
const ORDER = 'L L C L S L L C L L S L C L L C L L S L C L'.split(' ');

export function buildCalendar(): CalendarEvent[] {
  let l = 0;
  let cu = 0;
  let st = 0;
  return ORDER.map((k) => {
    if (k === 'L') {
      l++;
      return { comp: 'league', round: l, label: `Journée ${l}` } as CalendarEvent;
    }
    if (k === 'C') {
      cu++;
      return { comp: 'cup', round: cu, label: `${CUP_NAME} · ${CUP_ROUND_NAMES[cu - 1]}` } as CalendarEvent;
    }
    st++;
    return { comp: 'stars', round: st, label: `${STARS_NAME} · ${STARS_ROUND_NAMES[st - 1]}` } as CalendarEvent;
  });
}

/** Méthode du cercle : chaque club rencontre chaque autre deux fois (aller et retour). */
export function roundRobin(ids: string[], rng: Rng): [string, string][][] {
  const teams = shuffled(ids, rng);
  if (teams.length % 2) throw new Error('nombre de clubs pair requis');
  const n = teams.length;
  const rounds: [string, string][][] = [];
  const arr = teams.slice();
  for (let r = 0; r < n - 1; r++) {
    const pairs: [string, string][] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = arr[i]!;
      const b = arr[n - 1 - i]!;
      pairs.push(r % 2 === 0 ? [a, b] : [b, a]);
    }
    rounds.push(pairs);
    arr.splice(1, 0, arr.pop()!);
  }
  const back = rounds.map((pairs) => pairs.map(([a, b]) => [b, a] as [string, string]));
  return [...rounds, ...back];
}

export function makeFixture(comp: Fixture['comp'], round: number, division: number, home: string, away: string): Fixture {
  return {
    id: `${comp}-${division}-${round}-${home}-${away}`,
    comp,
    round,
    division,
    home,
    away,
    played: false,
    hg: 0,
    ag: 0,
    scorers: [],
  };
}

/** Tirage d'un tour de coupe à partir des qualifiés. */
export function drawCupRound(comp: 'cup' | 'stars', round: number, clubs: string[], rng: Rng): Fixture[] {
  const order = shuffled(clubs, rng);
  const out: Fixture[] = [];
  for (let i = 0; i + 1 < order.length; i += 2) out.push(makeFixture(comp, round, -1, order[i]!, order[i + 1]!));
  return out;
}

/** Vainqueur d'un match de coupe joué. */
export function fixtureWinner(f: Fixture): string | null {
  if (!f.played) return null;
  if (f.hg !== f.ag) return f.hg > f.ag ? f.home : f.away;
  if (f.pens) return f.pens[0] > f.pens[1] ? f.home : f.away;
  return null;
}
