import type { CareerState, Club, Facilities } from './types';

export const MAX_FACILITY = 5;
export const FACILITY_COST = [60_000, 180_000, 450_000, 1_100_000, 2_600_000];
export const STADIUM_CAPACITY = [900, 2_500, 6_000, 14_000, 30_000, 60_000];
export const TICKET_PRICE = [32, 18, 11, 6];
export const SPONSOR = [1_400_000, 450_000, 140_000, 45_000];
export const LEAGUE_PRIZE = [[2_000_000, 1_300_000, 900_000, 600_000, 400_000, 300_000, 200_000, 150_000], [600_000, 450_000, 300_000, 200_000, 150_000, 120_000, 100_000, 80_000], [200_000, 140_000, 100_000, 80_000, 60_000, 50_000, 40_000, 30_000], [70_000, 50_000, 35_000, 25_000, 20_000, 15_000, 12_000, 10_000]];
export const CUP_PRIZE = [10_000, 25_000, 60_000, 150_000, 400_000];
export const STARS_PRIZE = [500_000, 1_200_000, 3_000_000];

export const FACILITY_LABELS: Record<keyof Facilities, { name: string; effect: string }> = {
  stadium: { name: 'Stade', effect: 'Plus de places : plus de recettes à domicile' },
  training: { name: 'Centre d\'entraînement', effect: 'Les joueurs progressent plus vite' },
  academy: { name: 'Centre de formation', effect: 'De meilleurs jeunes chaque saison' },
  medical: { name: 'Centre médical', effect: 'Moins de blessures, guérison plus rapide' },
};

export function facilityCost(level: number): number | null {
  return level >= MAX_FACILITY ? null : FACILITY_COST[level]!;
}

export function upgradeFacility(st: CareerState, key: keyof Facilities): { ok: boolean; reason?: string } {
  const club = st.clubs[st.clubId]!;
  const cost = facilityCost(club.facilities[key]);
  if (cost === null) return { ok: false, reason: 'Niveau maximal atteint' };
  if (st.balance < cost) return { ok: false, reason: 'Fonds insuffisants' };
  st.balance -= cost;
  club.facilities[key]++;
  return { ok: true };
}

/** Recette d'un match à domicile. */
export function gateIncome(club: Club, division: number, attendanceFactor: number): number {
  const cap = STADIUM_CAPACITY[club.facilities.stadium] ?? 900;
  const price = TICKET_PRICE[Math.max(0, Math.min(3, division))]!;
  return Math.round(cap * Math.min(1, attendanceFactor) * price);
}

export function wageBill(st: CareerState, club: Club): number {
  return club.squad.reduce((t, id) => t + (st.players[id]?.wage ?? 0), 0);
}

export function formatMoney(v: number): string {
  const sign = v < 0 ? '−' : '';
  const a = Math.abs(v);
  if (a >= 1_000_000) return `${sign}${(a / 1_000_000).toFixed(a >= 10_000_000 ? 0 : 1).replace('.', ',')} M₵`;
  if (a >= 1_000) return `${sign}${Math.round(a / 1_000)} k₵`;
  return `${sign}${Math.round(a)} ₵`;
}
