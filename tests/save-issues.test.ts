import { describe, expect, it } from 'vitest';
import { setObjectives } from '../src/career/season';
import { createCareer } from '../src/career/world';
import { SaveStore, encode, memoryStorage, newSave, type KV } from '../src/save/save';

/**
 * Incidents de sauvegarde signalés par le bandeau de l'écran titre : copie de secours restaurée
 * pendant la lecture des résumés (sinon invisible), emplacement illisible (sinon affiché vide).
 */
const career = () => {
  const st = createCareer({ seed: 5, managerName: 'Kev', clubId: 'jeunesse-pre-vert' });
  setObjectives(st);
  return st;
};

/** Deux sauvegardes successives puis principale abîmée : la copie de secours est bonne. */
function damagedWithBackup(): { kv: KV; store: SaveStore } {
  const kv = memoryStorage();
  const writer = new SaveStore(kv);
  const save = newSave(career());
  writer.write(0, save);
  writer.write(0, save);
  kv.setItem('kevstade.slot0', 'abîmé');
  return { kv, store: new SaveStore(kv) };
}

describe('incidents de sauvegarde (bandeau du titre)', () => {
  it('aucun incident pour des emplacements sains ou vides', () => {
    const kv = memoryStorage();
    new SaveStore(kv).write(1, newSave(career()));
    const store = new SaveStore(kv);
    store.summaries();
    expect(store.slotIssues()).toEqual([]);
  });

  it('la restauration silencieuse pendant la lecture des résumés est signalée', () => {
    const { store } = damagedWithBackup();
    const sums = store.summaries();
    expect(sums[0]?.club).toBeTruthy();
    expect(store.slotIssues()).toEqual([{ slot: 0, kind: 'restored', seen: false }]);
    // La lecture suivante (bouton CONTINUER) ne voit plus rien à restaurer : l'incident reste quand même connu.
    expect(store.read(0).restored).toBe(false);
    expect(store.slotIssues()).toHaveLength(1);
  });

  it('un emplacement illisible sans secours est signalé avec sa raison, une seule fois', () => {
    const kv = memoryStorage();
    kv.setItem('kevstade.slot2', '{"v":2,"sum":"x","data":"y"}');
    const store = new SaveStore(kv);
    expect(store.summaries()[2]).toBeNull();
    store.read(2);
    const issues = store.slotIssues();
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ slot: 2, kind: 'unreadable', seen: false });
    expect(issues[0]!.error).toMatch(/contrôle/);
  });

  it('une sauvegarde d’une version plus récente est illisible mais signalée comme telle', () => {
    const kv = memoryStorage();
    const save = newSave(career());
    save.version = 99;
    kv.setItem('kevstade.slot1', encode(save));
    const store = new SaveStore(kv);
    store.summaries();
    expect(store.slotIssues()[0]?.error).toMatch(/plus récente/);
  });

  it('fermer le bandeau oublie les restaurations et garde la marque « illisible »', () => {
    const { kv, store } = damagedWithBackup();
    kv.setItem('kevstade.slot1', 'cassé');
    store.summaries();
    expect(store.slotIssues().map((i) => i.kind)).toEqual(['restored', 'unreadable']);
    store.acknowledgeIssues();
    expect(store.slotIssues()).toEqual([expect.objectContaining({ slot: 1, kind: 'unreadable', seen: true })]);
    // Relire l'emplacement illisible ne fait pas réapparaître le bandeau.
    store.read(1);
    expect(store.slotIssues()[0]!.seen).toBe(true);
  });

  it('écrire ou effacer l’emplacement fait disparaître son incident', () => {
    const kv = memoryStorage();
    kv.setItem('kevstade.slot0', 'cassé');
    kv.setItem('kevstade.slot1', 'cassé');
    const store = new SaveStore(kv);
    store.summaries();
    expect(store.slotIssues()).toHaveLength(2);
    store.write(0, newSave(career()));
    store.remove(1);
    expect(store.slotIssues()).toEqual([]);
  });

  it('un autre onglet qui répare l’emplacement : l’incident « illisible » est réévalué', () => {
    const kv = memoryStorage();
    kv.setItem('kevstade.slot0', 'cassé');
    const store = new SaveStore(kv);
    store.summaries();
    expect(store.slotIssues()).toHaveLength(1);
    new SaveStore(kv).write(0, newSave(career()));
    store.invalidate();
    expect(store.summaries()[0]).not.toBeNull();
    expect(store.slotIssues()).toEqual([]);
  });

  it('les incidents rendus sont des copies', () => {
    const { store } = damagedWithBackup();
    store.summaries();
    store.slotIssues()[0]!.seen = true;
    expect(store.slotIssues()[0]!.seen).toBe(false);
  });
});
