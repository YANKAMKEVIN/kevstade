import type { Formation, Mentality, Role, TeamKit } from '../match/types';

export type Attr = 'speed' | 'shot' | 'pass' | 'tackle' | 'keeper' | 'stamina';
export const ATTRS: Attr[] = ['speed', 'shot', 'pass', 'tackle', 'keeper', 'stamina'];
export type Attrs = Record<Attr, number>;

export interface SeasonLine {
  season: number;
  clubId: string;
  apps: number;
  goals: number;
}

export interface Player {
  id: string;
  first: string;
  last: string;
  age: number;
  pos: Role;
  attrs: Attrs;
  /** Plafond de progression (overall maximal visé). */
  potential: number;
  look: { skin: number; hair: number; hairStyle: number };
  number: number;
  clubId: string | null;
  wage: number;
  contract: number;
  injury: number;
  /** Forme 0..1 (moral). */
  form: number;
  /** Index de portrait illustré pour les stars (1..8). */
  star?: number;
  season: { apps: number; goals: number };
  career: SeasonLine[];
  /** Mis sur la liste des transferts par son club. */
  listed: boolean;
}

export interface Crest {
  shape: 'ecu' | 'rond' | 'losange' | 'hexa';
  icon: 'eclair' | 'etoile' | 'couronne' | 'lion' | 'vague' | 'montagne' | 'tour' | 'aile' | 'ancre' | 'soleil' | 'fleche' | 'chene';
  /** Couleur de fond, couleur de l'icône, liseré. */
  colors: [string, string, string];
}

export interface Facilities {
  stadium: number;
  training: number;
  academy: number;
  medical: number;
}

export interface Club {
  id: string;
  name: string;
  short: string;
  city: string;
  kit: TeamKit;
  keeperKit: string;
  crest: Crest;
  /** 0 = Ligue Éclair (D1) … 3 = D4 ; -1 = club continental (Coupe des Étoiles). */
  division: number;
  reputation: number;
  formation: Formation;
  mentality: Mentality;
  squad: string[];
  /** Titulaires choisis (5 identifiants, gardien en premier). */
  lineup: string[];
  facilities: Facilities;
  budget: number;
}

export type CompKind = 'league' | 'cup' | 'stars';

export interface Fixture {
  id: string;
  comp: CompKind;
  /** Journée (championnat) ou tour (coupes). */
  round: number;
  division: number;
  home: string;
  away: string;
  played: boolean;
  hg: number;
  ag: number;
  /** Tirs au but éventuels. */
  pens?: [number, number];
  scorers: { playerId: string; clubId: string; minute: number }[];
}

export interface CalendarEvent {
  comp: CompKind;
  round: number;
  label: string;
}

export interface TableRow {
  clubId: string;
  p: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  pts: number;
  form: string[];
}

export interface Trophy {
  season: number;
  comp: 'league' | 'cup' | 'stars' | 'promotion';
  division: number;
  label: string;
}

export interface SeasonSummary {
  season: number;
  division: number;
  position: number;
  cupRound: string;
  starsRound: string | null;
  topScorer: string;
  topScorerGoals: number;
  champion: string;
  unbeaten: boolean;
}

export interface NewsItem {
  id: number;
  season: number;
  week: number;
  title: string;
  body: string;
  tone: 'info' | 'bonne' | 'mauvaise' | 'offre';
  /** Offre de transfert attachée (achat d'un de nos joueurs). */
  offer?: { playerId: string; fromClub: string; fee: number };
  read: boolean;
}

export type TrainingFocus = 'equilibre' | 'attaque' | 'defense' | 'physique' | 'technique' | 'repos';

export interface Objective {
  id: string;
  label: string;
  /** Type d'objectif mesurable en fin de saison. */
  kind: 'position' | 'cup' | 'goals';
  target: number;
  done: boolean | null;
}

export interface CareerState {
  seed: number;
  rngState: number;
  managerName: string;
  clubId: string;
  season: number;
  /** Index du prochain événement du calendrier. */
  eventIndex: number;
  calendar: CalendarEvent[];
  clubs: Record<string, Club>;
  players: Record<string, Player>;
  fixtures: Fixture[];
  /** Qualifiés pour la Coupe des Étoiles de la saison en cours. */
  starsClubs: string[];
  balance: number;
  /** Confiance du président 0..100. */
  board: number;
  training: TrainingFocus;
  objectives: Objective[];
  trophies: Trophy[];
  history: SeasonSummary[];
  news: NewsItem[];
  nextNewsId: number;
  nextPlayerId: number;
  achievements: string[];
  /** Statistiques cumulées de la carrière. */
  totals: { played: number; won: number; drawn: number; lost: number; gf: number; ga: number; eclairGoals: number; seasons: number };
  /** Saison terminée, en attente du bilan. */
  seasonOver: boolean;
}
