import { FORMATIONS } from '../match/geometry';
import type { TeamSetup } from '../match/types';
import { toMatchSetup } from './players';
import { autoLineup } from './world';
import type { CareerState, Club } from './types';

/** Construit l'équipe de match d'un club (titulaires dans l'ordre de la formation). */
export function clubTeamSetup(st: CareerState, club: Club): TeamSetup {
  if (club.lineup.length < 5) autoLineup(st, club);
  const roles = FORMATIONS[club.formation].roles;
  const players = club.lineup.slice(0, 5).map((id, i) => toMatchSetup(st.players[id]!, roles[i]));
  const avg = players.reduce((t, p) => t + (p.stats.pass + p.stats.speed + p.stats.tackle) / 3, 0) / players.length;
  return {
    id: club.id,
    name: club.name,
    short: club.short,
    kit: club.kit,
    keeperKit: club.keeperKit,
    formation: club.formation,
    mentality: club.mentality,
    players,
    aiSkill: Math.min(1, Math.max(0.2, (avg - 25) / 65)),
  };
}

/** Le club du joueur joue-t-il à domicile ? (sinon les maillots peuvent se ressembler) */
const hex = (c: string): number[] => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
export const colorDist = (x: string, y: string): number => {
  const [r1, g1, b1] = hex(x);
  const [r2, g2, b2] = hex(y);
  return Math.hypot(r1! - r2!, g1! - g2!, b1! - b2!);
};

export function kitClash(a: Club, b: Club): boolean {
  const d = colorDist;
  return d(a.kit.primary, b.kit.primary) < 170 || (d(a.kit.primary, b.kit.secondary) < 90 && b.kit.pattern !== 'uni');
}

/** Équipe à l'extérieur : maillot alternatif si les couleurs se confondent. */
export function awayKit(setup: TeamSetup, clash: boolean, against = '#ffd400'): TeamSetup {
  if (!clash) return setup;
  const options = [setup.kit.secondary, '#f5efe0', '#111827', '#19d3c5', '#7c3aed'];
  const primary = options.find((c) => colorDist(c, against) > 170) ?? '#f5efe0';
  const secondary = colorDist(setup.kit.primary, primary) > 120 ? setup.kit.primary : '#0b1230';
  return { ...setup, kit: { primary, secondary, pattern: 'uni' } };
}
