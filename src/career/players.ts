import type { Rng } from '../core/rng';
import { clamp } from '../core/vec';
import type { MatchPlayerSetup, Role } from '../match/types';
import { FIRST_NAMES, LAST_NAMES } from './names';
import { ATTRS, type Attr, type Attrs, type Player, type TrainingFocus } from './types';

/** Poids de chaque caractéristique dans la note globale, par poste. */
export const WEIGHTS: Record<Role, Partial<Record<Attr, number>>> = {
  GK: { keeper: 0.75, pass: 0.1, speed: 0.1, stamina: 0.05 },
  DEF: { tackle: 0.45, speed: 0.2, pass: 0.2, stamina: 0.15 },
  MID: { pass: 0.4, speed: 0.2, shot: 0.15, tackle: 0.15, stamina: 0.1 },
  ATT: { shot: 0.45, speed: 0.3, pass: 0.15, stamina: 0.1 },
};

export function overall(p: Pick<Player, 'pos' | 'attrs'>): number {
  const w = WEIGHTS[p.pos];
  let t = 0;
  for (const a of ATTRS) t += (w[a] ?? 0) * p.attrs[a];
  return Math.round(t);
}

/** Génère des caractéristiques centrées sur un niveau, orientées par le poste. */
export function rollAttrs(pos: Role, level: number, rng: Rng): Attrs {
  const w = WEIGHTS[pos];
  const a = {} as Attrs;
  for (const k of ATTRS) {
    const weight = w[k] ?? 0;
    const base = weight > 0 ? level + (weight - 0.2) * 12 : level * (k === 'keeper' ? 0.3 : 0.75);
    a[k] = Math.round(clamp(base + rng.range(-7, 7), 15, 99));
  }
  return a;
}

export function playerName(p: Pick<Player, 'first' | 'last'>): string {
  return `${p.first.charAt(0)}. ${p.last}`;
}
export const fullName = (p: Pick<Player, 'first' | 'last'>): string => `${p.first} ${p.last}`;

/** Valeur marchande (crédits) selon la note, l'âge et le potentiel. */
export function marketValue(p: Pick<Player, 'pos' | 'attrs' | 'age' | 'potential'>): number {
  const ovr = overall(p);
  const youth = p.age < 24 ? (p.potential - ovr) * 0.6 : 0;
  const ageMul = p.age <= 21 ? 1.25 : p.age <= 27 ? 1.1 : p.age <= 30 ? 0.9 : p.age <= 33 ? 0.6 : 0.35;
  const eff = ovr + youth;
  const v = Math.pow(Math.max(0, eff - 30) / 10, 3.1) * 9000 * ageMul;
  return Math.max(5000, Math.round(v / 1000) * 1000);
}

/** Salaire par match joué au calendrier. */
export function fairWage(p: Pick<Player, 'pos' | 'attrs' | 'age' | 'potential'>): number {
  const ovr = overall(p);
  return Math.max(300, Math.round((Math.pow(Math.max(0, ovr - 30) / 10, 2.6) * 140) / 50) * 50);
}

export interface NewPlayerOpts {
  id: string;
  pos: Role;
  level: number;
  age: number;
  clubId: string | null;
  number: number;
  potentialBonus?: number;
}

export function generatePlayer(rng: Rng, o: NewPlayerOpts): Player {
  const attrs = rollAttrs(o.pos, o.level, rng);
  const youth = Math.max(0, 25 - o.age);
  const base: Pick<Player, 'pos' | 'attrs'> = { pos: o.pos, attrs };
  const ovr = overall(base);
  const potential = Math.round(clamp(ovr + youth * rng.range(1, 3.2) + (o.potentialBonus ?? 0) + rng.range(0, 4), ovr, 96));
  const p: Player = {
    id: o.id,
    first: rng.pick(FIRST_NAMES),
    last: rng.pick(LAST_NAMES),
    age: o.age,
    pos: o.pos,
    attrs,
    potential,
    look: { skin: rng.int(0, 5), hair: rng.int(0, 5), hairStyle: rng.int(0, 4) },
    number: o.number,
    clubId: o.clubId,
    wage: 0,
    contract: rng.int(1, 4),
    injury: 0,
    form: 0.6,
    season: { apps: 0, goals: 0 },
    career: [],
    listed: false,
  };
  p.wage = fairWage(p);
  return p;
}

/** Conversion en joueur de match. */
export function toMatchSetup(p: Player, role?: Role): MatchPlayerSetup {
  const formBoost = (p.form - 0.5) * 6;
  const s = (v: number): number => clamp(Math.round(v + formBoost), 10, 99);
  return {
    id: p.id,
    name: p.last,
    number: p.number,
    role: role ?? p.pos,
    stats: {
      speed: s(p.attrs.speed),
      shot: s(p.attrs.shot),
      pass: s(p.attrs.pass),
      tackle: s(p.attrs.tackle),
      keeper: s(p.attrs.keeper),
      stamina: s(p.attrs.stamina),
    },
    look: p.look,
  };
}

const FOCUS: Record<TrainingFocus, Partial<Record<Attr, number>>> = {
  equilibre: {},
  attaque: { shot: 1.8, speed: 1.2 },
  defense: { tackle: 1.8, keeper: 1.4 },
  physique: { stamina: 1.8, speed: 1.5 },
  technique: { pass: 1.8, shot: 1.2 },
  repos: {},
};

/**
 * Progression hebdomadaire : les jeunes sous leur potentiel progressent,
 * accélérés par le centre d'entraînement et le temps de jeu ; les anciens déclinent.
 */
export function trainPlayer(p: Player, focus: TrainingFocus, trainingLevel: number, played: boolean, rng: Rng): number {
  if (p.injury > 0 || focus === 'repos') {
    if (focus === 'repos') p.form = clamp(p.form + 0.05, 0, 1);
    return 0;
  }
  const ovr = overall(p);
  const room = p.potential - ovr;
  let gained = 0;
  if (room > 0) {
    const ageF = p.age <= 20 ? 1.4 : p.age <= 24 ? 1.0 : p.age <= 28 ? 0.5 : 0.2;
    const chance = clamp(0.1 + room * 0.025, 0, 0.6) * ageF * (1 + trainingLevel * 0.18) * (played ? 1.3 : 0.9);
    const w = { ...WEIGHTS[p.pos] };
    for (const [k, m] of Object.entries(FOCUS[focus])) w[k as Attr] = (w[k as Attr] ?? 0.05) * (m ?? 1) + 0.05;
    for (const a of ATTRS) {
      const weight = w[a] ?? 0.03;
      if (rng.next() < chance * weight * 2.2) {
        p.attrs[a] = Math.min(99, p.attrs[a] + 1);
        gained++;
      }
    }
  }
  return gained;
}

/** Vieillissement de fin de saison. Renvoie vrai si le joueur prend sa retraite. */
export function agePlayer(p: Player, rng: Rng): boolean {
  p.age++;
  if (p.age >= 30) {
    const decline = p.age >= 33 ? 3 : 1.5;
    for (const a of ATTRS) {
      const loss = a === 'speed' || a === 'stamina' ? decline * 1.4 : decline * 0.7;
      p.attrs[a] = Math.max(10, Math.round(p.attrs[a] - rng.range(0, loss)));
    }
  }
  if (p.age >= 34 && rng.chance(0.3 + (p.age - 34) * 0.2)) return true;
  return p.age >= 38;
}
