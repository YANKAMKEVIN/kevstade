import { describe, expect, it } from 'vitest';
import { setObjectives } from '../src/career/season';
import { createCareer } from '../src/career/world';
import { MIGRATIONS, SAVE_VERSION, SaveStore, checksum, decode, defaultSettings, encode, memoryStorage, migrate, newSave, validate } from '../src/save/save';

const career = () => {
  const st = createCareer({ seed: 8, managerName: 'Kev', clubId: 'jeunesse-pre-vert' });
  setObjectives(st);
  return st;
};

describe('sauvegarde', () => {
  it('aller-retour fidèle', () => {
    const save = newSave(career());
    const back = decode(encode(save));
    expect(back).toEqual(save);
    expect(back.version).toBe(SAVE_VERSION);
  });
  it('détecte la corruption par somme de contrôle', () => {
    const text = encode(newSave(career()));
    const env = JSON.parse(text);
    env.data = env.data.replace('"balance":150000', '"balance":999999999');
    expect(() => decode(JSON.stringify(env))).toThrow(/contrôle/);
  });
  it('restaure la copie de secours si l\'emplacement principal est abîmé', () => {
    const kv = memoryStorage();
    const store = new SaveStore(kv);
    const save = newSave(career());
    store.write(0, save);
    save.career.balance = 1234;
    store.write(0, save);
    kv.setItem('kevstade.slot0', '{"v":2,"sum":"x","data":"{}"}');
    const r = store.read(0);
    expect(r.restored).toBe(true);
    expect(r.data!.career.balance).toBe(150_000);
    // La copie restaurée redevient la sauvegarde principale.
    expect(store.read(0).restored).toBe(false);
  });
  it('signale une sauvegarde illisible sans copie de secours', () => {
    const kv = memoryStorage();
    kv.setItem('kevstade.slot1', 'pas du json');
    const r = new SaveStore(kv).read(1);
    expect(r.data).toBeNull();
    expect(r.error).toBeTruthy();
  });
  it('migre une sauvegarde v1 vers la version courante', () => {
    const st = career() as unknown as Record<string, unknown> & { totals: Record<string, number>; history: unknown[] };
    delete st.totals.eclairGoals;
    st.history = [{ season: 1, division: 3, position: 1 }];
    const v1 = { version: 1, createdAt: 1, updatedAt: 1, playTime: 0, career: st };
    const d = migrate(v1);
    expect(d.version).toBe(SAVE_VERSION);
    expect(d.career.totals.eclairGoals).toBe(0);
    expect(d.career.history[0]!.unbeaten).toBe(false);
    expect(Object.keys(MIGRATIONS).length).toBeGreaterThan(0);
  });
  it('refuse une version future et une carrière incohérente', () => {
    expect(() => migrate({ version: 99, career: career() })).toThrow(/récente/);
    const st = career();
    st.clubs[st.clubId]!.squad.push('fantome');
    expect(() => validate({ career: st })).toThrow(/manquant/);
    expect(() => validate({})).toThrow();
  });
  it('emplacements : résumés, suppression, export et import', () => {
    const store = new SaveStore(memoryStorage());
    expect(store.summaries()).toEqual([null, null, null]);
    store.write(2, newSave(career()));
    const sums = store.summaries();
    expect(sums[2]!.club).toBe('Jeunesse Pré-Vert');
    expect(sums[2]!.season).toBe(1);
    const text = store.exportSlot(2)!;
    expect(store.importSlot(0, text).ok).toBe(true);
    expect(store.importSlot(1, 'nimporte quoi').ok).toBe(false);
    store.remove(2);
    expect(store.read(2).data).toBeNull();
  });
  it('réglages par défaut et fusion', () => {
    const kv = memoryStorage();
    const store = new SaveStore(kv);
    expect(store.loadSettings()).toEqual(defaultSettings());
    store.saveSettings({ ...defaultSettings(), matchLength: 'long' });
    expect(store.loadSettings().matchLength).toBe('long');
    kv.setItem('kevstade.settings', '{cassé');
    expect(store.loadSettings()).toEqual(defaultSettings());
  });
  it('échec d\'écriture (stockage plein) géré sans exception', () => {
    const store = new SaveStore({ getItem: () => null, setItem: () => { throw new Error('quota'); }, removeItem: () => undefined });
    expect(store.write(0, newSave(career()))).toBe(false);
  });
  it('checksum stable', () => {
    expect(checksum('abc')).toBe(checksum('abc'));
    expect(checksum('abc')).not.toBe(checksum('abd'));
  });
});
