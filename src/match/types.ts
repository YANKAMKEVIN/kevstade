import type { V2 } from '../core/vec';

export type Side = 0 | 1;
export type Role = 'GK' | 'DEF' | 'MID' | 'ATT';

/** Caractéristiques d'un joueur utiles au moteur de match (0–100). */
export interface MatchStats {
  speed: number;
  shot: number;
  pass: number;
  tackle: number;
  keeper: number;
  stamina: number;
}

export interface MatchPlayerSetup {
  id: string;
  name: string;
  number: number;
  role: Role;
  stats: MatchStats;
  /** Teint de peau et coiffure pour le rendu (indices de palette). */
  look: { skin: number; hair: number; hairStyle: number };
}

export interface TeamKit {
  primary: string;
  secondary: string;
  pattern: 'uni' | 'rayures' | 'moitie' | 'bande' | 'epaules';
}

export type Formation = '2-1-1' | '1-2-1' | '1-1-2' | '2-2';
export type Mentality = 'defensive' | 'equilibree' | 'offensive';

export interface TeamSetup {
  id: string;
  name: string;
  short: string;
  kit: TeamKit;
  keeperKit: string;
  formation: Formation;
  mentality: Mentality;
  /** Joueurs sur le terrain : index 0 = gardien. */
  players: MatchPlayerSetup[];
  /** 0..1 : précision et vivacité de l'IA. */
  aiSkill: number;
}

export interface Ball {
  pos: V2;
  z: number;
  vel: V2;
  vz: number;
  spin: number;
  ownerId: number;
  /** Dernier joueur à avoir touché le ballon. */
  lastTouch: number;
  lastTouchSide: Side;
  /** Le tir en cours est un tir Éclair. */
  eclair: boolean;
  /** Le tir est cadré et part vers le but adverse (pour les gardiens). */
  shotOnTarget: boolean;
}

export type PlayerAction = 'none' | 'tackle' | 'dive' | 'stunned' | 'celebrate' | 'kick';

export interface MatchPlayer {
  idx: number;
  side: Side;
  setup: MatchPlayerSetup;
  pos: V2;
  vel: V2;
  facing: number;
  action: PlayerAction;
  actionTime: number;
  actionDir: V2;
  kickCooldown: number;
  energy: number;
  charge: number;
  charging: boolean;
  runPhase: number;
  /** Position cible calculée par l'IA (pour le débogage et les tests). */
  target: V2;
  /** Le joueur a demandé un sprint à cette image (décision de l'IA ou de l'humain). */
  sprinting: boolean;
}

/** Entrée d'un joueur humain pour une image. */
export interface PadInput {
  mx: number;
  my: number;
  /** Bouton tir / tacle (maintenu). */
  shoot: boolean;
  /** Bouton passe / changement de joueur (maintenu). */
  pass: boolean;
  /** Bouton passe en profondeur / lob (maintenu). */
  lob: boolean;
  sprint: boolean;
}

export const NO_INPUT: PadInput = { mx: 0, my: 0, shoot: false, pass: false, lob: false, sprint: false };

export type Phase = 'kickoff' | 'play' | 'goal' | 'halftime' | 'fulltime';

export type MatchEvent =
  | { type: 'whistle'; kind: 'start' | 'half' | 'end' }
  | { type: 'kick'; power: number; eclair: boolean }
  | { type: 'pass' }
  | { type: 'goal'; side: Side; scorer: number; minute: number; eclair: boolean }
  | { type: 'save'; side: Side; keeper: number }
  | { type: 'post' }
  | { type: 'wall'; power: number }
  | { type: 'tackle'; success: boolean; side: Side }
  | { type: 'eclair-ready'; side: Side };

export interface GoalRecord {
  side: Side;
  scorer: number;
  scorerName: string;
  minute: number;
  eclair: boolean;
}

export interface TeamStats {
  shots: number;
  onTarget: number;
  passes: number;
  tackles: number;
  possessionTime: number;
  saves: number;
}

export interface MatchConfig {
  /** Durée réelle d'une mi-temps, en secondes de jeu simulé. */
  halfSeconds: number;
  seed: number;
  /** Camp contrôlé par l'humain (null : IA contre IA). */
  humanSide: Side | null;
  /** Match à élimination : prolongation par but en or puis tirs au but. */
  knockout: boolean;
}

export interface MatchState {
  config: MatchConfig;
  teams: [TeamSetup, TeamSetup];
  players: MatchPlayer[];
  ball: Ball;
  phase: Phase;
  phaseTime: number;
  half: 1 | 2 | 3;
  clock: number;
  score: [number, number];
  goals: GoalRecord[];
  stats: [TeamStats, TeamStats];
  eclair: [number, number];
  /** Camp qui donne le coup d'envoi suivant. */
  kickoffSide: Side;
  /** Joueur contrôlé par l'humain. */
  controlled: number;
  events: MatchEvent[];
  /** Second tampon d'événements (échangé avec `events` à chaque pas, pour ne rien allouer). */
  eventsSpare?: MatchEvent[];
  rngState: number;
  tick: number;
  /** Tirs au but décisifs (si élimination directe et égalité). */
  shootout: [number, number] | null;
  /** Entrées de l'image précédente (détection des appuis). */
  prevInput: PadInput;
  /** Le gardien a déjà tenté l'arrêt sur ce tir. */
  keeperTried: [boolean, boolean];
  /** Prochaine décision de l'IA par joueur (temps de réaction). */
  aiTimer: number[];
}
