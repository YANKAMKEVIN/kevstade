import { afterEach, describe, expect, it, vi } from 'vitest';
import { playEvent, setObjectives } from '../src/career/season';
import { createCareer } from '../src/career/world';
import {
  SAVE_VERSION,
  SLOT_COUNT,
  SaveStore,
  browserStorage,
  checksum,
  decode,
  defaultSettings,
  encode,
  isIntact,
  memoryStorage,
  migrate,
  newSave,
  sanitizeSettings,
  type KV,
} from '../src/save/save';

const career = (seed = 3) => {
  const st = createCareer({ seed, managerName: 'Kev', clubId: 'jeunesse-pre-vert' });
  setObjectives(st);
  return st;
};

/** Stockage qui lève sur toutes les opérations (Safari privé, cookies bloqués). */
const hostile = (): KV => ({
  getItem: () => {
    throw new Error('SecurityError');
  },
  setItem: () => {
    throw new Error('SecurityError');
  },
  removeItem: () => {
    throw new Error('SecurityError');
  },
});

afterEach(() => vi.unstubAllGlobals());

describe('sauvegarde : enveloppe et corruption', () => {
  it('isIntact reconnaît une enveloppe saine et refuse tout le reste', () => {
    const text = encode(newSave(career()));
    expect(isIntact(text)).toBe(true);
    expect(isIntact(null)).toBe(false);
    expect(isIntact('')).toBe(false);
    expect(isIntact('null')).toBe(false);
    expect(isIntact('[]')).toBe(false);
    expect(isIntact('{"v":2}')).toBe(false);
    expect(isIntact(text.slice(0, text.length / 2))).toBe(false);
  });

  it.each([
    ['JSON nul', 'null'],
    ['nombre', '42'],
    ['tableau', '[1,2]'],
    ['texte tronqué', '{"v":2,"sum":"abc","da'],
    ['données non textuelles', '{"v":2,"sum":"x","data":{"career":{}}}'],
  ])('decode refuse une sauvegarde abîmée (%s) avec une erreur lisible', (_label, text) => {
    expect(() => decode(text)).toThrow();
  });

  it('decode refuse une charge utile qui n’est pas un objet, même avec une somme juste', () => {
    for (const payload of ['null', '7', '"texte"', '[]']) {
      const env = JSON.stringify({ v: 2, sum: checksum(payload), data: payload });
      expect(() => decode(env)).toThrow(/illisible/);
    }
  });

  it('un octet modifié dans les données est détecté', () => {
    const text = encode(newSave(career()));
    const env = JSON.parse(text) as { data: string };
    const i = env.data.indexOf('"season":1');
    env.data = `${env.data.slice(0, i)}"season":9${env.data.slice(i + 10)}`;
    expect(() => decode(JSON.stringify(env))).toThrow(/contrôle/);
  });

  it('une sauvegarde principale abîmée n’écrase jamais une bonne copie de secours', () => {
    const kv = memoryStorage();
    const store = new SaveStore(kv);
    const save = newSave(career());
    store.write(0, save);
    save.career.balance = 777;
    store.write(0, save); // secours = version 150 000, principale = 777
    kv.setItem('kevstade.slot0', '{abîmé');
    save.career.balance = 888;
    store.write(0, save); // la principale abîmée ne doit pas devenir le secours
    expect(isIntact(kv.getItem('kevstade.slot0.bak'))).toBe(true);
    kv.setItem('kevstade.slot0', 'encore abîmé');
    const r = store.read(0);
    expect(r.restored).toBe(true);
    // Le secours est resté la dernière version saine connue avant l'abîme (150 000).
    expect(r.data!.career.balance).toBe(150_000);
  });

  it('les deux copies abîmées : lecture nulle avec un message, sans exception', () => {
    const kv = memoryStorage();
    kv.setItem('kevstade.slot2', 'x');
    kv.setItem('kevstade.slot2.bak', 'y');
    const r = new SaveStore(kv).read(2);
    expect(r.data).toBeNull();
    expect(r.restored).toBe(false);
    expect(r.error).toBeTruthy();
  });

  it('les résumés ignorent un emplacement illisible sans casser les autres', () => {
    const kv = memoryStorage();
    const store = new SaveStore(kv);
    store.write(1, newSave(career()));
    kv.setItem('kevstade.slot0', '{"v":2,"sum":"0","data":"{}"}');
    const sums = store.summaries();
    expect(sums).toHaveLength(SLOT_COUNT);
    expect(sums[0]).toBeNull();
    expect(sums[1]!.season).toBe(1);
  });

  it('import : refuse une sauvegarde valide mais incohérente', () => {
    const save = newSave(career());
    const club = save.career.clubs[save.career.clubId]!;
    club.squad.push('fantome');
    const store = new SaveStore(memoryStorage());
    const r = store.importSlot(0, encode(save));
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/manquant/);
  });

  it('import : accepte un texte entouré d’espaces (copier-coller)', () => {
    const store = new SaveStore(memoryStorage());
    expect(store.importSlot(0, `  \n${encode(newSave(career()))}\n `).ok).toBe(true);
  });
});

describe('sauvegarde : versions et migrations', () => {
  it('une sauvegarde sans numéro de version est traitée comme une v1', () => {
    const st = career() as unknown as Record<string, unknown> & { totals: Record<string, number> };
    delete st.totals.eclairGoals;
    const d = migrate({ createdAt: 1, updatedAt: 1, playTime: 0, career: st });
    expect(d.version).toBe(SAVE_VERSION);
    expect(d.career.totals.eclairGoals).toBe(0);
  });

  it('une v1 sans historique migre avec un historique vide', () => {
    const st = career() as unknown as Record<string, unknown>;
    delete st.history;
    const d = migrate({ version: 1, career: st });
    expect(d.career.history).toEqual([]);
  });

  it('la migration conserve les valeurs existantes', () => {
    const st = career();
    st.totals.eclairGoals = 12;
    const d = migrate({ version: 1, career: JSON.parse(JSON.stringify(st)) });
    expect(d.career.totals.eclairGoals).toBe(12);
  });

  it('une sauvegarde v1 encodée se relit via decode()', () => {
    const st = career() as unknown as Record<string, unknown> & { totals: Record<string, number> };
    delete st.totals.eclairGoals;
    const json = JSON.stringify({ version: 1, createdAt: 1, updatedAt: 1, playTime: 5, career: st });
    const env = JSON.stringify({ v: 1, sum: checksum(json), data: json });
    const d = decode(env);
    expect(d.version).toBe(SAVE_VERSION);
    expect(d.playTime).toBe(5);
  });

  it('une carrière en cours de saison survit à l’aller-retour', () => {
    const st = career(11);
    for (let i = 0; i < 6; i++) playEvent(st);
    const back = decode(encode(newSave(st)));
    expect(back.career.eventIndex).toBe(6);
    expect(back.career.fixtures.filter((f) => f.played).length).toBe(st.fixtures.filter((f) => f.played).length);
    expect(back.career.rngState).toBe(st.rngState);
  });
});

describe('sauvegarde : stockage indisponible', () => {
  it('browserStorage replie sur la mémoire quand localStorage est absent', () => {
    vi.stubGlobal('localStorage', undefined);
    const kv = browserStorage();
    kv.setItem('a', '1');
    expect(kv.getItem('a')).toBe('1');
  });

  it('browserStorage replie sur la mémoire quand localStorage lève (navigation privée)', () => {
    vi.stubGlobal('localStorage', hostile());
    const kv = browserStorage();
    kv.setItem('a', '2');
    expect(kv.getItem('a')).toBe('2');
  });

  it('un stockage qui lève partout ne fait jamais planter le jeu', () => {
    const store = new SaveStore(hostile());
    expect(store.write(0, newSave(career()))).toBe(false);
    expect(store.read(0)).toEqual({ data: null, restored: false });
    expect(store.summaries()).toEqual([null, null, null]);
    expect(store.exportSlot(0)).toBeNull();
    expect(() => store.remove(0)).not.toThrow();
    expect(store.loadSettings()).toEqual(defaultSettings());
    expect(() => store.saveSettings(defaultSettings())).not.toThrow();
  });

  it('la restauration depuis le secours marche même si le stockage refuse l’écriture', () => {
    const kv = memoryStorage();
    const store = new SaveStore(kv);
    store.write(0, newSave(career()));
    store.write(0, newSave(career()));
    kv.setItem('kevstade.slot0', 'abîmé');
    const ro: KV = {
      getItem: (k) => kv.getItem(k),
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => undefined,
    };
    const r = new SaveStore(ro).read(0);
    expect(r.restored).toBe(true);
    expect(r.data).not.toBeNull();
  });
});

describe('réglages', () => {
  it('sanitizeSettings borne les volumes et rejette les valeurs inconnues', () => {
    const s = sanitizeSettings({ master: 4, music: -1, sfx: 'fort', matchLength: 'marathon', quality: 'ultra', assist: 'oui', leftHanded: true });
    expect(s.master).toBe(1);
    expect(s.music).toBe(0);
    expect(s.sfx).toBe(defaultSettings().sfx);
    expect(s.matchLength).toBe('normal');
    expect(s.quality).toBe('auto');
    expect(s.assist).toBe(true);
    expect(s.leftHanded).toBe(true);
  });

  it('sanitizeSettings rejette NaN et Infinity (WebAudio planterait)', () => {
    const s = sanitizeSettings({ master: Number.NaN, music: Number.POSITIVE_INFINITY });
    expect(Number.isFinite(s.master)).toBe(true);
    expect(Number.isFinite(s.music)).toBe(true);
  });

  it.each([[null], [3], ['texte'], [[1, 2]], [undefined]])('sanitizeSettings(%j) donne les réglages par défaut', (raw) => {
    expect(sanitizeSettings(raw)).toEqual(defaultSettings());
  });

  it('loadSettings nettoie des réglages abîmés et ignore les clés inconnues', () => {
    const kv = memoryStorage();
    kv.setItem('kevstade.settings', JSON.stringify({ master: 'x', matchLength: 'court', pirate: true }));
    const s = new SaveStore(kv).loadSettings();
    expect(s.master).toBe(defaultSettings().master);
    expect(s.matchLength).toBe('court');
    expect('pirate' in s).toBe(false);
  });

  it('loadSettings accepte le JSON « null »', () => {
    const kv = memoryStorage();
    kv.setItem('kevstade.settings', 'null');
    expect(new SaveStore(kv).loadSettings()).toEqual(defaultSettings());
  });
});
