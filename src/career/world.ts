import { createRng, type Rng } from '../core/rng';
import { FORMATION_IDS, FORMATIONS } from '../match/geometry';
import type { Role } from '../match/types';
import { buildCalendar, drawCupRound, makeFixture, roundRobin } from './calendar';
import { CONTINENTAL_CLUBS, NATIONAL_CLUBS, STARS, type ClubDef } from './names';
import { generatePlayer, overall } from './players';
import type { CareerState, Club, Fixture, Player } from './types';

/** Niveau moyen des effectifs par division (0 = élite). */
export const DIVISION_LEVEL = [70, 60, 51, 43];
export const CONTINENTAL_LEVEL = 79;
const SQUAD_SHAPE: Role[] = ['GK', 'GK', 'DEF', 'DEF', 'DEF', 'MID', 'MID', 'MID', 'ATT', 'ATT'];

export function slug(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function makeClub(def: ClubDef, division: number, rng: Rng): Club {
  const formation = rng.pick(FORMATION_IDS);
  return {
    id: slug(def.name),
    name: def.name,
    short: def.short,
    city: def.city,
    kit: { ...def.kit },
    keeperKit: def.keeper,
    crest: { ...def.crest, colors: [...def.crest.colors] as [string, string, string] },
    division,
    reputation: division < 0 ? 95 : 80 - division * 18 + rng.int(-4, 4),
    formation,
    mentality: rng.pick(['defensive', 'equilibree', 'equilibree', 'offensive'] as const),
    squad: [],
    lineup: [],
    facilities: division < 0 ? { stadium: 5, training: 5, academy: 5, medical: 5 } : { stadium: 4 - division, training: Math.max(0, 3 - division), academy: Math.max(0, 3 - division), medical: Math.max(0, 3 - division) },
    budget: division < 0 ? 5_000_000 : [2_500_000, 900_000, 300_000, 90_000][division]!,
  };
}

export function newPlayerId(st: CareerState): string {
  return `j${st.nextPlayerId++}`;
}

/** Remplit l'effectif d'un club avec des joueurs générés autour d'un niveau. */
export function fillSquad(st: CareerState, club: Club, level: number, rng: Rng): void {
  SQUAD_SHAPE.forEach((pos, i) => {
    const age = rng.int(18, 33);
    const p = generatePlayer(rng, { id: newPlayerId(st), pos, level: level + rng.range(-5, 5) - (i === 1 ? 6 : 0), age, clubId: club.id, number: i === 0 ? 1 : i === 1 ? 16 : i + 1 });
    st.players[p.id] = p;
    club.squad.push(p.id);
  });
  autoLineup(st, club);
}

/** Choisit les cinq meilleurs titulaires pour la formation du club. */
export function autoLineup(st: CareerState, club: Club): void {
  const roles = FORMATIONS[club.formation].roles;
  const avail = club.squad.map((id) => st.players[id]!).filter((p) => p.injury === 0);
  const pool = avail.length >= 5 ? avail : club.squad.map((id) => st.players[id]!);
  const chosen: string[] = [];
  for (const role of roles) {
    const cands = pool
      .filter((p) => !chosen.includes(p.id))
      .map((p) => ({ p, score: overall({ pos: role, attrs: p.attrs }) + (p.pos === role ? 4 : 0) }))
      .sort((a, b) => b.score - a.score);
    const best = cands[0];
    if (best) chosen.push(best.p.id);
  }
  club.lineup = chosen;
}

export function clubsInDivision(st: CareerState, division: number): Club[] {
  return Object.values(st.clubs).filter((c) => c.division === division);
}

/** Génère les rencontres de championnat de toutes les divisions et le premier tour des coupes. */
export function scheduleSeason(st: CareerState): void {
  const rng = createRng(st.seed + st.season * 7919);
  const fixtures: Fixture[] = [];
  for (let d = 0; d < 4; d++) {
    const ids = clubsInDivision(st, d).map((c) => c.id);
    roundRobin(ids, rng).forEach((pairs, r) => {
      for (const [h, a] of pairs) fixtures.push(makeFixture('league', r + 1, d, h, a));
    });
  }
  const national = Object.values(st.clubs).filter((c) => c.division >= 0).map((c) => c.id);
  fixtures.push(...drawCupRound('cup', 1, national, rng));
  fixtures.push(...drawCupRound('stars', 1, st.starsClubs, rng));
  st.fixtures = fixtures;
  st.calendar = buildCalendar();
  st.eventIndex = 0;
}

export interface NewCareerOpts {
  seed: number;
  managerName: string;
  /** Club choisi parmi ceux de la division 4. */
  clubId: string;
}

export function createCareer(o: NewCareerOpts): CareerState {
  const rng = createRng(o.seed);
  const st: CareerState = {
    seed: o.seed,
    rngState: rng.state(),
    managerName: o.managerName,
    clubId: o.clubId,
    season: 1,
    eventIndex: 0,
    calendar: [],
    clubs: {},
    players: {},
    fixtures: [],
    starsClubs: [],
    balance: 150_000,
    board: 60,
    training: 'equilibre',
    objectives: [],
    trophies: [],
    history: [],
    news: [],
    nextNewsId: 1,
    nextPlayerId: 1,
    achievements: [],
    totals: { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, eclairGoals: 0, seasons: 0 },
    seasonOver: false,
  };
  NATIONAL_CLUBS.forEach((def, i) => {
    const club = makeClub(def, Math.floor(i / 8), rng);
    st.clubs[club.id] = club;
    fillSquad(st, club, DIVISION_LEVEL[club.division]!, rng);
  });
  CONTINENTAL_CLUBS.forEach((def) => {
    const club = makeClub(def, -1, rng);
    st.clubs[club.id] = club;
    fillSquad(st, club, CONTINENTAL_LEVEL + rng.range(-3, 3), rng);
  });
  if (!st.clubs[o.clubId] || st.clubs[o.clubId]!.division !== 3) throw new Error(`club de départ invalide : ${o.clubId}`);
  // Le club du joueur part un cran sous la moyenne de la D4 : la remontée se mérite.
  const mine = st.clubs[o.clubId]!;
  for (const id of mine.squad) {
    const p = st.players[id]!;
    if (p.age > 24) p.age = rng.int(19, 24);
    p.potential = Math.max(p.potential, overall(p) + rng.int(4, 14));
  }
  // Quelques agents libres de tous niveaux pour animer le marché dès la première saison.
  const roles: Role[] = ['GK', 'DEF', 'DEF', 'MID', 'MID', 'ATT', 'ATT'];
  for (let i = 0; i < 24; i++) {
    const p = generatePlayer(rng, { id: newPlayerId(st), pos: roles[i % roles.length]!, level: rng.range(36, 64), age: rng.int(18, 33), clubId: null, number: 20 });
    st.players[p.id] = p;
  }
  st.starsClubs = pickStarsClubs(st, rng);
  spawnStar(st, 7, rng);
  scheduleSeason(st);
  st.rngState = rng.state();
  return st;
}

/** Qualifiés : 4 meilleurs clubs de la Ligue Éclair (classement ou réputation) + 4 clubs continentaux. */
export function pickStarsClubs(st: CareerState, rng: Rng, top?: string[]): string[] {
  const d1 = top ?? clubsInDivision(st, 0).sort((a, b) => b.reputation - a.reputation).map((c) => c.id);
  const cont = Object.values(st.clubs).filter((c) => c.division < 0).map((c) => c.id);
  const picked = cont.sort(() => rng.next() - 0.5).slice(0, 4);
  return [...d1.slice(0, 4), ...picked];
}

/** Crée une star illustrée et la place sur le marché (agent libre). */
export function spawnStar(st: CareerState, index: number, rng: Rng): Player {
  const def = STARS[index]!;
  const p = generatePlayer(rng, { id: newPlayerId(st), pos: def.pos, level: def.level, age: def.age, clubId: null, number: 10, potentialBonus: def.age < 21 ? 18 : 0 });
  p.first = def.first;
  p.last = def.last;
  p.star = index + 1;
  p.listed = true;
  st.players[p.id] = p;
  return p;
}

export const myClub = (st: CareerState): Club => st.clubs[st.clubId]!;
