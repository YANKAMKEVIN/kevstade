import { describe, expect, it } from 'vitest';
import { setObjectives } from '../src/career/season';
import { createCareer } from '../src/career/world';
import { SaveStore, encode, memoryStorage, newSave, type KV } from '../src/save/save';

const career = (seed = 3, clubId = 'jeunesse-pre-vert') => {
  const st = createCareer({ seed, managerName: 'Kev', clubId });
  setObjectives(st);
  return st;
};

/** Stockage mémoire qui compte les lectures des emplacements (pas des réglages). */
function counting(base: KV = memoryStorage()): KV & { slotReads: number; failWrites: boolean } {
  const kv = {
    slotReads: 0,
    failWrites: false,
    getItem: (k: string) => {
      if (k.startsWith('kevstade.slot')) kv.slotReads++;
      return base.getItem(k);
    },
    setItem: (k: string, v: string) => {
      if (kv.failWrites) throw new Error('quota');
      base.setItem(k, v);
    },
    removeItem: (k: string) => base.removeItem(k),
  };
  return kv;
}

describe('écran titre : résumés des emplacements en cache', () => {
  it('les emplacements ne sont lus et décodés qu’une fois, quel que soit le nombre de rendus', () => {
    const kv = counting();
    const store = new SaveStore(kv);
    store.write(0, newSave(career()));
    store.write(2, newSave(career(4)));
    kv.slotReads = 0;
    const first = store.summaries();
    const reads = kv.slotReads;
    expect(reads).toBeGreaterThan(0);
    for (let i = 0; i < 50; i++) expect(store.summaries()).toEqual(first);
    expect(kv.slotReads).toBe(reads);
    expect(store.summaryLoads).toBe(3);
  });

  it('modifier le tableau renvoyé (tri, filtre, champ) n’abîme pas le cache', () => {
    const store = new SaveStore(memoryStorage());
    store.write(0, newSave(career()));
    const a = store.summaries();
    a[0]!.club = 'trafiqué';
    a.reverse();
    const b = store.summaries();
    expect(b[0]!.club).not.toBe('trafiqué');
    expect(b[2]).toBeNull();
  });

  it('après une sauvegarde : résumé à jour sans relecture du stockage', () => {
    const kv = counting();
    const store = new SaveStore(kv);
    const save = newSave(career());
    store.write(1, save);
    expect(store.summaries()[1]!.season).toBe(1);
    save.career.season = 4;
    save.playTime = 321;
    store.write(1, save);
    kv.slotReads = 0;
    const s = store.summaries()[1]!;
    expect(s.season).toBe(4);
    expect(s.playTime).toBe(321);
    expect(s.updatedAt).toBe(save.updatedAt);
    expect(kv.slotReads).toBe(0);
    expect(store.summaryLoads).toBe(3);
  });

  it('le résumé en cache est identique à celui d’une relecture complète', () => {
    const kv = memoryStorage();
    const store = new SaveStore(kv);
    store.summaries();
    const save = newSave(career(9, 'fc-quartier-nord'));
    save.career.season = 2;
    store.write(0, save);
    expect(store.summaries()).toEqual(new SaveStore(kv).summaries());
  });

  it('après suppression : l’emplacement redevient vide', () => {
    const store = new SaveStore(memoryStorage());
    store.write(0, newSave(career()));
    store.write(1, newSave(career()));
    expect(store.summaries()[0]).not.toBeNull();
    store.remove(0);
    const sums = store.summaries();
    expect(sums[0]).toBeNull();
    expect(sums[1]).not.toBeNull();
  });

  it('après import : le résumé montre la carrière importée', () => {
    const store = new SaveStore(memoryStorage());
    store.write(0, newSave(career()));
    expect(store.summaries()[0]!.season).toBe(1);
    const other = newSave(career(11));
    other.career.season = 7;
    expect(store.importSlot(0, encode(other)).ok).toBe(true);
    expect(store.summaries()[0]!.season).toBe(7);
  });

  it('import refusé : le cache ne bouge pas', () => {
    const store = new SaveStore(memoryStorage());
    store.write(0, newSave(career()));
    const before = store.summaries();
    expect(store.importSlot(0, 'pas une sauvegarde').ok).toBe(false);
    expect(store.summaries()).toEqual(before);
  });

  it('écriture refusée (stockage plein) : le cache est vidé et relu depuis l’état réel', () => {
    const kv = counting();
    const store = new SaveStore(kv);
    const save = newSave(career());
    store.write(0, save);
    store.summaries();
    kv.failWrites = true;
    save.career.season = 9;
    expect(store.write(0, save)).toBe(false);
    const loads = store.summaryLoads;
    expect(store.summaries()[0]!.season).toBe(1); // la saison 9 n'a jamais été écrite
    expect(store.summaryLoads).toBe(loads + 3);
  });

  it('modification par un autre onglet : invalidate() fait relire', () => {
    const kv = memoryStorage();
    const store = new SaveStore(kv);
    expect(store.summaries()).toEqual([null, null, null]);
    // Autre onglet : même stockage, autre SaveStore.
    new SaveStore(kv).write(2, newSave(career()));
    expect(store.summaries()[2]).toBeNull(); // cache encore valide pour ce SaveStore
    store.invalidate();
    expect(store.summaries()[2]!.season).toBe(1);
  });

  it('restauration depuis la copie de secours pendant une lecture : cache cohérent', () => {
    const kv = memoryStorage();
    const store = new SaveStore(kv);
    const save = newSave(career());
    store.write(0, save);
    save.career.season = 2;
    store.write(0, save); // la saison 1 devient la copie de secours
    kv.setItem('kevstade.slot0', 'abîmé');
    store.invalidate();
    expect(store.summaries()[0]!.season).toBe(1);
    // Lecture directe (bouton CONTINUER) qui restaure : le cache suit.
    kv.setItem('kevstade.slot0', 'abîmé');
    const r = store.read(0);
    expect(r.restored).toBe(true);
    expect(store.summaries()[0]!.season).toBe(1);
  });

  it('un emplacement illisible est mis en cache comme vide (pas de nouveau décodage à chaque rendu)', () => {
    const kv = counting();
    kv.setItem('kevstade.slot1', '{"v":2,"sum":"0","data":"{}"}');
    const store = new SaveStore(kv);
    expect(store.summaries()[1]).toBeNull();
    const reads = kv.slotReads;
    store.summaries();
    expect(kv.slotReads).toBe(reads);
  });
});
