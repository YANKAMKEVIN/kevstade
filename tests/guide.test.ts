// Premier geste guidé : quoi désigner selon l'état du match, quand s'effacer, et pour qui.
import { describe, expect, it } from 'vitest';
import { GUIDE_TEXT, guideStep, isGesture } from '../src/game/guide';
import { createMatch, stepMatch } from '../src/match/engine';
import { NO_INPUT, type MatchConfig } from '../src/match/types';
import { defaultSettings, guideLearned, memoryStorage, newSave, SaveStore, sanitizeSettings } from '../src/save/save';
import { createCareer } from '../src/career/world';
import { testTeam } from './helpers';

const cfg = (o: Partial<MatchConfig> = {}): MatchConfig => ({ halfSeconds: 60, seed: 3, humanSide: 0, knockout: false, ...o });
const ctx = { done: false, touch: true, auto: false };

describe('guideStep : ce que montre la main', () => {
  it('sans ballon, la main montre le stick ; ballon au pied, le bouton PASSE', () => {
    const s = createMatch(testTeam('A'), testTeam('B'), cfg());
    s.ball.ownerId = -1;
    expect(guideStep(s, ctx)).toBe('stick');
    s.ball.ownerId = s.controlled;
    expect(guideStep(s, ctx)).toBe('passe');
    expect(GUIDE_TEXT.stick).toMatch(/courir/);
    expect(GUIDE_TEXT.passe).toMatch(/PASSE/);
  });
  it('rien une fois le geste appris, sans commandes tactiles, quand l’IA joue, ou en match IA contre IA', () => {
    const s = createMatch(testTeam('A'), testTeam('B'), cfg());
    expect(guideStep(s, { ...ctx, done: true })).toBeNull();
    expect(guideStep(s, { ...ctx, touch: false })).toBeNull();
    expect(guideStep(s, { ...ctx, auto: true })).toBeNull();
    expect(guideStep(createMatch(testTeam('A'), testTeam('B'), cfg({ humanSide: null })), ctx)).toBeNull();
  });
  it('rien pendant la célébration d’un but, la mi-temps ou après le coup de sifflet final', () => {
    const s = createMatch(testTeam('A'), testTeam('B'), cfg());
    for (const phase of ['goal', 'halftime', 'fulltime'] as const) {
      s.phase = phase;
      expect(guideStep(s, ctx), phase).toBeNull();
    }
  });
  it('suit le match qui avance : la cible est toujours stick ou PASSE tant que le jeu tourne', () => {
    const s = createMatch(testTeam('A'), testTeam('B'), cfg());
    const seen = new Set<string | null>();
    for (let i = 0; i < 600; i++) {
      stepMatch(s, NO_INPUT);
      seen.add(guideStep(s, ctx));
    }
    for (const t of seen) expect([null, 'stick', 'passe']).toContain(t);
    expect(seen.has('stick')).toBe(true);
  });
});

describe('isGesture : le premier vrai geste', () => {
  it('un stick à peine effleuré ne compte pas, un stick poussé ou un bouton d’action oui', () => {
    expect(isGesture(NO_INPUT)).toBe(false);
    expect(isGesture({ ...NO_INPUT, mx: 0.1, my: 0.1 })).toBe(false);
    expect(isGesture({ ...NO_INPUT, mx: 0.5 })).toBe(true);
    expect(isGesture({ ...NO_INPUT, pass: true })).toBe(true);
    expect(isGesture({ ...NO_INPUT, shoot: true })).toBe(true);
    expect(isGesture({ ...NO_INPUT, lob: true })).toBe(true);
    // Le sprint seul ne fait pas bouger le joueur : ce n'est pas encore le geste appris.
    expect(isGesture({ ...NO_INPUT, sprint: true })).toBe(false);
  });
});

describe('drapeau du premier geste dans les réglages', () => {
  it('absent des réglages par défaut, relu tel quel, rejeté s’il est abîmé', () => {
    expect(defaultSettings().guideDone).toBe(false);
    expect(sanitizeSettings({ guideDone: true }).guideDone).toBe(true);
    expect(sanitizeSettings({ guideDone: 'oui' }).guideDone).toBe(false);
  });
  it('réglages d’avant la 1.3.0 : qui a déjà une carrière n’est pas guidé, les nouveaux joueurs si', () => {
    expect(guideLearned(null, false)).toBe(false);
    expect(guideLearned(null, true)).toBe(true);
    expect(guideLearned({ master: 0.5 }, true)).toBe(true);
    // Depuis la 1.3.0, le drapeau écrit l'emporte toujours.
    expect(guideLearned({ guideDone: false }, true)).toBe(false);
    expect(guideLearned({ guideDone: true }, false)).toBe(true);
  });
  it('au chargement : un joueur avec une carrière et de vieux réglages ne revoit pas la main', () => {
    const kv = memoryStorage();
    const store = new SaveStore(kv);
    expect(store.loadSettings().guideDone).toBe(false);
    const career = createCareer({ seed: 5, managerName: 'Kev', clubId: 'fc-quartier-nord' });
    store.write(0, newSave(career));
    kv.setItem('kevstade.settings', JSON.stringify({ master: 0.4 }));
    expect(new SaveStore(kv).loadSettings().guideDone).toBe(true);
    // Une fois le geste fait (ou une carrière créée en 1.3.0), le drapeau est écrit et relu tel quel.
    const s = store.loadSettings();
    s.guideDone = false;
    store.saveSettings(s);
    expect(new SaveStore(kv).loadSettings().guideDone).toBe(false);
  });
});
