/**
 * Mesure du coût de chaque image de match (simulation + rendu + HUD), sans allocation :
 * les 600 dernières durées vont dans un tampon circulaire réservé une fois pour toutes.
 * Lue par les tests de performance du navigateur (window.__kevstade.perf()).
 */
export interface FrameSummary {
  /** Images mesurées depuis la dernière remise à zéro. */
  frames: number;
  /** Durées en millisecondes (sur les images gardées dans le tampon). */
  mean: number;
  p50: number;
  p95: number;
  max: number;
}

export class FrameStats {
  private readonly buf: Float64Array;
  private n = 0;
  private head = 0;

  constructor(readonly capacity = 600) {
    this.buf = new Float64Array(capacity);
  }

  record(ms: number): void {
    this.buf[this.head] = ms;
    this.head = (this.head + 1) % this.capacity;
    this.n++;
  }

  reset(): void {
    this.n = 0;
    this.head = 0;
  }

  /** Statistiques (alloue : réservé aux tests et au diagnostic, jamais appelé par image). */
  summary(): FrameSummary {
    const kept = Math.min(this.n, this.capacity);
    if (kept === 0) return { frames: 0, mean: 0, p50: 0, p95: 0, max: 0 };
    const v = Array.from(this.buf.subarray(0, kept)).sort((a, b) => a - b);
    const at = (q: number): number => v[Math.min(kept - 1, Math.floor(q * kept))]!;
    const mean = v.reduce((a, b) => a + b, 0) / kept;
    return { frames: this.n, mean, p50: at(0.5), p95: at(0.95), max: v[kept - 1]! };
  }
}
