import { overall } from './players';
import type { CareerState } from './types';

export interface Achievement {
  id: string;
  name: string;
  desc: string;
  check: (st: CareerState) => boolean;
}

const mine = (st: CareerState) => st.clubs[st.clubId]!;
const has = (st: CareerState, comp: string, division?: number): boolean =>
  st.trophies.some((t) => t.comp === comp && (division === undefined || t.division === division));

/** Succès de carrière : objectifs à long terme qui donnent envie de continuer. */
export const ACHIEVEMENTS: Achievement[] = [
  { id: 'premier-match', name: 'Coup d\'envoi', desc: 'Jouer son premier match', check: (s) => s.totals.played >= 1 },
  { id: 'premiere-victoire', name: 'Premiers trois points', desc: 'Gagner un match', check: (s) => s.totals.won >= 1 },
  { id: 'eclair', name: 'Coup de foudre', desc: 'Marquer un but Éclair', check: (s) => s.totals.eclairGoals >= 1 },
  { id: 'eclair-10', name: 'Orage permanent', desc: 'Marquer 10 buts Éclair', check: (s) => s.totals.eclairGoals >= 10 },
  { id: 'cent-buts', name: 'Centurion', desc: 'Marquer 100 buts en carrière', check: (s) => s.totals.gf >= 100 },
  { id: 'cinquante-victoires', name: 'Machine à gagner', desc: 'Remporter 50 matchs', check: (s) => s.totals.won >= 50 },
  { id: 'montee-d3', name: 'On monte !', desc: 'Monter en Division 3', check: (s) => mine(s).division <= 2 },
  { id: 'montee-d2', name: 'L\'Arène nous attend', desc: 'Monter en Division 2', check: (s) => mine(s).division <= 1 },
  { id: 'montee-d1', name: 'Ligue Éclair', desc: 'Atteindre l\'élite', check: (s) => mine(s).division === 0 },
  { id: 'titre-d4', name: 'Roi du quartier', desc: 'Être champion de Division 4', check: (s) => has(s, 'league', 3) },
  { id: 'titre-d3', name: 'Maître de la ville', desc: 'Être champion de Division 3', check: (s) => has(s, 'league', 2) },
  { id: 'titre-d2', name: 'Seigneur de l\'Arène', desc: 'Être champion de Division 2', check: (s) => has(s, 'league', 1) },
  { id: 'titre-d1', name: 'Champion de la Ligue Éclair', desc: 'Être champion de l\'élite', check: (s) => has(s, 'league', 0) },
  { id: 'coupe', name: 'La Coupe à la maison', desc: 'Gagner la Coupe Nationale', check: (s) => has(s, 'cup') },
  { id: 'etoiles', name: 'Toucher les étoiles', desc: 'Gagner la Coupe des Étoiles', check: (s) => has(s, 'stars') },
  { id: 'doublé', name: 'Le doublé', desc: 'Championnat et Coupe Nationale la même saison', check: (s) => s.trophies.some((t) => t.comp === 'league' && s.trophies.some((u) => u.comp === 'cup' && u.season === t.season)) },
  { id: 'triple', name: 'Le triplé historique', desc: 'Ligue Éclair, Coupe Nationale et Coupe des Étoiles la même saison', check: (s) => s.trophies.some((t) => t.comp === 'stars' && s.trophies.some((u) => u.comp === 'cup' && u.season === t.season) && s.trophies.some((u) => u.comp === 'league' && u.division === 0 && u.season === t.season)) },
  { id: 'invaincu', name: 'Invincibles', desc: 'Finir une saison de championnat sans défaite', check: (s) => s.history.some((h) => h.position === 1 && h.unbeaten) },
  { id: 'star', name: 'Coup médiatique', desc: 'Recruter une des huit stars', check: (s) => mine(s).squad.some((id) => s.players[id]?.star) },
  { id: 'quatre-stars', name: 'Galaxie', desc: 'Avoir quatre stars dans l\'effectif', check: (s) => mine(s).squad.filter((id) => s.players[id]?.star).length >= 4 },
  { id: 'formation', name: 'Fait maison', desc: 'Avoir un joueur formé au club noté 80 ou plus', check: (s) => mine(s).squad.some((id) => { const p = s.players[id]; return !!p && p.career.length > 0 && p.career.every((c) => c.clubId === s.clubId) && overall(p) >= 80; }) },
  { id: 'stade-max', name: 'Cathédrale', desc: 'Stade au niveau maximal', check: (s) => mine(s).facilities.stadium >= 5 },
  { id: 'millionnaire', name: 'Coffre-fort', desc: 'Avoir 10 M₵ en caisse', check: (s) => s.balance >= 10_000_000 },
  { id: 'dix-saisons', name: 'Une vie de club', desc: 'Jouer dix saisons', check: (s) => s.totals.seasons >= 10 },
];

/** Renvoie les nouveaux succès débloqués (et les enregistre). */
export function checkAchievements(st: CareerState): string[] {
  const fresh: string[] = [];
  for (const a of ACHIEVEMENTS) {
    if (!st.achievements.includes(a.id) && a.check(st)) {
      st.achievements.push(a.id);
      fresh.push(a.id);
    }
  }
  return fresh;
}
