import type { CareerState } from '../career/types';

/**
 * Sauvegarde versionnée : chaque emplacement contient une enveloppe
 * { v, sum, data } avec somme de contrôle ; une copie de secours est gardée
 * et restaurée si l'enveloppe principale est corrompue.
 */
export const SAVE_VERSION = 2;
export const SLOT_COUNT = 3;
const PREFIX = 'kevstade.slot';
const SETTINGS_KEY = 'kevstade.settings';

export type MatchLength = 'court' | 'normal' | 'long';

export interface Settings {
  master: number;
  music: number;
  sfx: number;
  matchLength: MatchLength;
  /** Assistance de visée et de passe (débutants). */
  assist: boolean;
  vibration: boolean;
  showFps: boolean;
  /** Côté du joystick tactile. */
  leftHanded: boolean;
  quality: 'auto' | 'basse' | 'haute';
  /** Le premier geste guidé (main fantôme du premier match) a été fait : il ne revient plus. */
  guideDone: boolean;
}

export interface SaveData {
  version: number;
  createdAt: number;
  updatedAt: number;
  /** Temps de jeu cumulé (secondes). */
  playTime: number;
  career: CareerState;
}

export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

/** Stockage mémoire de repli (navigation privée, tests). */
export function memoryStorage(): KV {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
  };
}

export function browserStorage(): KV {
  try {
    const ls = globalThis.localStorage;
    const probe = '__kevstade_probe__';
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return ls;
  } catch {
    return memoryStorage();
  }
}

export function defaultSettings(): Settings {
  return { master: 0.8, music: 0.5, sfx: 0.8, matchLength: 'normal', assist: true, vibration: true, showFps: false, leftHanded: false, quality: 'auto', guideDone: false };
}

/**
 * Réglages relus depuis le stockage : chaque champ est vérifié (type, bornes, valeurs permises).
 * Un volume « NaN » ferait planter WebAudio, une qualité inconnue fausserait le rendu.
 */
export function sanitizeSettings(raw: unknown): Settings {
  const d = defaultSettings();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return d;
  const r = raw as Record<string, unknown>;
  const vol = (v: unknown, def: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : def);
  const bool = (v: unknown, def: boolean): boolean => (typeof v === 'boolean' ? v : def);
  const pick = <T extends string>(v: unknown, allowed: readonly T[], def: T): T => (allowed.includes(v as T) ? (v as T) : def);
  return {
    master: vol(r.master, d.master),
    music: vol(r.music, d.music),
    sfx: vol(r.sfx, d.sfx),
    matchLength: pick(r.matchLength, ['court', 'normal', 'long'] as const, d.matchLength),
    assist: bool(r.assist, d.assist),
    vibration: bool(r.vibration, d.vibration),
    showFps: bool(r.showFps, d.showFps),
    leftHanded: bool(r.leftHanded, d.leftHanded),
    quality: pick(r.quality, ['auto', 'basse', 'haute'] as const, d.quality),
    guideDone: bool(r.guideDone, d.guideDone),
  };
}

/**
 * Réglages d'avant la 1.3.0 (sans le drapeau du premier geste) : qui a déjà une carrière sait jouer,
 * la main fantôme ne lui est pas imposée. Depuis la 1.3.0, le drapeau est toujours écrit
 * (création de carrière comprise), il n'est donc plus jamais deviné.
 */
export function guideLearned(raw: unknown, hasCareer: boolean): boolean {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  if (r && typeof r.guideDone === 'boolean') return r.guideDone;
  return hasCareer;
}

/** Somme de contrôle FNV-1a de la chaîne JSON. */
export function checksum(str: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

type Migration = (d: Record<string, unknown>) => Record<string, unknown>;

/** Migrations successives : la clé est la version de départ. */
export const MIGRATIONS: Record<number, Migration> = {
  // v1 → v2 : ajout des statistiques Éclair et du drapeau « invaincu » dans l'historique.
  1: (d) => {
    const career = d.career as Record<string, unknown> & { totals: Record<string, number>; history: Record<string, unknown>[] };
    career.totals = { eclairGoals: 0, ...career.totals };
    career.history = (career.history ?? []).map((h) => ({ unbeaten: false, ...h }));
    return { ...d, version: 2 };
  },
};

export function migrate(raw: Record<string, unknown>): SaveData {
  let d = raw;
  let v = typeof d.version === 'number' ? d.version : 1;
  if (v > SAVE_VERSION) throw new Error(`Sauvegarde d'une version plus récente (${v})`);
  while (v < SAVE_VERSION) {
    const m = MIGRATIONS[v];
    if (!m) throw new Error(`Migration manquante depuis la version ${v}`);
    d = m(d);
    v = d.version as number;
  }
  validate(d);
  return d as unknown as SaveData;
}

/** Vérifications minimales de cohérence avant d'accepter une sauvegarde. */
export function validate(d: Record<string, unknown>): void {
  const c = d.career as CareerState | undefined;
  if (!c || typeof c !== 'object') throw new Error('Carrière absente');
  if (!c.clubs || !c.players || !c.clubs[c.clubId]) throw new Error('Club du joueur introuvable');
  if (!Array.isArray(c.fixtures) || !Array.isArray(c.calendar)) throw new Error('Calendrier corrompu');
  for (const id of c.clubs[c.clubId]!.squad) if (!c.players[id]) throw new Error(`Joueur manquant : ${id}`);
}

const key = (slot: number): string => `${PREFIX}${slot}`;
const bakKey = (slot: number): string => `${PREFIX}${slot}.bak`;

export function encode(data: SaveData): string {
  const json = JSON.stringify(data);
  return JSON.stringify({ v: data.version, sum: checksum(json), data: json });
}

type Envelope = { v: number; sum: string; data: string };

function parseEnvelope(text: string): Envelope {
  const env = JSON.parse(text) as Envelope | null;
  if (!env || typeof env !== 'object' || typeof env.data !== 'string' || checksum(env.data) !== env.sum) throw new Error('Somme de contrôle invalide');
  return env;
}

/** L'enveloppe est-elle intacte (JSON lisible et somme de contrôle juste) ? */
export function isIntact(text: string | null): boolean {
  if (!text) return false;
  try {
    parseEnvelope(text);
    return true;
  } catch {
    return false;
  }
}

export function decode(text: string): SaveData {
  const data = JSON.parse(parseEnvelope(text).data) as unknown;
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Sauvegarde illisible');
  return migrate(data as Record<string, unknown>);
}

/** Résumé d'un emplacement affiché par l'écran titre et la liste des carrières. */
export interface SlotSummary {
  slot: number;
  club: string;
  season: number;
  division: number;
  updatedAt: number;
  playTime: number;
}

/**
 * Incident de sauvegarde à signaler au joueur : copie de secours restaurée en silence
 * pendant la lecture des résumés, ou emplacement illisible (affiché vide sinon).
 */
export interface SlotIssue {
  slot: number;
  kind: 'restored' | 'unreadable';
  /** Raison technique (emplacement illisible). */
  error?: string;
  /** Le joueur a déjà fermé le bandeau qui le signalait. */
  seen: boolean;
}

function summaryOf(slot: number, data: SaveData): SlotSummary {
  const c = data.career;
  const club = c.clubs[c.clubId]!;
  return { slot, club: club.name, season: c.season, division: club.division, updatedAt: data.updatedAt, playTime: data.playTime };
}

export class SaveStore {
  /**
   * Résumés des emplacements, mis en cache : les relire imposerait de décoder et vérifier
   * chaque carrière (plusieurs centaines de Ko) à chaque affichage du titre. Le cache est
   * tenu à jour par write / remove / importSlot / restauration, et vidé par invalidate()
   * quand le stockage change ailleurs (autre onglet).
   */
  private summaryCache: (SlotSummary | null)[] | null = null;
  /** Nombre de décodages d'emplacements faits pour les résumés (tests, mesure). */
  summaryLoads = 0;
  /** Incidents par emplacement, effacés quand l'emplacement est réécrit ou vidé. */
  private issues = new Map<number, SlotIssue>();

  constructor(private kv: KV) {}

  /** Oublie les résumés en cache (stockage modifié hors de ce SaveStore). */
  invalidate(): void {
    this.summaryCache = null;
    // Un emplacement illisible a pu être réparé ailleurs : il sera réévalué à la relecture.
    for (const [slot, i] of this.issues) if (i.kind === 'unreadable') this.issues.delete(slot);
  }

  /** Incidents connus, triés par emplacement (copie : l'appelant ne modifie pas l'état). */
  slotIssues(): SlotIssue[] {
    return [...this.issues.values()].sort((a, b) => a.slot - b.slot).map((i) => ({ ...i }));
  }

  /** Le joueur a lu le bandeau : les restaurations sont oubliées, les emplacements illisibles restent marqués. */
  acknowledgeIssues(): void {
    for (const [slot, i] of this.issues) {
      if (i.kind === 'restored') this.issues.delete(slot);
      else i.seen = true;
    }
  }

  private setSummary(slot: number, s: SlotSummary | null): void {
    if (this.summaryCache) this.summaryCache[slot] = s;
  }

  write(slot: number, data: SaveData): boolean {
    data.updatedAt = Date.now();
    const text = encode(data);
    try {
      // On ne remplace la copie de secours que par une sauvegarde intacte :
      // une version principale abîmée ne doit jamais écraser un bon secours.
      const prev = this.kv.getItem(key(slot));
      if (prev && isIntact(prev)) this.kv.setItem(bakKey(slot), prev);
      this.kv.setItem(key(slot), text);
      this.setSummary(slot, summaryOf(slot, data));
      this.issues.delete(slot);
      return true;
    } catch {
      // État du stockage incertain (écriture partielle possible) : on relira.
      this.invalidate();
      return false;
    }
  }

  /** Lit un emplacement ; bascule sur la copie de secours si besoin. */
  read(slot: number): { data: SaveData | null; restored: boolean; error?: string } {
    const main = this.get(key(slot));
    if (!main) return { data: null, restored: false };
    try {
      return { data: decode(main), restored: false };
    } catch (e) {
      const bak = this.get(bakKey(slot));
      if (bak) {
        try {
          const data = decode(bak);
          try {
            this.kv.setItem(key(slot), bak);
          } catch {
            /* stockage en lecture seule : on garde au moins la partie en mémoire */
          }
          this.setSummary(slot, summaryOf(slot, data));
          this.issues.set(slot, { slot, kind: 'restored', seen: false });
          return { data, restored: true };
        } catch {
          /* copie de secours aussi illisible */
        }
      }
      const error = (e as Error).message;
      if (this.issues.get(slot)?.kind !== 'unreadable') this.issues.set(slot, { slot, kind: 'unreadable', error, seen: false });
      return { data: null, restored: false, error };
    }
  }

  /** Lecture qui ne lève jamais (stockage bloqué en cours de partie, quota, mode privé). */
  private get(k: string): string | null {
    try {
      return this.kv.getItem(k);
    } catch {
      return null;
    }
  }

  remove(slot: number): void {
    try {
      this.kv.removeItem(key(slot));
      this.kv.removeItem(bakKey(slot));
      this.setSummary(slot, null);
      this.issues.delete(slot);
    } catch {
      /* rien à effacer si le stockage est inaccessible ; on relira son état réel */
      this.invalidate();
    }
  }

  /** Résumés des emplacements (null = vide ou illisible), lus une fois puis servis depuis le cache. */
  summaries(): (SlotSummary | null)[] {
    if (!this.summaryCache) {
      const out: (SlotSummary | null)[] = [];
      for (let i = 0; i < SLOT_COUNT; i++) {
        this.summaryLoads++;
        const r = this.read(i);
        out.push(r.data ? summaryOf(i, r.data) : null);
      }
      this.summaryCache = out;
    }
    // Copie superficielle : l'appelant peut trier ou filtrer sans abîmer le cache.
    return this.summaryCache.map((s) => (s ? { ...s } : null));
  }

  loadSettings(): Settings {
    try {
      const text = this.kv.getItem(SETTINGS_KEY);
      const raw: unknown = text ? JSON.parse(text) : null;
      const s = sanitizeSettings(raw);
      s.guideDone = guideLearned(raw, this.summaries().some(Boolean));
      return s;
    } catch {
      return defaultSettings();
    }
  }

  saveSettings(s: Settings): void {
    try {
      this.kv.setItem(SETTINGS_KEY, JSON.stringify(s));
    } catch {
      /* stockage plein : les réglages restent en mémoire */
    }
  }

  /** Export texte (copier-coller entre appareils). */
  exportSlot(slot: number): string | null {
    return this.get(key(slot));
  }

  importSlot(slot: number, text: string): { ok: boolean; error?: string } {
    try {
      const data = decode(text.trim());
      return { ok: this.write(slot, data) };
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
  }
}

export function newSave(career: CareerState): SaveData {
  const now = Date.now();
  return { version: SAVE_VERSION, createdAt: now, updatedAt: now, playTime: 0, career };
}
