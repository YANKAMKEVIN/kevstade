// Fin de match : titres qui varient, phrase qui nomme la performance, défaite expliquée, suite en dernier.
import { describe, expect, it } from 'vitest';
import { careerNext, DRAW_TITLE, friendlyNext, LOSS_TITLE, performanceLine, reportFromMatch, verdictOf, verdictTitle, WIN_TITLES, type MatchReport } from '../src/game/praise';
import { createMatch, simulateFull } from '../src/match/engine';
import { testTeam } from './helpers';

const goal = (mine: boolean, scorer = mine ? 'Nora Tran' : 'Léo Brun', eclair = false) => ({ mine, scorer, eclair });
const rep = (o: Partial<MatchReport>): MatchReport => ({ gf: 0, ga: 0, pens: null, goals: [], stats: null, opponent: 'AS Les Tanneries', ...o });
const stats = (onTarget: [number, number], possession = 50) => ({ onTarget, shots: [onTarget[0] + 2, onTarget[1] + 2] as [number, number], possession });

describe('titres de fin de match', () => {
  it('8 titres de victoire distincts, qui varient d’un match à l’autre', () => {
    expect(new Set(WIN_TITLES).size).toBe(8);
    const seen = new Set<string>();
    for (let seed = 0; seed < 60; seed++) seen.add(verdictTitle(seed, rep({ gf: 2, ga: 1 })));
    expect(seen.size).toBe(8);
  });
  it('nul et défaite gardent un titre sobre ; les tirs au but décident du verdict', () => {
    expect(verdictTitle(4, rep({ gf: 1, ga: 1 }))).toBe(DRAW_TITLE);
    expect(verdictTitle(4, rep({ gf: 0, ga: 2 }))).toBe(LOSS_TITLE);
    expect(verdictOf(rep({ gf: 1, ga: 1, pens: [4, 3] }))).toBe('victoire');
    expect(verdictOf(rep({ gf: 1, ga: 1, pens: [2, 3] }))).toBe('defaite');
  });
});

describe('la phrase nomme la performance', () => {
  it('victoire : tirs au but, remontée, triplé, sans encaisser, buts Éclair, puis tirs cadrés', () => {
    expect(performanceLine(rep({ gf: 2, ga: 2, pens: [5, 4] }))).toBe('Vainqueur aux tirs au but (5 à 4) : tes nerfs ont tenu.');
    expect(performanceLine(rep({ gf: 3, ga: 2, goals: [goal(false), goal(false), goal(true), goal(true), goal(true, 'Mei Fontaine')] }))).toBe('Mené 0-2, tu as renversé le match.');
    expect(performanceLine(rep({ gf: 3, ga: 0, goals: [goal(true), goal(true), goal(true)] }))).toBe("Triplé de Nora Tran : la défense adverse n'a rien pu faire.");
    expect(performanceLine(rep({ gf: 2, ga: 0, goals: [goal(true), goal(true, 'Mei Fontaine')] }))).toBe('2 buts marqués sans en encaisser un seul.');
    expect(performanceLine(rep({ gf: 2, ga: 1, goals: [goal(true, 'A', true), goal(false), goal(true, 'B')] }))).toBe('1 but Éclair : ta jauge a fait la différence.');
    expect(performanceLine(rep({ gf: 2, ga: 1, goals: [goal(true, 'A'), goal(false), goal(true, 'B')], stats: stats([6, 2]) }))).toBe('6 tirs cadrés contre 2 : tu as été le plus dangereux.');
  });
  it('une large victoire après un but encaissé d’entrée n’est pas une « remontée »', () => {
    const r = rep({ gf: 5, ga: 1, goals: [goal(false), goal(true, 'A'), goal(true, 'B'), goal(true, 'C'), goal(true, 'D'), goal(true, 'E')] });
    expect(performanceLine(r)).not.toContain('renversé');
  });
  it('défaite : courte, elle dit pourquoi', () => {
    expect(performanceLine(rep({ gf: 1, ga: 1, pens: [3, 4] }))).toBe('Battu aux tirs au but (3 à 4), après un match à égalité.');
    expect(performanceLine(rep({ gf: 0, ga: 1, stats: stats([0, 3]) }))).toBe('Aucun tir cadré : approche-toi du but avant de frapper.');
    expect(performanceLine(rep({ gf: 1, ga: 2, stats: stats([3, 2], 31) }))).toBe('AS Les Tanneries a eu le ballon 69 % du temps : enchaîne les passes pour le garder.');
    expect(performanceLine(rep({ gf: 1, ga: 2, stats: stats([2, 5], 55) }))).toBe('AS Les Tanneries a cadré 5 tirs, toi 2 : il a été plus précis.');
    expect(performanceLine(rep({ gf: 1, ga: 3 }))).toBe('3 buts encaissés pour 1 marqué : ta défense a craqué.');
    for (const r of [rep({ gf: 0, ga: 1, stats: stats([0, 3]) }), rep({ gf: 1, ga: 3 })]) expect(performanceLine(r).length).toBeLessThan(90);
  });
  it('nul : les tirs cadrés de chaque camp', () => {
    expect(performanceLine(rep({ gf: 1, ga: 1, stats: stats([4, 1]) }))).toBe('1-1 : 4 tirs cadrés pour toi, 1 pour AS Les Tanneries.');
    expect(performanceLine(rep({ gf: 0, ga: 0 }))).toBe('Points partagés face à AS Les Tanneries.');
  });
});

describe('la suite, affichée en dernier', () => {
  it('match rapide : la carrière pour un nouveau joueur, la revanche après une défaite', () => {
    expect(friendlyNext(false, 'victoire')).toContain('Division 4');
    expect(friendlyNext(true, 'defaite')).toContain('revanche');
    expect(friendlyNext(true, 'victoire')).toContain('carrière reprend');
  });
  it('carrière : le prochain rendez-vous, ou le bilan de fin de saison', () => {
    expect(careerNext('Journée 2 contre FC Quartier Nord')).toBe('Prochain rendez-vous : Journée 2 contre FC Quartier Nord.');
    expect(careerNext(null)).toContain('bilan');
  });
});

describe('rapport tiré du moteur', () => {
  it('reprend le score, les buts et les statistiques du camp humain, sans toucher au match', () => {
    const s = createMatch(testTeam('A'), testTeam('B'), { halfSeconds: 40, seed: 9, humanSide: 0, knockout: false });
    simulateFull(s);
    const before = JSON.stringify(s.score);
    for (const side of [0, 1] as const) {
      const r = reportFromMatch(s, side, 'B');
      expect(r.gf).toBe(s.score[side]);
      expect(r.ga).toBe(s.score[1 - side]);
      expect(r.goals.filter((g) => g.mine).length).toBe(s.goals.filter((g) => g.side === side).length);
      expect(r.stats!.possession).toBeGreaterThanOrEqual(0);
      expect(r.stats!.possession).toBeLessThanOrEqual(100);
      expect(performanceLine(r).length).toBeGreaterThan(10);
    }
    expect(JSON.stringify(s.score)).toBe(before);
  });
});
