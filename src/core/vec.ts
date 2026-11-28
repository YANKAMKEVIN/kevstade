export interface V2 {
  x: number;
  y: number;
}

export const v2 = (x = 0, y = 0): V2 => ({ x, y });

/**
 * Hypoténuse à deux arguments, bit pour bit identique à hypot(x, y) de V8
 * (même algorithme : normalisation par le maximum, infini prioritaire sur NaN).
 * Pourquoi la réécrire : le Math.hypot natif est variadique et alloue un tableau à chaque
 * appel (des centaines de fois par image dans le moteur), alors que cette fonction est
 * intégrée par le compilateur et n'alloue rien. Bonus : le résultat ne dépend plus du
 * moteur JavaScript (la norme laisse Math.hypot approximatif), donc un match rejoué
 * donne le même score sur Safari et sur Chrome.
 */
export function hypot(x: number, y: number): number {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  if (ax === Infinity || ay === Infinity) return Infinity;
  if (ax !== ax || ay !== ay) return NaN;
  const max = ax > ay ? ax : ay;
  if (max === 0) return 0;
  const a = ax / max;
  const b = ay / max;
  return Math.sqrt(a * a + b * b) * max;
}
export const len = (x: number, y: number): number => hypot(x, y);
export const dist = (a: V2, b: V2): number => hypot(a.x - b.x, a.y - b.y);
export const dist2 = (a: V2, b: V2): number => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const sign = (v: number): number => (v < 0 ? -1 : 1);

export function norm(x: number, y: number): V2 {
  const l = hypot(x, y);
  return l < 1e-9 ? { x: 0, y: 0 } : { x: x / l, y: y / l };
}

/** Variante sans allocation de `norm` : écrit le vecteur unitaire dans `out` et le renvoie. */
export function normInto(out: V2, x: number, y: number): V2 {
  const l = hypot(x, y);
  if (l < 1e-9) {
    out.x = 0;
    out.y = 0;
  } else {
    out.x = x / l;
    out.y = y / l;
  }
  return out;
}

/** Angle le plus court entre deux directions (radians, dans [-π, π]). */
export function angleDiff(a: number, b: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Distance d'un point au segment [a, b]. */
export function distToSegment(p: V2, a: V2, b: V2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  if (l2 < 1e-9) return dist(p, a);
  const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / l2, 0, 1);
  return hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}
