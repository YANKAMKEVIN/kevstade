/** Illustrations peintes (générées hors ligne puis converties en WebP). Absentes : dégradés de repli. */
const files = import.meta.glob('../assets/art/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

const byId: Record<string, string> = {};
for (const [path, url] of Object.entries(files)) {
  const id = path.split('/').pop()!.replace('.webp', '');
  byId[id] = url;
}

export const ART_IDS = Object.keys(byId);

export function artUrl(id: string): string | null {
  return byId[id] ?? null;
}

/** Style inline de fond pour une illustration (avec voile pour la lisibilité). */
export function artBg(id: string, veil = 0.45): string {
  const url = artUrl(id);
  const v = `linear-gradient(180deg, rgba(11,18,48,${veil * 0.6}) 0%, rgba(11,18,48,${veil}) 60%, rgba(11,18,48,${Math.min(1, veil + 0.35)}) 100%)`;
  return url ? `background-image:${v},url('${url}')` : `background-image:${v},radial-gradient(circle at 70% 30%, #26305e, #0b1230 70%)`;
}

export function stadiumArt(division: number, stars: boolean): string {
  if (stars) return 'stade_etoiles';
  return `stade_d${Math.max(0, Math.min(3, division)) + 1}`;
}
