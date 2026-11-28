/** Générateur pseudo-aléatoire déterministe (mulberry32) : même graine, même partie. */
export interface Rng {
  /** Nombre dans [0, 1). */
  next(): number;
  /** Entier dans [min, max] inclus. */
  int(min: number, max: number): number;
  /** Flottant dans [min, max). */
  range(min: number, max: number): number;
  pick<T>(items: readonly T[]): T;
  chance(p: number): boolean;
  /** Graine courante, pour sauvegarder l'état. */
  state(): number;
}

/** Tirage mulberry32 à partir d'un état déjà avancé (fonction pure, sans allocation). */
export function rngValue(state: number): number {
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/**
 * Avance d'un cran un état stocké, exactement comme `createRng(state).next()` suivi de `.state()`,
 * mais sans créer de générateur : utilisé à chaque image par le moteur de match.
 */
export const rngAdvance = (state: number): number => ((state >>> 0 || 0x9e3779b9) + 0x6d2b79f5) >>> 0;

export function createRng(seed: number): Rng {
  let s = seed >>> 0 || 0x9e3779b9;
  const next = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    return rngValue(s);
  };
  return {
    next,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    range: (min, max) => min + next() * (max - min),
    pick: (items) => {
      if (items.length === 0) throw new Error('pick sur une liste vide');
      return items[Math.floor(next() * items.length)] as (typeof items)[number];
    },
    chance: (p) => next() < p,
    state: () => s,
  };
}

/** Hachage de chaîne stable (FNV-1a 32 bits). */
export function hashString(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Mélange de Fisher-Yates sur une copie. */
export function shuffled<T>(items: readonly T[], rng: Rng): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    const tmp = a[i] as T;
    a[i] = a[j] as T;
    a[j] = tmp;
  }
  return a;
}

/** Tirage de Poisson (Knuth), suffisant pour de petites moyennes (buts). */
export function poisson(lambda: number, rng: Rng): number {
  const l = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rng.next();
  } while (p > l && k < 30);
  return k - 1;
}
