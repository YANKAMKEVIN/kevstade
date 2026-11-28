import { describe, expect, it } from 'vitest';
import { HALF_L, HALF_W, PHYS } from '../src/match/constants';
import { takePossession } from '../src/match/actions';
import { aiThink, formationTarget } from '../src/match/ai';
import { createMatch, stepMatch } from '../src/match/engine';
import { attackDir } from '../src/match/geometry';
import { keeperSave, keeperThink } from '../src/match/keeper';
import type { MatchConfig, MatchState, TeamSetup } from '../src/match/types';
import { testTeam } from './helpers';

const cfg = (o: Partial<MatchConfig> = {}): MatchConfig => ({ halfSeconds: 60, seed: 4, humanSide: null, knockout: false, ...o });

function inPlay(a: TeamSetup = testTeam('A'), b: TeamSetup = testTeam('B'), o: Partial<MatchConfig> = {}): MatchState {
  const s = createMatch(a, b, cfg(o));
  s.phase = 'play';
  s.phaseTime = 5;
  s.aiTimer = s.players.map(() => 0);
  return s;
}

describe('IA : placement', () => {
  it('les cibles de formation sont symétriques entre les deux camps', () => {
    const s = inPlay();
    s.ball.ownerId = -1;
    s.ball.pos = { x: 0, y: 0 };
    s.ball.lastTouchSide = 0;
    const t0 = formationTarget(s, s.players[2]!);
    s.ball.lastTouchSide = 1;
    const t1 = formationTarget(s, s.players[7]!);
    expect(t0.x).toBeCloseTo(-t1.x);
  });

  it('les cibles restent dans le terrain', () => {
    const s = inPlay();
    s.ball.ownerId = -1;
    for (const bx of [-HALF_L, -20, 0, 20, HALF_L]) {
      for (const by of [-HALF_W, 0, HALF_W]) {
        s.ball.pos = { x: bx, y: by };
        for (const p of s.players) {
          const t = formationTarget(s, p);
          expect(Math.abs(t.x)).toBeLessThanOrEqual(HALF_L);
          expect(Math.abs(t.y)).toBeLessThanOrEqual(HALF_W);
        }
      }
    }
  });

  it('un défenseur ne monte jamais au-delà de 35 % du camp adverse', () => {
    const s = inPlay();
    s.ball.ownerId = 4; // l'attaquant du camp 0 a le ballon près du but adverse
    s.ball.pos = { x: HALF_L - 5, y: 0 };
    for (const p of s.players.filter((q) => q.side === 0 && q.setup.role === 'DEF')) {
      expect(formationTarget(s, p).x).toBeLessThanOrEqual(0.35 * HALF_L + 1e-9);
    }
  });

  it('l’équipe se projette quand elle a le ballon et recule quand elle le perd', () => {
    const s = inPlay();
    const mid = s.players[3]!;
    s.ball.pos = { x: 0, y: 0 };
    s.ball.ownerId = 4;
    const attacking = formationTarget(s, mid).x;
    s.ball.ownerId = 9;
    const defending = formationTarget(s, mid).x;
    expect(attacking).toBeGreaterThan(defending);
  });

  it('une mentalité offensive place l’équipe plus haut qu’une défensive', () => {
    const off = testTeam('A');
    off.mentality = 'offensive';
    const def = testTeam('A');
    def.mentality = 'defensive';
    const a = inPlay(off);
    const b = inPlay(def);
    expect(formationTarget(a, a.players[3]!).x).toBeGreaterThan(formationTarget(b, b.players[3]!).x);
  });
});

describe('IA : décisions', () => {
  it('sans ballon, le joueur le plus proche presse le porteur adverse', () => {
    const s = inPlay();
    const carrier = s.players[9]!; // attaquant du camp 1
    carrier.pos = { x: -10, y: 5 };
    takePossession(s, carrier);
    const mates = s.players.filter((p) => p.side === 0 && p.setup.role !== 'GK');
    const nearest = mates.reduce((a, b) => (Math.hypot(a.pos.x - carrier.pos.x, a.pos.y - carrier.pos.y) < Math.hypot(b.pos.x - carrier.pos.x, b.pos.y - carrier.pos.y) ? a : b));
    s.aiTimer[nearest.idx] = 99; // pas de tacle pour ce test
    aiThink(s, nearest, PHYS.dt);
    expect(Math.hypot(nearest.target.x - carrier.pos.x, nearest.target.y - carrier.pos.y)).toBeLessThan(1.5);
  });

  it('un attaquant seul face au but finit par tirer', () => {
    let shots = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const s = inPlay(testTeam('A', 70), testTeam('B', 70), { seed });
      const att = s.players[4]!;
      for (const p of s.players) if (p.side === 1 && p.setup.role !== 'GK') p.pos = { x: -30, y: (p.idx - 7) * 6 };
      att.pos = { x: HALF_L - 10, y: 0 };
      att.facing = 0;
      takePossession(s, att);
      for (let i = 0; i < 120 && s.stats[0].shots === 0; i++) stepMatch(s, null);
      if (s.stats[0].shots > 0) shots++;
    }
    expect(shots).toBeGreaterThanOrEqual(8);
  });

  it('le porteur IA avance vers le but adverse', () => {
    const s = inPlay();
    const mid = s.players[3]!;
    mid.pos = { x: -10, y: 0 };
    takePossession(s, mid);
    s.aiTimer[mid.idx] = 99; // pas de passe ni de tir : on observe le dribble
    aiThink(s, mid, PHYS.dt);
    expect(mid.target.x).toBeGreaterThan(mid.pos.x);
  });

  it('les deux équipes ont le ballon au cours d’un match équilibré', () => {
    const s = createMatch(testTeam('A'), testTeam('B'), cfg({ seed: 21 }));
    while (s.phase !== 'fulltime') stepMatch(s, null);
    const [a, b] = [s.stats[0].possessionTime, s.stats[1].possessionTime];
    expect(a / (a + b)).toBeGreaterThan(0.2);
    expect(a / (a + b)).toBeLessThan(0.8);
    expect(s.stats[0].passes + s.stats[1].passes).toBeGreaterThan(10);
  });

  it('les joueurs IA ne restent pas plantés : ils couvrent du terrain', () => {
    const s = createMatch(testTeam('A'), testTeam('B'), cfg({ seed: 8 }));
    const travelled = s.players.map(() => 0);
    const last = s.players.map((p) => ({ ...p.pos }));
    for (let i = 0; i < 1800; i++) {
      stepMatch(s, null);
      s.players.forEach((p, k) => {
        travelled[k]! += Math.hypot(p.pos.x - last[k]!.x, p.pos.y - last[k]!.y);
        last[k] = { ...p.pos };
      });
    }
    s.players.forEach((p, k) => expect(travelled[k]).toBeGreaterThan(p.setup.role === 'GK' ? 1 : 20));
  });
});

describe('IA : gardiens', () => {
  it('le gardien reste près de son but pendant tout le match', () => {
    const s = createMatch(testTeam('A'), testTeam('B'), cfg({ seed: 13 }));
    let far = 0;
    let samples = 0;
    while (s.phase !== 'fulltime') {
      stepMatch(s, null);
      if (s.tick % 30) continue;
      for (const k of s.players.filter((p) => p.setup.role === 'GK')) {
        samples++;
        if ((HALF_L + k.pos.x * attackDir(k.side)) > 22) far++;
      }
    }
    expect(far / samples).toBeLessThan(0.05);
  });

  it('sur un tir, le gardien se place sur la trajectoire', () => {
    const s = inPlay();
    const k = s.players[5]!; // gardien du camp 1, but à droite
    k.pos = { x: HALF_L - 1.4, y: 0 };
    s.ball.ownerId = -1;
    s.ball.pos = { x: HALF_L - 15, y: 0 };
    s.ball.vel = { x: 25, y: 6 };
    s.ball.lastTouchSide = 0;
    keeperThink(s, k);
    expect(k.target.y).toBeGreaterThan(1);
    expect(k.target.x).toBeCloseTo(HALF_L - 1.4);
  });

  it('un tir lent à portée est presque toujours arrêté', () => {
    let saved = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const s = inPlay(testTeam('A', 60), testTeam('B', 80), { seed });
      const k = s.players[5]!;
      k.pos = { x: HALF_L - 1.4, y: 0 };
      s.ball.ownerId = -1;
      s.ball.pos = { x: HALF_L - 2.5, y: 0.5 };
      s.ball.vel = { x: 15, y: 0 };
      s.ball.z = 0.5;
      s.ball.lastTouchSide = 0;
      s.ball.shotOnTarget = true;
      s.keeperTried = [false, false];
      keeperSave(s, k);
      if (s.events.some((e) => e.type === 'save')) saved++;
    }
    expect(saved).toBeGreaterThanOrEqual(36);
  });

  it('un ballon trop haut échappe au gardien', () => {
    const s = inPlay();
    const k = s.players[5]!;
    k.pos = { x: HALF_L - 1.4, y: 0 };
    s.ball.ownerId = -1;
    s.ball.pos = { x: HALF_L - 2, y: 0 };
    s.ball.z = PHYS.keeperReachHigh + 0.5;
    s.ball.vel = { x: 20, y: 0 };
    s.ball.lastTouchSide = 0;
    keeperSave(s, k);
    expect(s.events.some((e) => e.type === 'save')).toBe(false);
  });

  it('une passe en retrait lente est captée par son gardien', () => {
    const s = inPlay();
    const k = s.players[0]!; // gardien du camp 0, but à gauche
    k.pos = { x: -HALF_L + 2, y: 0 };
    s.ball.ownerId = -1;
    s.ball.pos = { x: -HALF_L + 3, y: 0 };
    s.ball.vel = { x: -5, y: 0 };
    s.ball.lastTouchSide = 0;
    s.ball.lastTouch = 2;
    keeperSave(s, k);
    expect(s.ball.ownerId).toBe(0);
  });
});
