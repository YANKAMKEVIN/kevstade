import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, checkAchievements } from '../src/career/achievements';
import { LEAGUE_ROUNDS, buildCalendar, drawCupRound, makeFixture, roundRobin } from '../src/career/calendar';
import { gateIncome, wageBill } from '../src/career/finance';
import { agePlayer, generatePlayer, overall, rollAttrs, toMatchSetup, trainPlayer } from '../src/career/players';
import { setObjectives } from '../src/career/season';
import { createCareer, myClub } from '../src/career/world';
import { createRng } from '../src/core/rng';
import { ATTRS, type Player } from '../src/career/types';

const young = (seed = 1, level = 45): Player => {
  const p = generatePlayer(createRng(seed), { id: 'p1', pos: 'MID', level, age: 18, clubId: 'x', number: 8, potentialBonus: 20 });
  p.potential = Math.max(p.potential, overall(p) + 20);
  return p;
};

describe('progression des joueurs', () => {
  it('rollAttrs : caractéristiques bornées et orientées par le poste', () => {
    const rng = createRng(3);
    for (const pos of ['GK', 'DEF', 'MID', 'ATT'] as const) {
      for (let i = 0; i < 20; i++) {
        const a = rollAttrs(pos, 60, rng);
        for (const k of ATTRS) {
          expect(a[k]).toBeGreaterThanOrEqual(15);
          expect(a[k]).toBeLessThanOrEqual(99);
        }
        if (pos !== 'GK') expect(a.keeper).toBeLessThan(40);
      }
    }
    const gk = rollAttrs('GK', 60, createRng(1));
    expect(gk.keeper).toBeGreaterThan(gk.shot);
  });

  it('generatePlayer : potentiel ≥ note, salaire et contrat valides', () => {
    const rng = createRng(5);
    for (let i = 0; i < 50; i++) {
      const p = generatePlayer(rng, { id: `g${i}`, pos: 'ATT', level: 40 + i, age: 16 + (i % 18), clubId: null, number: 9 });
      expect(p.potential).toBeGreaterThanOrEqual(overall(p));
      expect(p.potential).toBeLessThanOrEqual(96);
      expect(p.wage).toBeGreaterThanOrEqual(300);
      expect(p.contract).toBeGreaterThanOrEqual(1);
      expect(p.contract).toBeLessThanOrEqual(4);
    }
  });

  it('une saison d’entraînement fait progresser un jeune sans dépasser 99', () => {
    const p = young();
    const start = overall(p);
    const rng = createRng(7);
    for (let w = 0; w < 22; w++) trainPlayer(p, 'equilibre', 2, true, rng);
    expect(overall(p)).toBeGreaterThan(start);
    for (const a of ATTRS) expect(p.attrs[a]).toBeLessThanOrEqual(99);
  });

  it('jouer les matchs et un meilleur centre d’entraînement accélèrent la progression', () => {
    const gain = (lvl: number, played: boolean): number => {
      let total = 0;
      for (let seed = 1; seed <= 40; seed++) {
        const p = young(seed);
        const rng = createRng(seed * 31);
        for (let w = 0; w < 10; w++) total += trainPlayer(p, 'equilibre', lvl, played, rng);
      }
      return total;
    };
    expect(gain(5, true)).toBeGreaterThan(gain(0, true));
    expect(gain(2, true)).toBeGreaterThan(gain(2, false));
  });

  it('l’axe d’entraînement oriente les gains (attaque → tir)', () => {
    let shotA = 0;
    let shotD = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const a = young(seed);
      const d = young(seed);
      const s0 = a.attrs.shot;
      const r1 = createRng(seed);
      const r2 = createRng(seed);
      for (let w = 0; w < 15; w++) {
        trainPlayer(a, 'attaque', 2, true, r1);
        trainPlayer(d, 'defense', 2, true, r2);
      }
      shotA += a.attrs.shot - s0;
      shotD += d.attrs.shot - s0;
    }
    expect(shotA).toBeGreaterThan(shotD);
  });

  it('un joueur blessé ou au repos ne progresse pas ; le repos remonte la forme', () => {
    const p = young();
    const before = { ...p.attrs };
    p.injury = 2;
    expect(trainPlayer(p, 'attaque', 5, true, createRng(1))).toBe(0);
    expect(p.attrs).toEqual(before);
    p.injury = 0;
    p.form = 0.5;
    expect(trainPlayer(p, 'repos', 5, true, createRng(1))).toBe(0);
    expect(p.form).toBeCloseTo(0.55);
  });

  it('un joueur à son potentiel ne progresse plus', () => {
    const p = young();
    p.potential = overall(p);
    const rng = createRng(2);
    let g = 0;
    for (let w = 0; w < 30; w++) g += trainPlayer(p, 'equilibre', 5, true, rng);
    expect(g).toBe(0);
  });

  it('vieillissement : déclin après 30 ans, plancher à 10, retraite obligatoire à 38', () => {
    const p = young();
    p.age = 32;
    const before = overall(p);
    agePlayer(p, createRng(4));
    expect(p.age).toBe(33);
    expect(overall(p)).toBeLessThanOrEqual(before);
    for (const a of ATTRS) p.attrs[a] = 10;
    agePlayer(p, createRng(4));
    for (const a of ATTRS) expect(p.attrs[a]).toBe(10);
    p.age = 37;
    expect(agePlayer(p, createRng(1))).toBe(true);
  });

  it('un jeune ne prend jamais sa retraite et ne décline pas', () => {
    const p = young();
    const before = { ...p.attrs };
    for (let s = 0; s < 5; s++) expect(agePlayer(p, createRng(s))).toBe(false);
    expect(p.attrs).toEqual(before);
    expect(p.age).toBe(23);
  });

  it('toMatchSetup : la forme influence légèrement les stats, toujours bornées', () => {
    const p = young();
    p.form = 1;
    const hi = toMatchSetup(p).stats.pass;
    p.form = 0.1;
    const lo = toMatchSetup(p).stats.pass;
    expect(hi).toBeGreaterThan(lo);
    expect(toMatchSetup(p, 'ATT').role).toBe('ATT');
  });
});

describe('calendrier', () => {
  it('l’ordre de la saison alterne championnat et coupes, numéros consécutifs', () => {
    const cal = buildCalendar();
    for (const comp of ['league', 'cup', 'stars'] as const) {
      const rounds = cal.filter((e) => e.comp === comp).map((e) => e.round);
      expect(rounds).toEqual(rounds.map((_, i) => i + 1));
    }
    expect(cal[0]!.comp).toBe('league');
    expect(cal.at(-1)!.comp).toBe('league');
    expect(cal.every((e) => e.label.length > 0)).toBe(true);
  });

  it('roundRobin : chaque club joue une fois par journée, 7 fois à domicile', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const rounds = roundRobin(ids, createRng(1));
    expect(rounds).toHaveLength(LEAGUE_ROUNDS);
    for (const r of rounds) {
      const seen = r.flat();
      expect(new Set(seen).size).toBe(8);
    }
    for (const id of ids) {
      const home = rounds.flat().filter(([h]) => h === id).length;
      expect(home).toBe(7);
    }
  });

  it('roundRobin est déterministe pour une graine', () => {
    const ids = ['a', 'b', 'c', 'd'];
    expect(roundRobin(ids, createRng(9))).toEqual(roundRobin(ids, createRng(9)));
  });

  it('drawCupRound : appariements disjoints, nombre impair → un club exempté', () => {
    const f = drawCupRound('cup', 1, ['a', 'b', 'c', 'd', 'e', 'f'], createRng(2));
    expect(f).toHaveLength(3);
    expect(new Set(f.flatMap((x) => [x.home, x.away])).size).toBe(6);
    expect(f.every((x) => x.division === -1 && x.round === 1 && !x.played)).toBe(true);
    expect(drawCupRound('cup', 2, ['a', 'b', 'c'], createRng(2))).toHaveLength(1);
  });

  it('makeFixture : identifiant unique et lisible', () => {
    const f = makeFixture('league', 3, 2, 'h', 'a');
    expect(f.id).toBe('league-2-3-h-a');
    expect(f.scorers).toEqual([]);
  });

  it('chaque saison a un calendrier sans doublon d’identifiant', () => {
    const st = createCareer({ seed: 2, managerName: 'x', clubId: 'fc-quartier-nord' });
    const ids = st.fixtures.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('finances et succès', () => {
  it('la recette dépend du stade, de la division et de l’affluence (plafonnée à 100 %)', () => {
    const st = createCareer({ seed: 2, managerName: 'x', clubId: 'fc-quartier-nord' });
    const me = myClub(st);
    const base = gateIncome(me, 3, 0.5);
    expect(gateIncome(me, 3, 1)).toBeGreaterThan(base);
    expect(gateIncome(me, 3, 5)).toBe(gateIncome(me, 3, 1));
    expect(gateIncome(me, 0, 0.5)).toBeGreaterThan(base);
    me.facilities.stadium++;
    expect(gateIncome(me, 3, 0.5)).toBeGreaterThan(base);
  });

  it('la masse salariale est la somme des salaires de l’effectif', () => {
    const st = createCareer({ seed: 2, managerName: 'x', clubId: 'fc-quartier-nord' });
    const me = myClub(st);
    expect(wageBill(st, me)).toBe(me.squad.reduce((t, id) => t + st.players[id]!.wage, 0));
  });

  it('les succès ne se débloquent qu’une fois, avec des identifiants uniques', () => {
    const st = createCareer({ seed: 2, managerName: 'x', clubId: 'fc-quartier-nord' });
    setObjectives(st);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    expect(checkAchievements(st)).toEqual([]);
    st.totals.played = 1;
    st.totals.won = 1;
    expect(checkAchievements(st).sort()).toEqual(['premier-match', 'premiere-victoire']);
    expect(checkAchievements(st)).toEqual([]);
    st.balance = 10_000_000;
    expect(checkAchievements(st)).toEqual(['millionnaire']);
  });

  it('objectifs : un club de D4 vise la montée et un tour de coupe atteignable', () => {
    const st = createCareer({ seed: 2, managerName: 'x', clubId: 'fc-quartier-nord' });
    setObjectives(st);
    const pos = st.objectives.find((o) => o.kind === 'position')!;
    const cup = st.objectives.find((o) => o.kind === 'cup')!;
    expect(pos.target).toBeGreaterThanOrEqual(1);
    expect(pos.target).toBeLessThanOrEqual(4);
    expect(cup.target).toBe(2);
    expect(st.objectives.every((o) => o.done === null)).toBe(true);
  });
});
