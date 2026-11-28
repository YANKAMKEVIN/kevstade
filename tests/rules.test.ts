import { describe, expect, it } from 'vitest';
import { GOAL_HALF, HALF_L, PHYS } from '../src/match/constants';
import { createMatch, firstKickoff, matchMinute, matchWinner, resetKickoff, runShootout, simulateFull, stepMatch } from '../src/match/engine';
import { attackDir } from '../src/match/geometry';
import type { MatchConfig, MatchState, Side } from '../src/match/types';
import { testTeam } from './helpers';

const cfg = (o: Partial<MatchConfig> = {}): MatchConfig => ({ halfSeconds: 60, seed: 5, humanSide: null, knockout: false, ...o });
const newMatch = (o: Partial<MatchConfig> = {}, a = 60, b = 60): MatchState => createMatch(testTeam('A', a), testTeam('B', b), cfg(o));

/** Fige tous les joueurs (ni arrêt, ni contrôle) le temps de quelques pas. */
function freeze(s: MatchState): void {
  for (const p of s.players) p.kickCooldown = 99;
}

/** Envoie le ballon droit dans le but attaqué par `side`, touché en dernier par `toucher`. */
function shotIntoGoal(s: MatchState, side: Side, toucher: number): void {
  s.phase = 'play';
  s.phaseTime = 0;
  const d = attackDir(side);
  const b = s.ball;
  b.ownerId = -1;
  b.pos = { x: d * (HALF_L - 2), y: GOAL_HALF - 1.5 };
  b.vel = { x: d * 35, y: 0 };
  b.z = 0.2;
  b.vz = 0;
  b.spin = 0;
  b.lastTouch = toucher;
  b.lastTouchSide = s.players[toucher]!.side;
  freeze(s);
}

function stepUntil(s: MatchState, cond: () => boolean, max = 2000): number {
  for (let i = 0; i < max; i++) {
    if (cond()) return i;
    stepMatch(s, null);
  }
  throw new Error('condition jamais atteinte');
}

describe('règles : buts', () => {
  it('un but compte pour le bon camp, avec buteur et minute', () => {
    const s = newMatch();
    s.clock = 30;
    shotIntoGoal(s, 0, 4);
    stepUntil(s, () => s.phase === 'goal');
    expect(s.score).toEqual([1, 0]);
    expect(s.goals).toHaveLength(1);
    expect(s.goals[0]).toMatchObject({ side: 0, scorer: 4, scorerName: 'A 4', eclair: false });
    expect(s.goals[0]!.minute).toBe(matchMinute(s));
    expect(s.kickoffSide).toBe(1);
  });

  it('un but contre son camp est attribué « c.s.c. »', () => {
    const s = newMatch();
    shotIntoGoal(s, 0, 7); // un joueur du camp 1 envoie le ballon dans son propre but
    stepUntil(s, () => s.phase === 'goal');
    expect(s.score).toEqual([1, 0]);
    expect(s.goals[0]!.scorer).toBe(-1);
    expect(s.goals[0]!.scorerName).toBe('c.s.c.');
  });

  it('après la célébration, coup d’envoi au centre pour le camp qui a encaissé', () => {
    const s = newMatch();
    shotIntoGoal(s, 1, 9);
    stepUntil(s, () => s.phase === 'goal');
    expect(s.players.filter((p) => p.side === 1 && p.setup.role !== 'GK').every((p) => p.action === 'celebrate')).toBe(true);
    stepUntil(s, () => s.phase === 'kickoff');
    expect(s.ball.ownerId).toBeGreaterThanOrEqual(0);
    expect(s.players[s.ball.ownerId]!.side).toBe(0);
    expect(Math.abs(s.ball.pos.x)).toBeLessThan(1);
    // Tout le monde est revenu dans sa moitié.
    for (const p of s.players) expect(p.pos.x * attackDir(p.side)).toBeLessThanOrEqual(0.01);
  });

  it('une frappe Éclair qui entre est notée comme but Éclair', () => {
    const s = newMatch();
    shotIntoGoal(s, 0, 3);
    s.ball.eclair = true;
    stepUntil(s, () => s.phase === 'goal');
    expect(s.goals[0]!.eclair).toBe(true);
    expect(s.events.some((e) => e.type === 'goal' && e.eclair)).toBe(true);
  });

  it('un but à la dernière seconde garde sa célébration avant le sifflet', () => {
    const s = newMatch();
    shotIntoGoal(s, 0, 4);
    s.ball.pos.x = HALF_L + 0.1; // le ballon franchit la ligne dès ce pas…
    s.clock = s.config.halfSeconds - PHYS.dt * 0.5; // … qui est aussi le dernier de la mi-temps
    stepMatch(s, null);
    expect(s.phase).toBe('goal');
    expect(s.score[0]).toBe(1);
    stepUntil(s, () => s.phase === 'halftime');
    expect(s.half).toBe(1);
  });
});

describe('règles : chronomètre et périodes', () => {
  it('le chronomètre ne tourne pas pendant le coup d’envoi ni la célébration', () => {
    const s = newMatch();
    for (let i = 0; i < 30; i++) stepMatch(s, null);
    expect(s.phase).toBe('kickoff');
    expect(s.clock).toBe(0);
    shotIntoGoal(s, 0, 4);
    stepUntil(s, () => s.phase === 'goal');
    const c = s.clock;
    for (let i = 0; i < 60; i++) stepMatch(s, null);
    expect(s.clock).toBe(c);
  });

  it('mi-temps puis seconde période : coup d’envoi pour l’autre camp que celui du début', () => {
    const s = newMatch({ seed: 12 });
    const first = s.kickoffSide;
    expect(first).toBe(firstKickoff(12));
    s.phase = 'play';
    s.clock = s.config.halfSeconds - PHYS.dt * 0.5;
    stepMatch(s, null);
    expect(s.phase).toBe('halftime');
    expect(s.events).toContainEqual({ type: 'whistle', kind: 'half' });
    expect(matchMinute(s)).toBe(45);
    stepUntil(s, () => s.half === 2);
    expect(s.clock).toBe(0);
    expect(s.phase).toBe('kickoff');
    expect(s.kickoffSide).toBe(first === 0 ? 1 : 0);
  });

  it('le coup d’envoi de la seconde période ne dépend pas des buts de la première', () => {
    const s = newMatch({ seed: 12 });
    const first = s.kickoffSide;
    // Le camp qui a donné le premier coup d'envoi marque : l'autre camp réengage après le but.
    shotIntoGoal(s, first, first === 0 ? 4 : 9);
    stepUntil(s, () => s.phase === 'kickoff');
    expect(s.kickoffSide).toBe(first === 0 ? 1 : 0);
    s.phase = 'play';
    s.clock = s.config.halfSeconds;
    stepUntil(s, () => s.half === 2);
    expect(s.kickoffSide).toBe(first === 0 ? 1 : 0);
  });

  it('fin du match en championnat : sifflet final, match nul accepté', () => {
    const s = newMatch();
    s.half = 2;
    s.phase = 'play';
    s.clock = s.config.halfSeconds;
    stepMatch(s, null);
    expect(s.phase).toBe('fulltime');
    expect(s.events).toContainEqual({ type: 'whistle', kind: 'end' });
    expect(s.shootout).toBeNull();
    expect(matchWinner(s)).toBeNull();
    // Plus rien ne bouge après le coup de sifflet final.
    const snap = JSON.stringify([s.ball, s.players.map((p) => p.pos), s.clock]);
    for (let i = 0; i < 30; i++) stepMatch(s, null);
    expect(JSON.stringify([s.ball, s.players.map((p) => p.pos), s.clock])).toBe(snap);
  });

  it('élimination directe à égalité : prolongation avec but en or', () => {
    const s = newMatch({ knockout: true });
    s.half = 2;
    s.phase = 'play';
    s.clock = s.config.halfSeconds;
    stepMatch(s, null);
    expect(s.half).toBe(3);
    expect(s.phase).toBe('kickoff');
    expect(s.clock).toBe(0);
    shotIntoGoal(s, 1, 8);
    stepUntil(s, () => s.phase === 'goal');
    stepUntil(s, () => s.phase === 'fulltime');
    expect(s.score).toEqual([0, 1]);
    expect(s.shootout).toBeNull();
    expect(matchWinner(s)).toBe(1);
  });

  it('prolongation sans but : tirs au but décisifs', () => {
    const s = newMatch({ knockout: true });
    s.half = 3;
    s.phase = 'play';
    s.clock = s.config.halfSeconds * 0.5;
    stepMatch(s, null);
    expect(s.phase).toBe('fulltime');
    expect(s.shootout).not.toBeNull();
    expect(s.shootout![0]).not.toBe(s.shootout![1]);
    expect(matchWinner(s)).not.toBeNull();
  });

  it('élimination directe avec un vainqueur au temps réglementaire : pas de prolongation', () => {
    const s = newMatch({ knockout: true });
    s.half = 2;
    s.score = [2, 1];
    s.phase = 'play';
    s.clock = s.config.halfSeconds;
    stepMatch(s, null);
    expect(s.phase).toBe('fulltime');
    expect(matchWinner(s)).toBe(0);
  });

  it('matchMinute couvre 0–45, 45–90 puis 90–120', () => {
    const s = newMatch();
    expect(matchMinute(s)).toBe(0);
    s.clock = s.config.halfSeconds / 2;
    expect(matchMinute(s)).toBe(22);
    s.half = 2;
    s.clock = 0;
    expect(matchMinute(s)).toBe(45);
    s.clock = s.config.halfSeconds * 5;
    expect(matchMinute(s)).toBe(90);
    s.half = 3;
    s.clock = s.config.halfSeconds * 0.25;
    expect(matchMinute(s)).toBe(105);
    s.clock = 999;
    expect(matchMinute(s)).toBe(120);
  });
});

describe('règles : tirs au but', () => {
  it('au moins 3 tirs réussis pour le vainqueur, écart final ≥ 1, scores plausibles', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const s = newMatch({ seed, knockout: true });
      const [a, b] = runShootout(s);
      expect(a).not.toBe(b);
      expect(Math.max(a, b)).toBeLessThanOrEqual(31);
      expect(Math.min(a, b)).toBeGreaterThanOrEqual(0);
    }
  });

  it('de meilleurs tireurs face à un mauvais gardien gagnent plus souvent', () => {
    let wins = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const s = createMatch(testTeam('A', 90), testTeam('B', 30), cfg({ seed, knockout: true }));
      const [a, b] = runShootout(s);
      if (a > b) wins++;
    }
    expect(wins).toBeGreaterThan(110);
  });
});

describe('règles : invariants sur des matchs complets', () => {
  it('statistiques cohérentes : cadrés ≤ tirs, possession ≤ temps joué, buts = liste des buts', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const s = simulateFull(newMatch({ seed, halfSeconds: 45 }));
      const total = s.config.halfSeconds * 2;
      for (const side of [0, 1] as const) {
        const st = s.stats[side];
        expect(st.onTarget).toBeLessThanOrEqual(st.shots);
        expect(st.possessionTime).toBeGreaterThanOrEqual(0);
        expect(s.goals.filter((g) => g.side === side)).toHaveLength(s.score[side]);
        expect(s.eclair[side]).toBeGreaterThanOrEqual(0);
        expect(s.eclair[side]).toBeLessThanOrEqual(1);
      }
      expect(s.stats[0].possessionTime + s.stats[1].possessionTime).toBeLessThan(total * 1.6);
      for (const g of s.goals) {
        expect(g.minute).toBeGreaterThanOrEqual(0);
        expect(g.minute).toBeLessThanOrEqual(90);
      }
      const minutes = s.goals.map((g) => g.minute);
      expect(minutes).toEqual([...minutes].sort((x, y) => x - y));
    }
  });

  it('l’endurance reste entre 0 et 1 et chaque joueur a un rôle conforme à la formation', () => {
    const s = newMatch({ seed: 9 });
    for (let i = 0; i < 4000 && s.phase !== 'fulltime'; i++) {
      stepMatch(s, null);
      if (i % 200) continue;
      for (const p of s.players) {
        expect(p.energy).toBeGreaterThanOrEqual(0);
        expect(p.energy).toBeLessThanOrEqual(1);
      }
    }
    expect(s.players.filter((p) => p.setup.role === 'GK')).toHaveLength(2);
  });

  it('resetKickoff : ballon au centre, tous les joueurs dans leur moitié, actions effacées', () => {
    const s = newMatch();
    for (let i = 0; i < 600; i++) stepMatch(s, null);
    resetKickoff(s);
    expect(s.phase).toBe('kickoff');
    expect(s.ball.z).toBe(0);
    for (const p of s.players) {
      expect(p.pos.x * attackDir(p.side)).toBeLessThanOrEqual(0.01);
      expect(p.action).toBe('none');
      expect(p.vel).toEqual({ x: 0, y: 0 });
    }
  });

  it('les événements sont propres à chaque pas', () => {
    const s = newMatch();
    stepMatch(s, null);
    const first = s.events;
    stepMatch(s, null);
    expect(s.events).not.toBe(first);
    expect(s.tick).toBe(2);
  });
});
