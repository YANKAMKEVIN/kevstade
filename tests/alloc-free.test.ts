import { describe, expect, it } from 'vitest';
import { createRng, rngAdvance, rngValue } from '../src/core/rng';
import { norm, normInto } from '../src/core/vec';
import { aiThink, formationTarget, formationTargetInto } from '../src/match/ai';
import { rand } from '../src/match/actions';
import { ballAt, ballAtInto, predictCross, predictCrossInto, stepBall } from '../src/match/ball';
import { createMatch, stepMatch } from '../src/match/engine';
import { HALF_L } from '../src/match/constants';
import { oppGoal, ownGoal } from '../src/match/geometry';
import { NO_INPUT, type MatchConfig, type PadInput } from '../src/match/types';
import { testTeam } from './helpers';

const cfg = (o: Partial<MatchConfig> = {}): MatchConfig => ({ halfSeconds: 60, seed: 5, humanSide: 0, knockout: false, ...o });

describe('moteur sans allocation par image : variantes « Into » fidèles aux originales', () => {
  it('rngAdvance + rngValue redonnent exactement la suite de createRng, état nul compris', () => {
    for (const seed of [0, 1, 42, 0xffffffff, 0x9e3779b9, 123456789]) {
      const r = createRng(seed);
      let st = seed;
      for (let i = 0; i < 500; i++) {
        // rand() du moteur recrée un générateur à chaque tirage : on compare à ce schéma.
        const ref = createRng(st);
        const v = ref.next();
        st = rngAdvance(st);
        expect(rngValue(st)).toBe(v);
        expect(st).toBe(ref.state());
      }
      expect(r.next()).toBe(rngValue(rngAdvance(seed)));
    }
  });

  it('rand() du match avance l’état comme avant', () => {
    const s = createMatch(testTeam('A'), testTeam('B'), cfg());
    const st = s.rngState;
    const r = createRng(st);
    expect(rand(s)).toBe(r.next());
    expect(s.rngState).toBe(r.state());
  });

  it('normInto = norm, vecteur nul compris', () => {
    const out = { x: 9, y: 9 };
    for (const [x, y] of [[3, 4], [0, 0], [-1e-12, 0], [-2, 0.5], [1e9, -1e9]] as const) {
      expect(normInto(out, x, y)).toBe(out);
      expect(out).toEqual(norm(x, y));
    }
  });

  it('formationTargetInto, ballAtInto et predictCrossInto donnent les mêmes valeurs', () => {
    const s = createMatch(testTeam('A'), testTeam('B'), cfg());
    for (let i = 0; i < 200; i++) stepMatch(s, null);
    const out = { x: 0, y: 0 };
    for (const p of s.players) expect(formationTargetInto(out, s, p)).toEqual(formationTarget(s, p));
    expect(ballAtInto(out, s, 0.35)).toEqual(ballAt(s, 0.35));
    s.ball.ownerId = -1;
    s.ball.vel.x = 12;
    const c = { y: 0, z: 0, t: 0 };
    const ref = predictCross(s, s.ball.pos.x + 10);
    expect(predictCrossInto(c, s, s.ball.pos.x + 10)).toBe(true);
    expect(c).toEqual(ref);
    expect(predictCrossInto(c, s, s.ball.pos.x - 10)).toBe(false);
  });

  it('les buts sont des constantes partagées, intactes après un match entier', () => {
    expect(ownGoal(0)).toBe(ownGoal(0));
    expect(oppGoal(1)).toBe(ownGoal(0));
    const s = createMatch(testTeam('A'), testTeam('B'), cfg({ humanSide: null, halfSeconds: 20 }));
    while (s.phase !== 'fulltime') stepMatch(s, null);
    expect(ownGoal(0)).toEqual({ x: -HALF_L, y: 0 });
    expect(oppGoal(0)).toEqual({ x: HALF_L, y: 0 });
  });

  it('stepBall renvoie des résultats partagés', () => {
    const s = createMatch(testTeam('A'), testTeam('B'), cfg());
    const a = stepBall(s, 1 / 60);
    expect(a).toBe(stepBall(s, 1 / 60));
    expect(a).toEqual({ kind: 'none' });
  });

  it('aiThink : résultat partagé, cible écrite dans l’objet du joueur (jamais remplacé)', () => {
    const s = createMatch(testTeam('A'), testTeam('B'), cfg({ humanSide: null }));
    for (let i = 0; i < 120; i++) stepMatch(s, null);
    const targets = s.players.map((p) => p.target);
    for (let i = 0; i < 600; i++) stepMatch(s, null);
    s.players.forEach((p, i) => expect(p.target).toBe(targets[i]));
    const r = aiThink(s, s.players[2]!, 1 / 60);
    expect(r).toBe(aiThink(s, s.players[2]!, 1 / 60));
  });

  it('entrée précédente copiée champ par champ : modifier la manette après coup ne la change pas', () => {
    const s = createMatch(testTeam('A'), testTeam('B'), cfg());
    const pad: PadInput = { ...NO_INPUT, pass: true, mx: 0.5 };
    const prev = s.prevInput;
    stepMatch(s, pad);
    expect(s.prevInput).toBe(prev);
    expect(s.prevInput).toEqual(pad);
    pad.pass = false;
    expect(s.prevInput.pass).toBe(true);
    stepMatch(s, null);
    expect(s.prevInput).toEqual(NO_INPUT);
    expect(NO_INPUT).toEqual({ mx: 0, my: 0, shoot: false, pass: false, lob: false, sprint: false });
  });

  it('événements en double tampon : ceux d’une image restent lisibles pendant la suivante, puis sont recyclés', () => {
    const s = createMatch(testTeam('A'), testTeam('B'), cfg({ humanSide: null }));
    stepMatch(s, null);
    const a = s.events;
    stepMatch(s, null);
    const b = s.events;
    expect(b).not.toBe(a);
    stepMatch(s, null);
    expect(s.events).toBe(a);
    // Tous les événements d'un match restent cohérents malgré le recyclage.
    let whistles = 0;
    while (s.phase !== 'fulltime') {
      stepMatch(s, null);
      whistles += s.events.filter((e) => e.type === 'whistle').length;
    }
    expect(whistles).toBe(3); // mi-temps, reprise, fin
  });
});
