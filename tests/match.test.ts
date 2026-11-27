import { describe, expect, it } from 'vitest';
import { GOAL_HALF, HALF_L, HALF_W, PHYS } from '../src/match/constants';
import { createMatch, matchMinute, matchWinner, resetKickoff, runShootout, simulateFull, stepMatch } from '../src/match/engine';
import { FORMATIONS, FORMATION_IDS, attackDir, oppGoal, spotToWorld } from '../src/match/geometry';
import { NO_INPUT, type MatchConfig, type PadInput } from '../src/match/types';
import { testTeam } from './helpers';

const cfg = (o: Partial<MatchConfig> = {}): MatchConfig => ({ halfSeconds: 60, seed: 1, humanSide: null, knockout: false, ...o });

describe('géométrie', () => {
  it('chaque formation a 5 postes dont un gardien en premier', () => {
    for (const f of FORMATION_IDS) {
      expect(FORMATIONS[f].roles).toHaveLength(5);
      expect(FORMATIONS[f].roles[0]).toBe('GK');
      expect(FORMATIONS[f].spots).toHaveLength(5);
    }
  });
  it('les camps attaquent en sens opposés', () => {
    expect(attackDir(0)).toBe(1);
    expect(attackDir(1)).toBe(-1);
    expect(oppGoal(0).x).toBe(HALF_L);
    expect(spotToWorld({ x: -0.9, y: 0 }, 1).x).toBeGreaterThan(0);
  });
});

describe('moteur de match', () => {
  it('refuse une équipe incomplète', () => {
    const t = testTeam('A');
    t.players = t.players.slice(0, 4);
    expect(() => createMatch(t, testTeam('B'), cfg())).toThrow();
  });
  it('commence par un coup d\'envoi avec le ballon au centre', () => {
    const s = createMatch(testTeam('A'), testTeam('B'), cfg());
    expect(s.phase).toBe('kickoff');
    expect(s.ball.ownerId).toBeGreaterThanOrEqual(0);
    expect(Math.abs(s.ball.pos.x)).toBeLessThan(3);
    expect(s.players).toHaveLength(10);
  });
  it('va au bout du match et le chronomètre avance', () => {
    const s = simulateFull(createMatch(testTeam('A'), testTeam('B'), cfg()));
    expect(s.phase).toBe('fulltime');
    expect(s.half).toBe(2);
    expect(matchMinute(s)).toBe(90);
  });
  it('est entièrement déterministe pour une graine donnée', () => {
    const a = simulateFull(createMatch(testTeam('A'), testTeam('B'), cfg({ seed: 77 })));
    const b = simulateFull(createMatch(testTeam('A'), testTeam('B'), cfg({ seed: 77 })));
    expect(a.score).toEqual(b.score);
    expect(a.stats).toEqual(b.stats);
    expect(a.ball.pos).toEqual(b.ball.pos);
  });
  it('le ballon et les joueurs restent dans l\'arène', () => {
    const s = createMatch(testTeam('A'), testTeam('B'), cfg({ seed: 3 }));
    for (let i = 0; i < 8000 && s.phase !== 'fulltime'; i++) {
      stepMatch(s, null);
      expect(Math.abs(s.ball.pos.y)).toBeLessThanOrEqual(HALF_W + 0.01);
      if (Math.abs(s.ball.pos.x) > HALF_L + 0.5) expect(Math.abs(s.ball.pos.y)).toBeLessThan(GOAL_HALF + 0.01);
      for (const p of s.players) {
        expect(Number.isFinite(p.pos.x)).toBe(true);
        expect(Math.abs(p.pos.y)).toBeLessThanOrEqual(HALF_W);
      }
    }
  });
  it('produit des buts, des passes, des tirs et des arrêts sur plusieurs matchs', () => {
    let goals = 0;
    let passes = 0;
    let shots = 0;
    let saves = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const s = simulateFull(createMatch(testTeam('A', 65), testTeam('B', 60), cfg({ seed, halfSeconds: 90 })));
      goals += s.score[0] + s.score[1];
      passes += s.stats[0].passes + s.stats[1].passes;
      shots += s.stats[0].shots + s.stats[1].shots;
      saves += s.stats[0].saves + s.stats[1].saves;
      expect(s.goals).toHaveLength(s.score[0] + s.score[1]);
    }
    expect(goals / 6).toBeGreaterThan(1.5);
    expect(goals / 6).toBeLessThan(12);
    expect(passes).toBeGreaterThan(100);
    expect(shots).toBeGreaterThan(30);
    expect(saves).toBeGreaterThan(5);
  });
  it('l\'équipe nettement plus forte gagne le plus souvent', () => {
    let strong = 0;
    let weak = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const s = simulateFull(createMatch(testTeam('S', 80), testTeam('W', 40), cfg({ seed, halfSeconds: 90 })));
      if (s.score[0] > s.score[1]) strong++;
      if (s.score[1] > s.score[0]) weak++;
    }
    expect(strong).toBeGreaterThan(weak * 2);
  });
  it('un match à élimination directe a toujours un vainqueur', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const s = simulateFull(createMatch(testTeam('A', 55), testTeam('B', 55), cfg({ seed, knockout: true, halfSeconds: 30 })));
      expect(matchWinner(s)).not.toBeNull();
      if (s.shootout) expect(s.shootout[0]).not.toBe(s.shootout[1]);
    }
  });
  it('les tirs au but finissent avec un écart', () => {
    const s = createMatch(testTeam('A'), testTeam('B'), cfg());
    for (let i = 0; i < 20; i++) {
      const r = runShootout(s);
      expect(r[0]).not.toBe(r[1]);
    }
  });
  it('un match nul est possible hors élimination', () => {
    const results = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((seed) => simulateFull(createMatch(testTeam('A', 50), testTeam('B', 50), cfg({ seed, halfSeconds: 20 }))));
    expect(results.some((s) => matchWinner(s) === null)).toBe(true);
  });
});

describe('contrôle humain', () => {
  const play = (s: ReturnType<typeof createMatch>, pad: PadInput, frames: number): void => {
    for (let i = 0; i < frames; i++) stepMatch(s, pad);
  };
  it('le joueur contrôlé se déplace avec le stick', () => {
    const s = createMatch(testTeam('A'), testTeam('B'), cfg({ humanSide: 0, seed: 2 }));
    play(s, NO_INPUT, 70);
    const p = s.players[s.controlled]!;
    const x0 = p.pos.y;
    play(s, { ...NO_INPUT, my: 1 }, 40);
    expect(s.players[s.controlled]!.pos.y).toBeGreaterThan(x0 + 1);
  });
  it('maintenir puis relâcher le tir déclenche une frappe', () => {
    const s = createMatch(testTeam('A'), testTeam('B'), cfg({ humanSide: 0, seed: 4 }));
    s.kickoffSide = 0;
    resetKickoff(s);
    play(s, NO_INPUT, 60);
    const carrier = s.ball.ownerId;
    expect(s.players[carrier]?.side).toBe(0);
    play(s, { ...NO_INPUT, shoot: true }, 20);
    expect(s.players[s.controlled]!.charging).toBe(true);
    let kicked = false;
    for (let i = 0; i < 3; i++) {
      stepMatch(s, NO_INPUT);
      if (s.events.some((e) => e.type === 'kick')) kicked = true;
    }
    expect(kicked).toBe(true);
    expect(s.stats[0].shots).toBe(1);
  });
  it('appuyer sur passe envoie le ballon à un partenaire', () => {
    const s = createMatch(testTeam('A'), testTeam('B'), cfg({ humanSide: 0, seed: 4 }));
    s.kickoffSide = 0;
    resetKickoff(s);
    play(s, NO_INPUT, 60);
    expect(s.players[s.ball.ownerId]?.side).toBe(0);
    stepMatch(s, { ...NO_INPUT, pass: true });
    expect(s.stats[0].passes).toBe(1);
    expect(s.ball.ownerId).toBe(-1);
  });
  it('la jauge Éclair pleine transforme une frappe chargée en tir Éclair', () => {
    const s = createMatch(testTeam('A'), testTeam('B'), cfg({ humanSide: 0, seed: 4 }));
    s.kickoffSide = 0;
    resetKickoff(s);
    play(s, NO_INPUT, 60);
    expect(s.players[s.ball.ownerId]?.side).toBe(0);
    s.eclair[0] = 1;
    play(s, { ...NO_INPUT, shoot: true }, Math.ceil(PHYS.maxCharge * 60));
    stepMatch(s, NO_INPUT);
    const kick = s.events.find((e) => e.type === 'kick');
    expect(kick && kick.type === 'kick' && kick.eclair).toBe(true);
    expect(s.eclair[0]).toBeLessThan(0.2);
  });
  it('sans ballon, le bouton tir lance un tacle', () => {
    const s = createMatch(testTeam('A'), testTeam('B'), cfg({ humanSide: 0, seed: 9 }));
    s.kickoffSide = 1;
    resetKickoff(s);
    play(s, NO_INPUT, 80);
    stepMatch(s, { ...NO_INPUT, shoot: true, mx: 1 });
    expect(['tackle', 'stunned']).toContain(s.players[s.controlled]!.action);
  });
  it('sans entrée, l\'IA joue aussi pour le camp humain', () => {
    const s = createMatch(testTeam('A'), testTeam('B'), cfg({ humanSide: 0, seed: 11, halfSeconds: 40 }));
    simulateFull(s);
    expect(s.stats[0].passes + s.stats[0].shots).toBeGreaterThan(5);
  });
});
